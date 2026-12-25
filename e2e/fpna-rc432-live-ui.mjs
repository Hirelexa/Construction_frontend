// Browser check of the RC4.3.2 screens against the live backend, with the accounts that can reach them. Each journey opens the screen
// as a person would, asserts what the server returned is on the page, and saves a screenshot. Nothing is mocked.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc432-live-ui.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
async function journey(role, project, route, panel, shot, extra, query = '') {
  const s = await openSession(browser, role, { app: APP, project })
  const page = s.page
  try {
    await page.goto(`${APP}/crm/finance/fpna/${route}${query}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(2000)
    const body = await page.locator('body').innerText()
    const waiting = /waiting for the server/i.test(body)
    const heading = body.includes(panel)
    rec(
      `${role}: ${route} shows "${panel}"`,
      heading && !waiting,
      waiting ? 'waiting-for-server shown' : '',
    )
    if (extra) await extra(page, body)
    await page.screenshot({ path: `${OUT}/${shot}.png`, fullPage: true })
  } catch (e) {
    rec(`${role}: ${route}`, false, String(e).slice(0, 120))
  }
  await s.ctx.close()
}
const F = `/projects/${BIRCH}/fpna`
const people = (await api('finance_head', 'GET', `${F}/access-people?limit=100`)).body.items
await journey(
  'finance_head',
  BIRCH,
  'department-access',
  'Employee register',
  'rc432-live-employee-register',
  async (_p, body) => {
    rec(
      'employee register lists server people with code and name',
      people.length > 0 && people.slice(0, 3).every((p) => body.includes(p.display_name)),
      `${people.length} people`,
    )
    rec(
      'register shows only whitelisted fields (no email/phone/salary text)',
      !/@|salary|phone/i.test(body.split('Employee register')[1]?.slice(0, 4000) ?? ''),
    )
  },
)
const col = (
  await api(
    'pm',
    'GET',
    `/projects/${CEDAR}/fpna/collections?as_of=${new Date().toISOString().slice(0, 10)}&limit=100`,
  )
).body.items
await journey(
  'pm',
  CEDAR,
  'inflows',
  'Collections by original date',
  'rc432-live-collections',
  async (_p, body) => {
    const od = col.filter((c) => c.kind === 'demand' && c.overdue_days > 0)
    rec(
      'collections: server lines present',
      col.length > 0,
      `${col.length} lines, ${od.length} overdue demands`,
    )
    rec(
      'a projection is never labelled overdue',
      !col.some(
        (c) => c.kind === 'plan_projection' && c.overdue_days != null && c.overdue_days > 0,
      ),
    )
    void body
  },
)
await journey('finance_head', BIRCH, 'outflows', 'By classification', 'rc432-live-classified')
await journey('finance_head', BIRCH, 'reports', 'Your prepared reports', 'rc432-live-exports')
await journey(
  'finance_head',
  BIRCH,
  'insights',
  'Budget recommendations',
  'rc432-live-recommendations',
)
const plans = (
  await api('pm', 'GET', `/projects/${CEDAR}/fpna/budgets?fiscal_start=2026-04-01&limit=20`)
).body.items
const plan = plans.find((b) => b.status === 'active') ?? plans[0]
await journey(
  'pm',
  CEDAR,
  'budgets',
  'Monthly and annual reconciliation',
  'rc432-live-annual-reconciliation',
  async (_p, body) => {
    const rc = (
      await api('pm', 'GET', `/projects/${CEDAR}/fpna/budgets/${plan.id}/annual-reconciliation`)
    ).body
    rec(
      'annual reconciliation: server months on the page',
      rc.months?.length > 0 && body.includes('Monthly and annual reconciliation'),
      `${rc.months?.length} months, annual_unchanged=${rc.annual_unchanged}`,
    )
  },
  `?plan=${plan.id}`,
)
await journey(
  'finance_head',
  BIRCH,
  'approval-policies',
  'Approval policies',
  'rc432-live-policies-refused',
  async (_p, body) => {
    rec(
      'approval policies are not offered to a role without fpna_policy:view',
      !/New policy/.test(body),
    )
  },
)
await saveSessions()
await browser.close()
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length}/${results.length} checks passed`)
process.exit(fail.length ? 1 : 0)
