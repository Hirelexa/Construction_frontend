// Approval policy journey in real browser sessions of the dedicated accounts on Cedar (synthetic values, start date 2030, retired at the
// end): the administrator picks eligible approvers from the server's lookup, creates and validates a draft, a different person activates
// it, the administrator edits it into a new version, the history is read, boundary amounts are previewed on the screen and compared with
// the server's simulation, and the policies are retired. A viewer and a restricted user are checked in their own browsers.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-policy-browser.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const route = `${APP}/crm/finance/fpna/approval-policies`
const res = []
const rec = (n, ok, note = '') => {
  res.push(ok)
  console.log(ok ? 'PASS' : 'FAIL', n, note)
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const settle = (p, ms = 1500) => p.waitForLoadState('networkidle').then(() => p.waitForTimeout(ms))
const ts = Date.now() % 100000
const NAME = `Browser band ${ts}`
const A = await openSession(browser, 'policy_admin', { app: APP, project: CEDAR })
const pg = A.page
await pg.goto(route, { waitUntil: 'networkidle' })
await settle(pg)
await pg.getByRole('button', { name: 'New policy' }).first().click()
const d = pg.getByRole('dialog')
await d.getByLabel('Policy name').fill(NAME)
await d.getByLabel('Transaction type').selectOption({ label: 'Budget movement' })
await d.getByLabel(/Minimum amount/).fill('0.00')
await d.getByLabel(/Maximum amount/).fill('1000000.00')
const pick = async (label, n) => {
  const box = d.getByRole('combobox', { name: label })
  await box.click()
  await pg.waitForTimeout(1200)
  const opts = pg.getByRole('listbox', { name: `${label} results` }).getByRole('option')
  const count = await opts.count()
  if (count <= n) return false
  await opts.nth(n).click()
  return true
}
await d.getByLabel('Level 1 name').fill('Checker')
rec(
  'level 1: an eligible approver is offered by the server and chosen',
  await pick('Level 1 approver', 0),
)
await d.getByRole('button', { name: 'Add a level' }).click()
await d.getByLabel('Level 2 name').fill('Head')
rec('level 2: a second eligible approver is chosen', await pick('Level 2 approver', 1))
await d.getByLabel('Effective from').fill('2030-01-01')
await d.getByLabel('Reason').fill('Synthetic acceptance policy')
await pg.screenshot({ path: `${OUT}/rc432-policy-editor-approvers.png` })
rec(
  'Save is disabled until the server has validated the policy',
  await d.getByRole('button', { name: 'Save as draft' }).isDisabled(),
)
await d.getByRole('button', { name: /Validate with the server/ }).click()
await pg.waitForTimeout(2000)
rec(
  'the server accepts the policy and Save is enabled',
  await d.getByRole('button', { name: 'Save as draft' }).isEnabled(),
  (await d.innerText()).match(/accepted[^\n]*/i)?.[0] ?? '',
)
await d.getByRole('button', { name: 'Save as draft' }).click()
await pg.waitForTimeout(2500)
const row = (p) => p.locator('tr', { hasText: NAME })
rec('the draft is in the register', (await row(pg).count()) === 1)
rec(
  'the author is not offered Activate on their own draft',
  (await row(pg).getByRole('button', { name: 'Activate' }).count()) === 0,
)
await pg.screenshot({ path: `${OUT}/rc432-policy-draft.png`, fullPage: true })
// a different person activates
const B = await openSession(browser, 'policy_approver', { app: APP, project: CEDAR })
await B.page.goto(route, { waitUntil: 'networkidle' })
await settle(B.page)
await row(B.page).getByRole('button', { name: 'Activate' }).click()
await B.page.getByRole('dialog').last().locator('textarea').fill('Independent activation')
await B.page.getByRole('dialog').last().getByRole('button', { name: 'Activate' }).click()
await B.page.waitForTimeout(2500)
rec('a different person activates it', /active/.test(await row(B.page).innerText()))
// boundary amounts on the screen, compared with the server's own simulation
const policies = (
  await api('policy_viewer', 'GET', `/projects/${CEDAR}/fpna/approval-policies?limit=100`)
).body.items
const mine = policies.find((p) => p.name === NAME)
for (const amt of ['999999.99', '1000000.00', '1000000.01']) {
  const sim = await api(
    'policy_viewer',
    'POST',
    `/projects/${CEDAR}/fpna/approval-policies/simulate`,
    { transaction_type: 'budget_movement', amount: amt, project_id: CEDAR, as_of: '2030-06-01' },
  )
  const box = pg.getByRole('region', { name: /Preview the approval path/ }).first()
  void box
  await pg.reload({ waitUntil: 'networkidle' })
  await settle(pg, 800)
  await pg.getByLabel(/Illustrative amount/).fill(amt)
  await pg.getByLabel('As of').fill('2030-06-01')
  await pg.getByRole('button', { name: 'Preview', exact: true }).click()
  await pg.waitForTimeout(1800)
  const text = await pg.getByLabel('Approval path preview').innerText()
  const covered = /A policy covers this amount/.test(text)
  rec(
    `₹${amt}: the screen preview and the server simulation agree (${sim.body.coverage}${sim.body.policy_id === mine?.id ? ', this policy' : ''})`,
    (sim.body.coverage === 'covered') === covered,
    text.replace(/\s+/g, ' ').slice(0, 110),
  )
}
await pg.screenshot({ path: `${OUT}/rc432-policy-boundary-preview.png`, fullPage: true })
// new version through Edit on the active policy
await pg.reload({ waitUntil: 'networkidle' })
await settle(pg, 800)
await row(pg).getByRole('button', { name: 'Edit' }).click()
const e = pg.getByRole('dialog')
await e.getByLabel(/Maximum amount/).fill('1500000.00')
await e.getByLabel('Reason').fill('Synthetic raise of the limit')
await e.getByRole('button', { name: 'Save as draft' }).click()
await pg.waitForTimeout(2500)
const versions = (
  await api('policy_viewer', 'GET', `/projects/${CEDAR}/fpna/approval-policies/${mine.id}/versions`)
).body.items
rec(
  'editing the active policy made a new version and kept the first',
  versions.length >= 2,
  `${versions.length} versions`,
)
await row(pg).first().getByRole('button', { name: 'History' }).click()
await pg.waitForTimeout(1500)
rec(
  'the history drawer lists the versions with who prepared and activated them',
  /Policy history/.test(await pg.locator('body').innerText()) &&
    /Activated by/.test(await pg.locator('body').innerText()),
)
await pg.screenshot({ path: `${OUT}/rc432-policy-history.png`, fullPage: true })
await pg.keyboard.press('Escape')
// viewer and restricted user
const V = await openSession(browser, 'policy_viewer', { app: APP, project: CEDAR })
await V.page.goto(route, { waitUntil: 'networkidle' })
await settle(V.page)
const vb = await V.page.locator('body').innerText()
rec(
  'the viewer reads the policies but has no New policy, Edit, Activate or Retire',
  /Approval policies/.test(vb) &&
    !/New policy/.test(vb) &&
    (await V.page.getByRole('button', { name: /^(Edit|Activate|Retire)$/ }).count()) === 0,
)
const R = await openSession(browser, 'viewer', { app: APP, project: CEDAR })
await R.page.goto(route, { waitUntil: 'networkidle' })
await settle(R.page)
const rb = await R.page.locator('body').innerText()
await R.page.screenshot({ path: `${OUT}/rc432-policy-restricted-refused.png` })
rec(
  'the restricted user is refused on the direct route (no policy list, no New policy)',
  !/New policy/.test(rb) &&
    !/Routine movements|Browser band/.test(rb) &&
    !(await R.page.getByRole('table').count()),
  rb.replace(/\s+/g, ' ').slice(0, 140),
)
rec(
  'and has no Approval policies entry in the navigation',
  (await R.page.getByRole('link', { name: 'Approval policies' }).count()) === 0,
)
// cleanup: retire every synthetic policy of this run
for (const p of (
  await api('policy_approver', 'GET', `/projects/${CEDAR}/fpna/approval-policies?limit=100`)
).body.items.filter(
  (x) => x.effective_from === '2030-01-01' && ['draft', 'active'].includes(x.status),
)) {
  await api(
    'policy_approver',
    'POST',
    `/projects/${CEDAR}/fpna/approval-policies/${p.id}/actions`,
    { action: 'retire', expected_version: p.version, reason: 'cleanup of synthetic policy' },
  )
}
const left = (
  await api('policy_approver', 'GET', `/projects/${CEDAR}/fpna/approval-policies?limit=100`)
).body.items.filter(
  (x) => x.effective_from === '2030-01-01' && ['draft', 'active'].includes(x.status),
)
rec('every synthetic policy is retired', left.length === 0, `${left.length} left`)
await saveSessions()
await browser.close()
console.log(`${res.filter(Boolean).length}/${res.length}`)
process.exit(res.every(Boolean) ? 0 : 1)
