// Live smoke test: real browser, real local backend, synthetic data. No request interception.
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const API = (process.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const APP = process.env.APP_URL ?? 'http://localhost:5173'
// Credentials come from a local file outside the repository (never printed, never written to a report).
const ROLE = process.env.LIVE_ROLE ?? 'admin'
let { LIVE_EMAIL, LIVE_PASSWORD } = process.env
if (!LIVE_EMAIL && process.env.LIVE_CREDENTIALS_FILE) {
  const c = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[ROLE]
  LIVE_EMAIL = c.email
  LIVE_PASSWORD = c.password
}
const host = new URL(API).hostname
if (!['localhost', '127.0.0.1'].includes(host)) throw new Error(`Refusing to run against ${host}: local backends only.`)
if (!LIVE_EMAIL || !LIVE_PASSWORD) throw new Error('Set LIVE_CREDENTIALS_FILE (and LIVE_ROLE), or LIVE_EMAIL and LIVE_PASSWORD.')
const outside = []

const PAGES = [
  ['management overview', '/crm/executive', 'Management overview'],
  ['action center', '/crm/action-center', 'Action center'],
  ['sales plans', '/crm/sales/planning', 'Sales planning & projections'],
  ['import and export', '/crm/sales/planning/transfer', 'Import and export'],
  ['marketing projections', '/crm/marketing/projections', null],
  ['customer payments', '/crm/finance/payments', 'Customer payments'],
  ['collection follow-ups', '/crm/finance/payments?tab=followups', 'Customer payments'],
  ['customer loans', '/crm/finance/payments?tab=loans', 'Customer payments'],
  ['refunds', '/crm/finance/payments?tab=refunds', 'Customer payments'],
  ['rolling forecast', '/crm/finance/forecast', 'Rolling cash forecast'],
  ['collection matrix', '/crm/finance/collections', null],
  ['scenarios', '/crm/finance/scenarios', 'Forecast scenarios'],
  ['milestones billing', '/crm/milestones?tab=billing', null],
  ['milestones certificates', '/crm/milestones?tab=certificates', null],
  ['cash reconciliation', '/crm/finance/cash-reconciliation', 'Cash reconciliation'],
  ['roles and permissions', '/admin/site-configuration', null],
  ...(process.env.LIVE_PLAN_ID ? [['plan detail', `/crm/sales/planning/${process.env.LIVE_PLAN_ID}`, null]] : []),
]
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const failed = []
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('request', (r) => {
  const u = new URL(r.url())
  if (u.pathname.startsWith('/api/') && u.origin !== API) outside.push(r.url())
})
page.on('response', (r) => {
  if (r.url().startsWith(`${API}/api/v1`) && r.status() >= 400)
    failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '')}`)
})
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(LIVE_EMAIL)
await page.locator('input[name=password]').fill(LIVE_PASSWORD)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 })
const results = []
await page.goto(`${APP}/crm/dashboard`, { waitUntil: 'networkidle' })
const groupToggle = page.getByRole('button', { name: /Sales Planning/ })
if ((await groupToggle.count()) && (await groupToggle.first().getAttribute('aria-expanded')) === 'false') await groupToggle.first().click()
const navLabels = await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link').allTextContents()
for (const [name, path, heading] of PAGES) {
  failed.length = 0
  errors.length = 0
  await page.goto(APP + path, { waitUntil: 'networkidle' })
  const found = heading ? (await page.getByRole('heading', { name: heading }).count()) > 0 : null
  // Persistence: a reload shows the same page.
  // The server rate-limits token refresh, so only the first few pages are reloaded.
  const reload = results.length < Number(process.env.LIVE_RELOAD_PAGES ?? 4)
  if (reload) await page.reload({ waitUntil: 'networkidle' })
  const again = heading && reload ? (await page.getByRole('heading', { name: heading }).count()) > 0 : null
  if (process.env.LIVE_SHOTS) await page.screenshot({ path: `${process.env.LIVE_SHOTS}/${ROLE}-${name.replaceAll(' ', '-')}.png`, fullPage: true })
  results.push({ name, path, heading: found, afterReload: again, failedRequests: [...failed], scriptErrors: [...errors] })
}
await browser.close()
fs.writeFileSync(`e2e/live-results-${ROLE}.json`, JSON.stringify({ role: ROLE, requestsOutsideLocalBackend: outside, navLabels, api: API, at: new Date().toISOString(), results }, null, 1))
console.log(JSON.stringify(results.map((r) => ({ ...r, failedRequests: r.failedRequests.length })), null, 1))
