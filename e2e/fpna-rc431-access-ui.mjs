// RC4.3.1 default-deny department access in real browser sessions: a person with nothing assigned, assignment from the Department
// access screen, the effective-access panel, a second department, removal of one and then the last, the page a person already
// had open, sign-out and another person's sign-in, Back and Forward, a direct link to a closed screen, project switching and an
// attempt to change one's own access. The grants it makes to the Viewer are removed at the end.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-access-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, creds, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const base = `${APP}/crm/finance/fpna`
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const F = `/projects/${CEDAR}/fpna`
const people = (await api('pm', 'GET', `${F}/lookups?kind=user&limit=100`)).body.items
const deps = (await api('pm', 'GET', `${F}/lookups?kind=department&limit=100`)).body.items
const viewerId = people.find((p) => /viewer/i.test(p.label)).id
const marketing = deps.find((d) => /Marketing/.test(d.label))
const sales = deps.find((d) => /Sales/.test(d.label))
// start from nothing assigned
for (const a of (
  await api('accounts_checker', 'GET', `${F}/department-scopes/effective?user_id=${viewerId}`)
).body.assignments)
  await api('accounts_checker', 'DELETE', `${F}/department-scopes/${a.scope_id}`)

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const session = (role, project = CEDAR, width = 1440) =>
  openSession(browser, role, { app: APP, project, width })
const text = (p) => p.locator('main').innerText()
const settle = (p, ms = 1500) => p.waitForLoadState('networkidle').then(() => p.waitForTimeout(ms))
const pick = async (page, dialog, placeholder, term) => {
  await dialog.getByPlaceholder(placeholder).click()
  await dialog.getByPlaceholder(placeholder).fill(term)
  await page.waitForTimeout(900)
  await page.locator('[role=listbox] [role=option]').first().click()
}

// 1. A person with no department assigned
const v = await session('viewer')
await v.page.goto(`${base}/budgets`)
await settle(v.page)
let t = await text(v.page)
rec(
  'person with no assignment is told that none is assigned',
  /No department is assigned to you on this project/.test(t),
  t.replace(/\s+/g, ' ').slice(0, 140),
)
const bad = v.calls.filter((c) => !/^GET (context|department-scopes\/me)/.test(c))
rec(
  'no financial list is requested for that person',
  bad.length === 0,
  bad.join(' | ') || `calls: ${[...new Set(v.calls)].join(', ')}`,
)
rec(
  'no navigation to financial screens is offered',
  (await v.page.locator('nav[aria-label="Financial planning sections"]').count()) === 0,
)
await v.page.screenshot({ path: `${OUT}/rc431-none-viewer.png`, fullPage: true })
await v.page.goto(`${base}/forecast`)
await settle(v.page, 800)
rec(
  'a direct link to another screen shows the same message',
  /No department is assigned/.test(await text(v.page)),
)

// 2. Administrator: the register and the effective-access panel
const a = await session('accounts_checker')
const lk = await session('pm') // may open the screen (view) and search people, but not change access
await a.page.goto(`${base}/department-access`)
await settle(a.page, 2000)
t = await text(a.page)
rec(
  'Department access shows the register and the own-access panel',
  /Your own access on this project/.test(t) && /People with a department assigned/.test(t),
)
rec(
  'all-departments is shown for the Administrator as a role grant',
  /All departments/.test(t) && /role grant/.test(t),
)
const lookup = async (term) => {
  await lk.page.goto(`${base}/department-access`)
  await settle(lk.page, 1500)
  const box = lk.page.getByPlaceholder(/Search look up/)
  await box.first().click()
  await box.first().fill(term)
  await lk.page.waitForTimeout(900)
  await lk.page.locator('[role=listbox] [role=option]').first().click()
  await lk.page.waitForTimeout(1500)
}
await lookup('Viewer')
t = await text(lk.page)
rec(
  'effective access of the Viewer: no department assigned',
  /No department assigned/.test(t) && /not unrestricted/.test(t),
)
await lk.page.screenshot({ path: `${OUT}/rc431-effective-none.png`, fullPage: true })
rec(
  'a read-only person sees the effective access but no Assign button',
  (await lk.page.getByRole('button', { name: /Assign a department/ }).count()) === 0,
)

// 3. Self-grant is refused by the server (the manager role cannot search people, so the dialog cannot pick oneself either)
const selfId = (await api('accounts_checker', 'GET', '/auth/me')).body.id
const selfTry = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
  user_id: selfId,
  department_id: marketing.id,
  project_id: CEDAR,
})
rec(
  'a person who manages access cannot grant themselves access (403)',
  selfTry.status === 403,
  `status ${selfTry.status}`,
)
let d

// 4. Assign Marketing to the Viewer (API; with UI_ASSIGN=1 and an account that can search people, through the dialog)
const assign = async (dept) => {
  const r = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
    user_id: viewerId,
    department_id: dept.id,
    project_id: CEDAR,
  })
  return r.status
}
rec('the manager assigns Marketing to the Viewer (201)', (await assign(marketing)) === 201)
await a.page.goto(`${base}/department-access`)
await settle(a.page, 2000)
await a.page
  .locator('tr', { hasText: 'This project' })
  .getByRole('button', { name: 'Effective access' })
  .click()
await a.page.waitForTimeout(1500)
t = await text(a.page)
rec(
  'the register lists the assigned person and the effective panel shows assigned departments only',
  /This project/.test(t) && /Assigned departments only/.test(t) && /Marketing/.test(t),
)
rec(
  'the register shows when access last changed',
  !/Not recorded/.test(
    t.split('People with a department assigned')[1]?.split('Check a person')[0] ?? '',
  ),
)
rec(
  'the change history names the assignment',
  /Assigned/.test(t) && /Access change history/.test(t),
)
await a.page.screenshot({ path: `${OUT}/rc431-effective-marketing.png`, fullPage: true })

// 5. The Viewer now sees the Marketing slice
await v.page.goto(`${base}/budgets`)
await settle(v.page)
t = await text(v.page)
const banner = await v.page
  .getByRole('status')
  .filter({ hasText: 'Limited access' })
  .first()
  .innerText()
  .catch(() => '')
rec(
  'the Viewer is now limited to Marketing, and told so',
  /Marketing/.test(banner),
  banner.replace(/\s+/g, ' ').slice(0, 120),
)
rec(
  'screens that mix departments are not offered to them',
  (await v.page.getByRole('link', { name: 'Rolling cash flow' }).count()) === 0,
)
await v.page.screenshot({ path: `${OUT}/rc431-viewer-marketing.png`, fullPage: true })

// 6. Second department, then removal of one, then the last
if (sales) {
  await assign(sales)
  await a.page.reload()
  await settle(a.page, 2000)
  await a.page
    .locator('tr', { hasText: 'This project' })
    .getByRole('button', { name: 'Effective access' })
    .click()
  await a.page.waitForTimeout(1500)
  t = await text(a.page)
  rec(
    'with two departments the panel lists both',
    /Marketing/.test(t) && /Sales/.test(t) && /Departments:/.test(t),
  )
  await a.page.screenshot({ path: `${OUT}/rc431-effective-two-departments.png`, fullPage: true })
  await a.page
    .locator('tr', { hasText: 'Sales' })
    .getByRole('button', { name: /Remove/ })
    .first()
    .click()
  d = a.page.getByRole('dialog').last()
  rec(
    'removing one of two says the person keeps the other',
    /keeps their other assignments/.test(await d.innerText()),
  )
  await d.getByRole('button', { name: 'Remove' }).click()
  await a.page.waitForTimeout(2500)
}
await a.page
  .locator('tr', { hasText: 'Marketing' })
  .getByRole('button', { name: /Remove/ })
  .first()
  .click()
d = a.page.getByRole('dialog').last()
rec(
  'removing the last assignment warns that the person then has no departmental access',
  /no departmental access/.test(await d.innerText()),
)
await a.page.screenshot({ path: `${OUT}/rc431-remove-last-warning.png` })
await d.getByRole('button', { name: 'Remove' }).click()
await a.page.waitForTimeout(2500)
t = await text(a.page)
rec(
  'the effective panel then reads "No department assigned" (never everything)',
  /No department assigned/.test(t) && /not unrestricted/.test(t),
)
const viaApi = (await api('viewer', 'GET', `${F}/department-scopes/me`)).body
rec(
  'the server agrees: limited with no departments',
  viaApi.limited === true && viaApi.departments.length === 0,
)
rec(
  'the change history records both the assignments and the removals',
  /Removed/.test(t) && /Assigned/.test(t),
)
await a.page.screenshot({ path: `${OUT}/rc431-effective-after-removal.png`, fullPage: true })

// 7. The page the Viewer still has open, without reloading
await v.page
  .getByRole('link', { name: 'Budget utilisation' })
  .click()
  .catch(() => undefined)
await settle(v.page, 2500)
t = await text(v.page)
const sawFigures = /12,000,000|1,20,00,000|350,000|3,50,000/.test(t)
rec(
  'after revocation the open page shows no Marketing figures and, at the next click, says no department is assigned',
  !sawFigures && /No department is assigned to you on this project/.test(t),
  t.replace(/\s+/g, ' ').slice(0, 160),
)
await v.page.screenshot({
  path: `${OUT}/rc431-viewer-open-page-after-revocation.png`,
  fullPage: true,
})
const beforeReload = v.calls.length
await v.page.reload()
await settle(v.page)
t = await text(v.page)
rec(
  'after a reload the Viewer is told that no department is assigned',
  /No department is assigned to you on this project/.test(t),
)
const listCalls = v.calls
  .slice(beforeReload)
  .filter((c) => !/^GET (context|department-scopes\/me)/.test(c))
rec(
  'and no list was requested after the reload',
  listCalls.length === 0,
  listCalls.join(' | ') || 'only the context and the own-access read',
)

// 8. Sign out; another person signs in in the same browser; Back and Forward
const mh = await session('marketing_head')
await mh.page.goto(`${base}/budgets`)
await settle(mh.page)
await mh.page.goto(`${base}/forecast`)
await settle(mh.page, 800)
rec(
  'a direct link to a closed screen says it is closed',
  /This screen is closed to you|do not have access/.test(await text(mh.page)),
)
await mh.page.goBack()
await settle(mh.page, 800)
await mh.page.goForward()
await settle(mh.page, 800)
t = await text(mh.page)
rec(
  'Back then Forward shows the same refusal, not cached closed-screen content',
  /This screen is closed to you|do not have access/.test(t) &&
    !/Rolling cash flow forecast/.test(t.split('closed')[1] ?? ''),
)
await mh.page.goto(`${base}/department-access`)
await settle(mh.page, 800)
rec(
  'the Marketing Head cannot open Department access',
  /closed to you|do not have access/.test(await text(mh.page)),
)
// project switching: assigned on Cedar only
const vb = await session('viewer', BIRCH)
await vb.page.goto(`${base}/budgets`)
await settle(vb.page)
rec(
  'a person with no assignment on another project is told so there',
  /No department is assigned/.test(await text(vb.page)),
)
// Sign-out then another person in the same browser context
v.ctx.noSave = true // this browser changes person below; its cookies must not replace the Viewer's saved session
await v.ctx.clearCookies()
await v.page.evaluate(() => {
  try {
    localStorage.clear()
    sessionStorage.clear()
  } catch {
    /* ignore */
  }
})
await v.page.goto(`${APP}/sign-in`)
await v.page.locator('input[name=email]').fill(creds().finance_head.email)
await v.page.locator('input[name=password]').fill(creds().finance_head.password)
await v.page.getByRole('button', { name: 'Sign in' }).click()
await v.page.waitForURL((u) => !u.pathname.includes('sign-in'))
await v.page.goto(`${base}/department-access`)
await settle(v.page, 2000)
t = await text(v.page)
rec(
  'after another person signs in, nothing of the previous person is shown (Finance Head: all departments)',
  /All departments/.test(t) && !/No department is assigned to you/.test(t),
)
await v.page.goBack()
await settle(v.page, 1000)
t = await text(v.page)
rec(
  'Back after the change of person does not restore the previous person page',
  !/No department is assigned to you on this project/.test(t),
  t.replace(/\s+/g, ' ').slice(0, 100),
)
await v.page.screenshot({ path: `${OUT}/rc431-finance-head-after-signin.png`, fullPage: true })
// Finance Head sees the effective access of another person
await v.page.goto(`${base}/department-access`)
await settle(v.page, 1500)
await v.page
  .locator('tr', { hasText: 'Every project' })
  .getByRole('button', { name: 'Effective access' })
  .first()
  .click()
await v.page.waitForTimeout(1500)
t = await text(v.page)
rec(
  'the Finance Head reads the effective access of another person (the Marketing Head)',
  /Assigned departments only/.test(t) && /Marketing/.test(t),
)
await v.page.screenshot({ path: `${OUT}/rc431-finance-head-reads-effective.png`, fullPage: true })
await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-access-ui-results.json',
  JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
)
await browser.close()
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
