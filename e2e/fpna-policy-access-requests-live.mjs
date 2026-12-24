// Access-request journey, live: finance_head creates an organization-wide request, cannot decide it, sees it waiting in the browser;
// a different manager (accounts_checker) sees Approve/Reject and REJECTS it in the browser, so no grant is ever applied.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-policy-access-requests-live.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F = `/projects/${CEDAR}/fpna`
let fail = 0
const rec = (n, ok, note = '') => {
  if (!ok) fail++
  console.log(ok ? 'PASS' : 'FAIL', n, note)
}
const REASON = `Synthetic probe ${Date.now() % 100000} (to be rejected)`
const people = (await api('finance_head', 'GET', `${F}/access-people?limit=100`)).body.items
const target = people.find((x) => /sales/i.test(x.display_name)) ?? people[0]
const depts = (await api('finance_head', 'GET', `${F}/lookups?kind=department&limit=20`)).body.items
const dept = depts.find((x) => /sales/i.test(x.label)) ?? depts[0]
const r = await api('finance_head', 'POST', `${F}/access-requests`, {
  user_id: target.user_id,
  department_id: dept.id,
  reason: REASON,
})
rec(
  'finance_head creates an organization-wide request (pending)',
  r.status === 201 && r.body.status === 'pending',
  String(r.status),
)
const self = await api('finance_head', 'POST', `${F}/access-requests/${r.body.id}/actions`, {
  expected_version: r.body.version,
  action: 'approve',
  reason: 'self',
})
rec('the requester cannot approve it', self.status === 403, String(self.status))
const mineList = (await api('finance_head', 'GET', `${F}/access-requests?status=pending&limit=50`))
  .body.items
rec(
  'the requester is offered no decision action',
  (mineList.find((x) => x.id === r.body.id)?.actions ?? ['x']).every((a) => a === 'cancel'),
  JSON.stringify(mineList.find((x) => x.id === r.body.id)?.actions),
)
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const go = async (s) => {
  await s.page.goto(`${APP}/crm/finance/fpna/department-access`, { waitUntil: 'networkidle' })
  await s.page.waitForTimeout(2000)
  return s.page.locator('tr', { hasText: REASON })
}
const a = await openSession(browser, 'finance_head', { app: APP, project: CEDAR })
const rowA = await go(a)
rec(
  'requester screen: row shows Waiting for another person and no Approve',
  (await rowA.getByText('Waiting for another person').count()) === 1 &&
    (await rowA.getByRole('button', { name: 'Approve' }).count()) === 0,
)
const b = await openSession(browser, 'accounts_checker', { app: APP, project: CEDAR })
const rowB = await go(b)
rec(
  'different manager screen: Approve and Reject offered',
  (await rowB.getByRole('button', { name: 'Approve' }).count()) === 1 &&
    (await rowB.getByRole('button', { name: 'Reject' }).count()) === 1,
)
await rowB.getByRole('button', { name: 'Reject' }).click()
const dlg = b.page.getByRole('dialog').last()
rec('decision dialog has a labelled reason field', (await dlg.getByLabel(/Reason/).count()) === 1)
await dlg.getByLabel(/Reason/).fill('Rejected: synthetic probe only')
await dlg
  .getByRole('button', { name: /Reject|Confirm/ })
  .last()
  .click()
await b.page.waitForTimeout(2500)
const after = (
  await api('accounts_checker', 'GET', `${F}/access-requests?limit=100`)
).body.items.find((x) => x.id === r.body.id)
rec(
  'the request is rejected in the browser by the different manager (no grant applied)',
  after?.status === 'rejected',
  after?.status,
)
await saveSessions()
await browser.close()
console.log(fail ? `FAILED ${fail}` : 'ALL PASS')
process.exit(fail ? 1 : 0)
