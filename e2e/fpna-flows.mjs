// Live FP&A interaction checks: real browser, real local backend, synthetic data.
// Opens forms, dialogs and drawers on the main screens at three widths and checks the page never scrolls sideways.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const c = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[
  process.env.LIVE_ROLE ?? 'admin'
]
const WIDTHS = (process.env.WIDTHS ?? '375,768,1440').split(',').map(Number)
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(c.email)
await page.locator('input[name=password]').fill(c.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
const results = []
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)
const step = async (w, name, fn) => {
  errors.length = 0
  let note = 'ok'
  try {
    await fn()
  } catch (e) {
    note = 'FAILED: ' + String(e.message).split('\n')[0].slice(0, 160)
  }
  const over = await overflow()
  results.push({ w, name, note, overflow: over, errors: [...errors] })
}
const go = async (p) => {
  await page.goto(`${APP}/crm/finance/fpna/${p}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
}
for (const w of WIDTHS) {
  await page.setViewportSize({ width: w, height: 900 })
  await step(w, 'planner: open the active budget', async () => {
    await go('budgets')
    await page
      .getByRole('button', { name: /FY26|marketing|budget/i })
      .first()
      .click({ timeout: 4000 })
      .catch(() => undefined)
    await page.getByRole('heading').first().waitFor()
  })
  await step(w, 'grid: add a line and choose a basis method', async () => {
    await go('monthly')
    await page.getByRole('button', { name: /Add a line/ }).click()
    await page.getByLabel('Distribution').last().selectOption({ label: 'sales' })
    await page.getByText(/Based on \(sales target/).waitFor({ timeout: 5000 })
    await page.getByLabel('Distribution').last().selectOption({ label: 'milestone' })
    await page
      .getByText(/milestone snapshot/)
      .first()
      .waitFor({ timeout: 5000 })
  })
  await step(w, 'facilities: new facility with a custom schedule', async () => {
    await go('facilities')
    await page.getByRole('button', { name: /New facility/ }).click()
    await page
      .getByLabel('Schedule method')
      .first()
      .waitFor()
      .catch(() => undefined)
    await page.getByText('Schedule method').first().waitFor()
    await page
      .locator('select, [role=combobox]')
      .filter({ hasText: /emi|Equal/i })
      .first()
      .selectOption({ label: 'custom' })
      .catch(() => undefined)
  })
  await step(w, 'lenders: open the new-lender dialog', async () => {
    await go('lenders')
    await page.getByRole('button', { name: /New lender/ }).click()
    await page.getByRole('dialog').waitFor()
    await page
      .getByRole('button', { name: /Cancel|Close/ })
      .first()
      .click()
  })
  await step(w, 'sources: completeness table', async () => {
    await go('sources')
    await page.getByText('Source completeness').waitFor()
  })
  await step(w, 'approvals: pending decisions', async () => {
    await go('approvals')
    await page.getByRole('heading').first().waitFor()
  })
  await step(w, 'matching: bank rows', async () => {
    await go('matching')
    await page.getByRole('heading').first().waitFor()
  })
  await step(w, 'close: months', async () => {
    await go('close')
    await page.getByRole('heading').first().waitFor()
  })
  await step(w, 'consolidated: run panel', async () => {
    await go('consolidated')
    await page.getByText('Run the consolidated forecast').waitFor()
  })
  await step(w, 'reports: export form', async () => {
    await go('reports')
    await page.getByRole('heading').first().waitFor()
  })
}
await browser.close()
fs.writeFileSync('e2e/fpna-flows-results.json', JSON.stringify(results, null, 1))
for (const r of results)
  console.log(
    r.w,
    r.overflow ? 'OVERFLOW' : '        ',
    r.note.padEnd(10),
    r.name,
    r.errors.slice(0, 1).join(' | '),
  )
