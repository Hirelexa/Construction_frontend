// RC4.3 department access in the browser: a department-limited Marketing Head (what is offered, what is closed, a direct
// link to a closed screen, no organization scope, API refusals), the Finance Head who is never limited, and the Department
// access administration screen (add and remove a limit, no change to one's own access).
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const tokens = {}
async function token(role) {
  if (!tokens[role])
    tokens[role] = (
      await (
        await fetch(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(creds[role]),
        })
      ).json()
    ).access_token
  return tokens[role]
}
async function api(role, method, path, body) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token(role)}`,
      'Content-Type': 'application/json',
      ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
async function session(role, project) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1700 } })
  if (project)
    await ctx.addInitScript((x) => {
      localStorage.setItem('project:selected', x)
      localStorage.removeItem('project:last')
    }, project)
  const page = await ctx.newPage()
  await page.goto(`${APP}/sign-in`)
  await page.locator('input[name=email]').fill(creds[role].email)
  await page.locator('input[name=password]').fill(creds[role].password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.includes('sign-in'))
  return page
}
const base = `${APP}/crm/finance/fpna`
const CLOSED = [
  'Rolling cash flow',
  'Consolidated forecast',
  'Scenarios',
  'Forecast history',
  'Fund transfers',
  'Bank reconciliation',
  'Company facilities',
  'Debt schedule',
  'Revenue planning',
  'Month close',
  'Budget reconciliation',
  'Lenders',
]
const OPEN = [
  'Annual planner',
  'Twelve-month grid',
  'Budget utilisation',
  'Carry-forward and redistribution',
  'Transfers and supplements',
  'Cash inflows',
  'Cash outflows',
  'Financial approvals',
]
// ---- the department-limited Marketing Head
const mh = await session('marketing_head')
await mh.goto(`${base}/budgets`, { waitUntil: 'networkidle' })
await mh.waitForTimeout(1500)
const nav = await mh.locator('main nav a, main a').allInnerTexts()
const banner = await mh
  .getByText('Limited access.')
  .first()
  .innerText()
  .catch(() => '')
rec(
  'a limited person is told what they are limited to',
  /Marketing/.test(banner) && /closed to you/.test(banner),
  banner.replace(/\s+/g, ' ').slice(0, 160),
)
rec(
  'screens that mix departments are not offered',
  CLOSED.every((t) => !nav.some((n) => n.trim() === t)),
  CLOSED.filter((t) => nav.some((n) => n.trim() === t)).join(', ') || 'none offered',
)
rec(
  'their own department screens are offered',
  OPEN.every((t) => nav.some((n) => n.trim() === t)),
  OPEN.filter((t) => !nav.some((n) => n.trim() === t)).join(', ') || 'all offered',
)
rec(
  'no organization scope toggle',
  (await mh.getByRole('button', { name: 'Organization' }).count()) === 0,
)
await mh.screenshot({ path: `${OUT}/rc43-limited-budgets.png`, fullPage: true })
for (const path of ['forecast', 'fund-transfers', 'matching', 'forecast-history', 'close']) {
  await mh.goto(`${base}/${path}`, { waitUntil: 'networkidle' })
  await mh.waitForTimeout(800)
  const t = await mh.locator('main').innerText()
  rec(
    `a direct link to ${path} is closed with the reason`,
    /This screen is closed to you/.test(t) || /do not have access/.test(t),
    t.match(/This screen is closed to you|do not have access to this screen/)?.[0] ??
      t.slice(0, 80),
  )
}
await mh.goto(`${base}/forecast`, { waitUntil: 'networkidle' })
await mh.waitForTimeout(800)
await mh.screenshot({ path: `${OUT}/rc43-limited-closed-screen.png`, fullPage: true })
const me = (await api('marketing_head', 'GET', `/projects/${BIRCH}/fpna/department-scopes/me`)).body
rec(
  'the server says limited, to Marketing',
  me.limited === true && me.departments.some((d) => /Marketing/.test(d.name)),
  me.note,
)
for (const [what, p] of [
  ['forecasts', 'forecasts?scope=project&limit=1'],
  ['forecast versions', 'forecast-versions?kind=planning'],
  [
    'bank rows',
    'bank-rows?start=2026-12-01&end=2026-12-31&account_id=924c5bbe-0000-0000-0000-000000000000',
  ],
  ['transfers', 'transfers'],
]) {
  const r = await api('marketing_head', 'GET', `/projects/${BIRCH}/fpna/${p}`)
  rec(
    `the server refuses ${what} to a limited person`,
    r.status === 403 || r.status === 422 || r.status === 404,
    String(r.status),
  )
}
const own = await api(
  'marketing_head',
  'GET',
  `/projects/${BIRCH}/fpna/budgets?fiscal_start=2026-04-01&limit=20`,
)
rec(
  'budgets are listed (only those whose every line is theirs)',
  own.status === 200,
  `${own.status}, ${own.body?.items?.length ?? 0} budget(s)`,
)
// ---- the Finance Head is never limited
const fh = await session('finance_head')
await fh.goto(`${base}/budgets`, { waitUntil: 'networkidle' })
await fh.waitForTimeout(1500)
const fnav = await fh.locator('main nav a, main a').allInnerTexts()
rec(
  'the Finance Head (all departments) is offered every screen, with no limit banner',
  CLOSED.filter((t) => t !== 'Consolidated forecast').every((t) =>
    fnav.some((n) => n.trim() === t),
  ) && (await fh.getByText('Limited access.').count()) === 0,
  CLOSED.filter((t) => !fnav.some((n) => n.trim() === t)).join(', ') || 'all offered',
)
// ---- Department access administration (Administrator)
const ad = await session('admin', BIRCH)
await ad.goto(`${base}/department-access`, { waitUntil: 'networkidle' })
await ad.waitForTimeout(2000)
const t0 = await ad.locator('main').innerText()
rec(
  "the screen shows the person's own access and the existing limits",
  /Your own access on this project/.test(t0) && /Marketing/.test(t0),
  t0.match(/Not limited[^.]*\./)?.[0] ?? '',
)
await ad.screenshot({ path: `${OUT}/rc43-department-access.png`, fullPage: true })
const people = (await api('admin', 'GET', `/projects/${BIRCH}/fpna/lookups?kind=user&limit=100`))
  .body.items
const deps = (
  await api('admin', 'GET', `/projects/${BIRCH}/fpna/lookups?kind=department&limit=100`)
).body.items
const viewerUser = people.find((p) => /viewer/i.test(p.label))
const dept = deps.find((d) => /Sales/.test(d.label)) ?? deps[0]
if (viewerUser && dept) {
  await ad.getByRole('button', { name: /Add a limit/ }).click()
  const d = ad.getByRole('dialog').last()
  await d.getByPlaceholder('Search person').click()
  await d.getByPlaceholder('Search person').fill(viewerUser.label.split(' ')[0])
  await ad.waitForTimeout(900)
  await ad.locator('[role=listbox] [role=option]').first().click()
  await d.getByPlaceholder('Search department').click()
  await d.getByPlaceholder('Search department').fill(dept.label.split(' ')[0])
  await ad.waitForTimeout(900)
  await ad.locator('[role=listbox] [role=option]').first().click()
  await d.getByRole('button', { name: 'Confirm' }).click()
  await ad.waitForTimeout(2500)
  const rows = (
    await api('admin', 'GET', `/projects/${BIRCH}/fpna/department-scopes?user_id=${viewerUser.id}`)
  ).body.items
  rec(
    'a limit is added from the screen',
    rows.length >= 1 && rows.some((r) => r.department_id === dept.id),
    `${rows.length} row(s) for ${viewerUser.label}`,
  )
  const vme = (await api('viewer', 'GET', `/projects/${BIRCH}/fpna/department-scopes/me`)).body
  rec('the person is then limited, according to the server', vme?.limited === true, vme?.note ?? '')
  await ad.reload({ waitUntil: 'networkidle' })
  await ad.waitForTimeout(1500)
  await ad.screenshot({ path: `${OUT}/rc43-department-access-added.png`, fullPage: true })
  await ad
    .locator('tr', { hasText: dept.label })
    .first()
    .getByRole('button', { name: /Remove/ })
    .click()
  const rd = ad.getByRole('dialog').last()
  await rd.getByRole('button', { name: 'Remove' }).click()
  await ad.waitForTimeout(2500)
  const after = (
    await api('admin', 'GET', `/projects/${BIRCH}/fpna/department-scopes?user_id=${viewerUser.id}`)
  ).body.items
  rec(
    'the limit is removed from the screen and the person is not limited again',
    after.length === 0 &&
      (await api('viewer', 'GET', `/projects/${BIRCH}/fpna/department-scopes/me`)).body.limited ===
        false,
  )
} else rec('a person and a department could be picked', false, 'lookups returned nothing')
await ad.goto(`${base}/department-access`, { waitUntil: 'networkidle' })
fs.writeFileSync(
  'e2e/fpna-rc43-scope-results.json',
  JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
)
await browser.close()
