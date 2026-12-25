// F14 through the browser on the backend's dedicated synthetic fixture: opening 50 lakh, collections 100 lakh, other
// receipts 5 lakh, new borrowing 50 lakh, outflows 120 lakh. Runs the forecast twice from the Forecast screen (with and
// without new funding) and reads the closing balances and the carried opening from the table.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const FX = JSON.parse(fs.readFileSync(process.env.F14_FIXTURE, 'utf8'))
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1500 } })).newPage()
await page.context().addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, FX.project_id)
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(creds.pm.email)
await page.locator('input[name=password]').fill(creds.pm.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
const num = (t) => Number(t.replace(/[₹,\s]/g, ''))
const rows = async () => {
  const out = {}
  for (const r of await page
    .locator('div[aria-label="Forecast by period"] tbody tr')
    .allInnerTexts()) {
    const c = r.split('\t').map((x) => x.trim())
    if (/^\d{4}-\d{2}-\d{2}$/.test(c[0])) out[c[0].slice(0, 7)] = c
  }
  return out
}
async function run(withFunding) {
  await page.goto(`${APP}/crm/finance/fpna/forecast`, { waitUntil: 'networkidle' })
  const dates = page.locator('input[type=date]')
  await dates.nth(0).fill('2026-12-23')
  await dates.nth(1).fill('2026-12-01')
  await page.getByPlaceholder('Search opening source').click()
  await page.locator('[role=listbox] [role=option]').first().click()
  const box = page.getByLabel('Include new funding')
  if ((await box.isChecked()) !== withFunding) await box.click()
  const t0 = Date.now()
  await page.getByRole('button', { name: 'Run forecast' }).click()
  await page.getByText('Finished.').waitFor({ timeout: 240000 })
  await page.waitForTimeout(2500)
  const r = await rows()
  await page.screenshot({
    path: `${OUT}/f14-${withFunding ? 'with' : 'without'}-new-borrowing.png`,
    fullPage: true,
  })
  return { r, seconds: Math.round((Date.now() - t0) / 1000) }
}
const results = []
const check = (name, ok, note) => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const a = await run(true)
const jan = a.r['2027-01'],
  feb = a.r['2027-02']
console.log('with funding, January row:', jan?.join(' | '))
check(
  'with new borrowing: closing ₹85,00,000 in January',
  jan && jan.some((x) => num(x) === 8500000),
  jan?.join(' | '),
)
check('next month opens at ₹85,00,000', feb && num(feb[1]) === 8500000, feb?.[1])
const b = await run(false)
const janB = b.r['2027-01'],
  febB = b.r['2027-02']
console.log('without funding, January row:', janB?.join(' | '))
check(
  'without new borrowing: closing ₹35,00,000',
  janB && janB.some((x) => num(x) === 3500000),
  janB?.join(' | '),
)
check('next month opens at ₹35,00,000', febB && num(febB[1]) === 3500000, febB?.[1])
check(
  'difference is exactly ₹50,00,000 (closing, and the financing column)',
  jan && janB && num(jan[10]) - num(janB[10]) === 5000000 && num(jan[4]) - num(janB[4]) === 5000000,
  `closing ${jan?.[10]} − ${janB?.[10]}; financing in ${jan?.[4]} − ${janB?.[4]}; ${a.seconds}s / ${b.seconds}s to calculate`,
)
await page.reload({ waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
const kept = await rows()
check(
  'after a browser refresh the figures persist',
  JSON.stringify(Object.keys(kept)) === JSON.stringify(Object.keys(b.r)) &&
    kept['2027-01']?.some((x) => num(x) === 3500000),
  '',
)
fs.writeFileSync(
  'e2e/fpna-f14-ui-results.json',
  JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
)
await browser.close()
