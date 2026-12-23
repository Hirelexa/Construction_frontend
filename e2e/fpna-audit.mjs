// UI text audit across every FP&A screen: raw ids, unformatted money, broken values, titles, filters and states.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const c = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[
  process.env.LIVE_ROLE ?? 'admin'
]
const SHOTS = process.env.LIVE_SHOTS
const SCREENS = [
  'overview',
  'budgets',
  'departments',
  'projects',
  'monthly',
  'utilization',
  'carry',
  'transfers',
  'revisions',
  'revenue',
  'inflows',
  'outflows',
  'facilities',
  'schedules',
  'matching',
  'reconciliation',
  'forecast',
  'consolidated',
  'scenarios',
  'insights',
  'approvals',
  'close',
  'reports',
  'lenders',
  'sources',
]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (
  await browser.newContext({ viewport: { width: 1440, height: Number(process.env.H ?? 1000) } })
).newPage()
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(c.email)
await page.locator('input[name=password]').fill(c.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
const out = []
for (const id of SCREENS) {
  await page.goto(`${APP}/crm/finance/fpna/${id}?fy=2026`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1800)
  const r = await page.evaluate(() => {
    const main = document.querySelector('main') ?? document.body
    const t = main.innerText
    // Content below the section tabs: skip the navigation block.
    const body = t.slice(Math.max(0, t.indexOf('Financial sources') + 17))
    return {
      title: document.title,
      h1: document.querySelector('h1')?.textContent ?? null,
      breadcrumb: Boolean(document.querySelector('[aria-label*="readcrumb" i]')),
      filters: main.querySelectorAll('select, input:not([type=hidden]), [role=combobox]').length,
      tables: main.querySelectorAll('table').length,
      uuids: (
        body.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? []
      ).slice(0, 2),
      bareMoney: (body.match(/(?<![\d,.₹])\d{6,}\.\d{2}\b/g) ?? []).slice(0, 3),
      broken: (body.match(/NaN|undefined|\[object|Invalid Date|null\b/g) ?? []).slice(0, 3),
      zeroRs: (body.match(/₹0(?![.,\d])/g) ?? []).length,
      dash: (body.match(/—/g) ?? []).length,
      states: [
        'Loading…',
        'Could not load',
        'Cannot reach',
        'No ',
        'waiting for the server',
        'do not have access',
      ].filter((s) => body.includes(s)),
    }
  })
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/screen-${id}.png`, fullPage: true })
  out.push({ id, ...r })
  const flags = [
    r.uuids.length && 'UUID:' + r.uuids[0].slice(0, 8),
    r.bareMoney.length && 'BAREMONEY:' + r.bareMoney[0],
    r.broken.length && 'BROKEN:' + r.broken.join('|'),
    !r.h1 && 'NO-H1',
  ].filter(Boolean)
  console.log(
    id.padEnd(15),
    String(r.h1).padEnd(26),
    'filters',
    String(r.filters).padStart(2),
    'tables',
    r.tables,
    '₹0×' + r.zeroRs,
    '—×' + r.dash,
    r.states.join(','),
    flags.join(' '),
  )
}
await browser.close()
fs.writeFileSync('e2e/fpna-audit-results.json', JSON.stringify(out, null, 1))
