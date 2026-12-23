// Automatic forecast refresh, live: a viewer watches the Forecast screen and never presses Run. A synthetic expense is
// recorded through the API as another user; the server recalculates on its own and the page must pick the new forecast up.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const SETUP = JSON.parse(fs.readFileSync('e2e/fpna-workbook-setup-ids.json', 'utf8'))
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const WATCHER = process.env.WATCHER ?? 'pm'
const ACTOR = process.env.ACTOR ?? 'accounts'
async function token(role) {
  for (let i = 0; i < 8; i += 1) {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds[role]),
    })
    if (r.status === 429) {
      await new Promise((x) => setTimeout(x, 20000))
      continue
    }
    return (await r.json()).access_token
  }
  throw new Error('sign-in throttled')
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1300 } })).newPage()
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(creds[WATCHER].email)
await page.locator('input[name=password]').fill(creds[WATCHER].password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
await page.evaluate((id) => localStorage.setItem('project:selected', id), SETUP.project_id)
const url = `${APP}/crm/finance/fpna/forecast`
await page.goto(url, { waitUntil: 'networkidle' })
const ref = async () => (await page.getByTestId('forecast-ref').first().innerText()).trim()
const calc = async () =>
  (await page.locator('section[aria-label="Forecast freshness"]').innerText()).split('\n')[0]
const table = async () =>
  (await page.locator('div[aria-label="Forecast by period"] tbody tr').allInnerTexts()).join('\n')
await page.getByTestId('forecast-ref').first().waitFor({ timeout: 30000 })
const before = { ref: await ref(), calc: await calc(), table: await table() }
console.log('BEFORE', before.ref, before.calc)
await page.screenshot({ path: `${OUT}/auto-refresh-1-before.png` })
// An authorized synthetic transaction, as another user, through the API.
const t = await token(ACTOR)
const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }
const P = `${API}/projects/${SETUP.project_id}`
const heads = await (await fetch(`${P}/expense-heads`, { headers: h })).json()
const head = heads.find((x) => x.is_active)
const stamp = Date.now()
const posted = await fetch(`${P}/expenses`, {
  method: 'POST',
  headers: { ...h, 'Idempotency-Key': `auto-refresh-${stamp}` },
  body: JSON.stringify({
    head_id: head.id,
    amount: '250000.00',
    expense_date: '2026-12-22',
    payee: 'Synthetic site supplier',
    reference: `AUTO-REFRESH-${stamp}`,
    note: 'Synthetic: shows the forecast refreshing by itself',
  }),
})
console.log('expense recorded', posted.status)
if (posted.status >= 300) {
  console.log(await posted.text())
  process.exit(1)
}
const sentAt = Date.now()
let stale = false,
  changed = false
while (Date.now() - sentAt < 420000) {
  await page.waitForTimeout(5000)
  const bar = await page.locator('section[aria-label="Forecast freshness"]').innerText()
  if (!stale && /Recalculation (pending|in progress|waiting)/.test(bar)) {
    stale = true
    console.log('STALE seen after', Math.round((Date.now() - sentAt) / 1000), 's')
    await page.screenshot({ path: `${OUT}/auto-refresh-2-stale.png` })
  }
  if ((await ref()) !== before.ref) {
    changed = true
    console.log('NEW FORECAST shown after', Math.round((Date.now() - sentAt) / 1000), 's')
    break
  }
}
await page.waitForTimeout(1500)
const after = { ref: await ref(), calc: await calc(), table: await table() }
await page.screenshot({ path: `${OUT}/auto-refresh-3-after.png` })
console.log('AFTER ', after.ref, after.calc)
console.log('figures changed:', after.table !== before.table)
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('forecast-ref').first().waitFor()
const kept = { ref: await ref(), table: await table() }
await page.screenshot({ path: `${OUT}/auto-refresh-4-after-reload.png` })
const ok = changed && kept.ref === after.ref && kept.table === after.table
console.log(
  JSON.stringify({
    stale_state_shown: stale,
    new_forecast_detected: changed,
    figures_changed: after.table !== before.table,
    survives_reload: kept.ref === after.ref && kept.table === after.table,
    before: before.ref,
    after: after.ref,
  }),
)
console.log(ok ? 'PASS' : 'FAIL')
await browser.close()
