// A snapshot made before versions were kept is shown as "Version unknown", and its details say nothing was recorded.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1500 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, CEDAR)
const p = await ctx.newPage()
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds.accounts.email)
await p.locator('input[name=password]').fill(creds.accounts.password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
await p.goto(`${APP}/crm/finance/fpna/forecast-history`, { waitUntil: 'networkidle' })
await p.getByRole('button', { name: 'Sales-plan collection forecasts' }).click()
await p.waitForTimeout(2500)
const unknown = await p.getByText('Version unknown').count()
console.log(
  unknown > 0 ? 'PASS' : 'FAIL',
  'older snapshots are labelled "Version unknown"',
  `${unknown} on the first page`,
)
await p.screenshot({ path: `${OUT}/rc43-forecast-history-unknown.png`, fullPage: true })
await p
  .locator('tr', { hasText: 'Version unknown' })
  .first()
  .getByRole('button')
  .nth(0)
  .click()
  .catch(async () => {
    await p
      .getByRole('button', { name: /^[0-9a-f]{8}$/ })
      .first()
      .click()
  })
await p.getByRole('dialog').waitFor()
await p.waitForTimeout(1200)
const t = await p.getByRole('dialog').first().innerText()
console.log(
  /before versions were kept/.test(t) && /Nothing is guessed/.test(t) && /Not recorded/.test(t)
    ? 'PASS'
    : 'FAIL',
  'its details say nothing is recorded and nothing is guessed',
  t.match(/Version unknown[^\n]*/)?.[0] ?? '',
)
await p.screenshot({ path: `${OUT}/rc43-forecast-snapshot-unknown.png`, fullPage: true })
await browser.close()
