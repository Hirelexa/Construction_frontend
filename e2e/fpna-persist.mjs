// Persistence check: each business-walkthrough result is shown, the page is reloaded, and it must still be shown.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const c = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[
  process.env.LIVE_ROLE ?? 'admin'
]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(c.email)
await page.locator('input[name=password]').fill(c.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
const CHECKS = [
  [
    'budget created and approved (FY2027)',
    'budgets?fy=2027',
    /Marketing FY2027 \(business walkthrough\)/,
  ],
  ['twelve months of ₹10,00,000', 'utilization?fy=2027', /₹10,00,000/],
  ['carry-forward approved', 'carry?fy=2026', /Approved/i],
  ['revised monthly budget shows the carry', 'utilization?fy=2026', /₹14,00,000|₹6,00,000/],
  ['marketing spend consumed', 'utilization?fy=2026', /₹2,00,000/],
  ['bank row matched', 'matching', /matched/i],
  ['facility drawn', 'facilities', /SYN-FAC-001/],
  ['forecast present', 'forecast', /Rolling|Forecast|forecast/],
  ['insight reviewed', 'insights', /Reviewed/i],
  ['month close Oct 2026 present', 'close?fy=2026', /Oct 2026/],
  ['audit trail', 'reports', /Audit|audit/],
]
const out = []
for (const [name, path, rx] of CHECKS) {
  await page.goto(`${APP}/crm/finance/fpna/${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const before = rx.test(await page.locator('main').innerText())
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const after = rx.test(await page.locator('main').innerText())
  out.push({ name, path, before, afterReload: after })
  console.log(before && after ? 'PASS' : 'FAIL', name, '| before', before, '| after reload', after)
}
await browser.close()
fs.writeFileSync('e2e/fpna-persist-results.json', JSON.stringify(out, null, 1))
