// After both legs of a transfer are matched to the bank, the organization forecast must leave it out of the group
// totals (internal transfers are eliminated). Waits for the server's own recalculation: nothing is run by hand.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const T = JSON.parse(fs.readFileSync(process.env.RECON_JSON, 'utf8'))
const IDS = JSON.parse(fs.readFileSync(process.env.TRANSFERS_JSON, 'utf8'))
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1400 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, IDS.cedar)
const p = await ctx.newPage()
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds.pm.email)
await p.locator('input[name=password]').fill(creds.pm.password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
const t0 = Date.now()
let row = ''
let head = ''
while (Date.now() - t0 < 300000) {
  await p.goto(`${APP}/crm/finance/fpna/consolidated`, { waitUntil: 'networkidle' })
  await p
    .getByRole('button', { name: 'Organization' })
    .click()
    .catch(() => {})
  await p.waitForTimeout(2500)
  head = (
    await p
      .getByText(/transfers? in effect/)
      .first()
      .innerText()
      .catch(() => '')
  ).replace(/\s+/g, ' ')
  row = (
    await p
      .locator('tr', { hasText: T.reference })
      .first()
      .innerText()
      .catch(() => '')
  ).replace(/\s+/g, ' ')
  if (/Left out|Eliminated|fully matched/i.test(row)) break
  await p.waitForTimeout(15000)
}
await p.screenshot({ path: `${OUT}/recon-5-consolidated-elimination.png`, fullPage: true })
console.log('panel:', head)
console.log('row  :', row)
console.log(
  /Left out|Eliminated/i.test(row)
    ? 'PASS the matched transfer is eliminated from the organization total'
    : 'FAIL not eliminated yet',
)
await browser.close()
