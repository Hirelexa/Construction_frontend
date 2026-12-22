// Live smoke test: real browser, real local backend, synthetic data. No request interception.
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const API = (process.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')
const APP = process.env.APP_URL ?? 'http://localhost:5173'
const { LIVE_EMAIL, LIVE_PASSWORD } = process.env
const host = new URL(API).hostname
if (!['localhost', '127.0.0.1'].includes(host)) throw new Error(`Refusing to run against ${host}: local backends only.`)
if (!LIVE_EMAIL || !LIVE_PASSWORD) throw new Error('Set LIVE_EMAIL and LIVE_PASSWORD (a synthetic account).')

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
]
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const failed = []
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('response', (r) => {
  if (r.url().startsWith(`${API}/api/v1`) && r.status() >= 400)
    failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '')}`)
})
await page.goto(`${APP}/sign-in`)
await page.getByLabel('Email').fill(LIVE_EMAIL)
await page.getByLabel('Password').fill(LIVE_PASSWORD)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 })
const results = []
for (const [name, path, heading] of PAGES) {
  failed.length = 0
  errors.length = 0
  await page.goto(APP + path, { waitUntil: 'networkidle' })
  const found = heading ? (await page.getByRole('heading', { name: heading }).count()) > 0 : null
  // Persistence: a reload shows the same page.
  await page.reload({ waitUntil: 'networkidle' })
  const again = heading ? (await page.getByRole('heading', { name: heading }).count()) > 0 : null
  results.push({ name, path, heading: found, afterReload: again, failedRequests: [...failed], scriptErrors: [...errors] })
}
await browser.close()
fs.writeFileSync('e2e/live-results.json', JSON.stringify({ api: API, at: new Date().toISOString(), results }, null, 1))
console.log(JSON.stringify(results.map((r) => ({ ...r, failedRequests: r.failedRequests.length })), null, 1))
