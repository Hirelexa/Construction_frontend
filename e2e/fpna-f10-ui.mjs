// F10 on the backend's loaded fixture (project "F10 Acceptance (synthetic)"): a ₹1 crore sale, ₹45 lakh demanded, ₹30 lakh cleared,
// ₹5 lakh recorded but not yet seen by the bank. Expected: unreceived demanded ₹10 lakh + pending ₹5 lakh + unbilled ₹55 lakh =
// ₹70 lakh of future collections; recognized revenue unavailable. API values and the two screens are compared.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-f10-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const P = '4859c3ed-1235-4465-9ece-65fa96700170'
const F = `/projects/${P}/fpna`
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const cash = (
  await api(
    'pm',
    'GET',
    `${F}/cash?start=2026-04-01&end=2027-12-31&scope=project&direction=in&limit=100`,
  )
).body.items
const by = (f) => cash.filter(f).reduce((a, c) => a + BigInt(c.amount.replace('.', '')), 0n)
const lakh = (n) => Number(n / 100n) / 100000
const cleared = by((c) => c.stage === 'cleared')
const unbilled = by((c) => /not yet billed/.test(c.source.reference))
const unreceived = by((c) => c.source.entity_type === 'invoice' && c.stage !== 'cleared')
const pending = by((c) => c.source.entity_type === 'payment' && c.stage !== 'cleared')
rec('cleared receipts ₹30 lakh', lakh(cleared) === 30, `₹${lakh(cleared)} lakh`)
rec('unreceived demanded ₹10 lakh', lakh(unreceived) === 10, `₹${lakh(unreceived)} lakh`)
rec('pending (recorded, bank not yet seen) ₹5 lakh', lakh(pending) === 5, `₹${lakh(pending)} lakh`)
rec('unbilled ₹55 lakh', lakh(unbilled) === 55, `₹${lakh(unbilled)} lakh`)
rec(
  'future collections = 10 + 5 + 55 = ₹70 lakh, and the measures are not mixed',
  lakh(unreceived + pending + unbilled) === 70,
  `₹${lakh(unreceived + pending + unbilled)} lakh`,
)
const rev = (
  await api('pm', 'GET', `${F}/revenue?start=2026-12-01&end=2026-12-31&scope=project&limit=5`)
).body.items[0]
rec(
  'December 2026: bookings ₹1 crore, billed ₹45 lakh, collected ₹35 lakh (30 cleared + 5 pending)',
  rev.bookings === '10000000.00' && rev.billed === '4500000.00' && rev.collected === '3500000.00',
  `${rev.bookings} / ${rev.billed} / ${rev.collected}`,
)
rec(
  'recognized revenue is unavailable, null, with the reason',
  rev.recognized_revenue === null &&
    rev.coverage.some((c) => c.source === 'recognized_revenue' && c.status === 'unavailable'),
  rev.coverage.find((c) => c.source === 'recognized_revenue')?.reason ?? '',
)

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const s = await openSession(browser, 'pm', { app: APP, project: P })
const page = s.page
const settle = () => page.waitForLoadState('networkidle').then(() => page.waitForTimeout(1800))
await page.goto(`${APP}/crm/finance/fpna/inflows`)
await settle()
const dates = page.locator('input[type=date]')
if ((await dates.count()) >= 2) {
  await dates.nth(0).fill('2026-04-01')
  await dates.nth(1).fill('2027-12-31')
  await page.waitForTimeout(2500)
}
const t = await page.locator('main').innerText()
rec(
  'Cash inflows shows the cleared, unreceived, pending and unbilled amounts in Indian format',
  ['30,00,000', '10,00,000', '5,00,000', '55,00,000'].every((x) => t.includes(x)),
  ['30,00,000', '10,00,000', '5,00,000', '55,00,000'].filter((x) => !t.includes(x)).join(', ') ||
    'all present',
)
await page.screenshot({ path: `${OUT}/f10-cash-inflows.png`, fullPage: true })
await page.goto(`${APP}/crm/finance/fpna/revenue`)
await settle()
const r = await page.locator('main').innerText()
rec(
  'Revenue planning shows the ₹1 crore booking, ₹45 lakh billed, ₹35 lakh collected and recognized revenue unavailable with its reason',
  /1,00,00,000/.test(r) &&
    /45,00,000/.test(r) &&
    /35,00,000/.test(r) &&
    /(unavailable|No accounting source)/i.test(r),
  r.match(/No accounting source[^\n]*/)?.[0] ?? '',
)
await page.screenshot({ path: `${OUT}/f10-revenue-planning.png`, fullPage: true })
await saveSessions()
await browser.close()
fs.writeFileSync(
  'e2e/fpna-f10-results.json',
  JSON.stringify({ at: new Date().toISOString(), project: P, results }, null, 1),
)
const fail = results.filter((x) => x.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
