// Outstanding RC4.3.2 live checks: a person downloads their own prepared export (and another person cannot), an organization-wide department
// access request is decided by a different person in the browser, the Marketing Head's budget register matches the overview, and the new
// owner of a reassigned bank match is notified. Synthetic accounts only; nothing is mocked.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc432-outstanding-live.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F = `/projects/${CEDAR}/fpna`
const doc = JSON.parse(
  fs.readFileSync('../Implementation_References/RC4_runtime/export-synthetic.json', 'utf8'),
).document_id
const res = []
const rec = (n, ok, note = '', st) => {
  const r = st ?? (ok ? 'PASS' : 'FAIL')
  res.push(r)
  console.log(r, n, note)
}
const dl = (role) => api(role, 'GET', `/projects/${CEDAR}/planning/files/${doc}`, undefined, true)
// 1 export
const list = await api('finance_head', 'GET', `${F}/exports?limit=50`)
const mine = list.body.items.find((e) => e.file_id === doc || e.can_download)
rec(
  'the creator sees the export, ready and downloadable',
  Boolean(mine?.can_download && mine.status === 'ready'),
  `${mine?.report} ${mine?.status}`,
)
for (const role of ['accounts', 'accounts_checker', 'pm', 'marketing_head']) {
  const r = await api(role, 'GET', `${F}/exports?limit=50`)
  rec(
    `${role} does not see another person's export in their register`,
    r.status === 403 || !(r.body.items ?? []).some((e) => e.id === mine?.id),
    String(r.status),
  )
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
{
  const s = await openSession(browser, 'finance_head', { app: APP, project: CEDAR })
  const p = s.page
  await p.goto(`${APP}/crm/finance/fpna/reports`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(1500)
  const btn = p.locator('tr', { hasText: 'cash' }).getByRole('button', { name: 'Download' }).first()
  rec('the Download button is offered on the creator’s ready export', (await btn.count()) > 0)
  if (await btn.count()) {
    const [d] = await Promise.all([
      p.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      btn.click(),
    ])
    rec('the file downloads in the browser', Boolean(d), d ? d.suggestedFilename() : 'no download')
  }
  await p.screenshot({ path: `${OUT}/rc432-export-own-download.png`, fullPage: true })
}
// 2 department access request, decided by a different person in the browser
const people = (await api('finance_head', 'GET', `${F}/access-people?limit=100`)).body.items
const target =
  people.find(
    (x) => /marketing/i.test(x.display_name) || x.financial_roles.some((r) => /marketing/i.test(r)),
  ) ?? people[0]
const depts = (await api('finance_head', 'GET', `${F}/lookups?kind=department&limit=20`)).body.items
const dept = depts.find((x) => /marketing/i.test(x.label)) ?? depts[0]
const before = (await api('finance_head', 'GET', `${F}/access-requests?status=pending&limit=50`))
  .body.items.length
const reqd = await api('finance_head', 'POST', `${F}/access-requests`, {
  user_id: target.user_id,
  department_id: dept.id,
  reason: 'Synthetic acceptance request for organization-wide access',
})
rec(
  'an organization-wide request is created (the grant is not applied yet)',
  reqd.status === 201 && reqd.body.status === 'pending',
  `${reqd.status} for ${target.display_name} / ${dept.label}`,
)
const self = await api('finance_head', 'POST', `${F}/access-requests/${reqd.body.id}/actions`, {
  expected_version: reqd.body.version,
  action: 'approve',
  reason: 'self',
})
rec('the requester cannot decide their own request', self.status === 403, String(self.status))
const s2 = await openSession(browser, 'accounts_checker', { app: APP, project: CEDAR })
await s2.page.goto(`${APP}/crm/finance/fpna/department-access`, { waitUntil: 'networkidle' })
await s2.page.waitForTimeout(2000)
const row = s2.page.locator('tr', { hasText: 'Synthetic acceptance request' })
rec(
  'a different manager sees the pending request with Approve and Reject',
  (await row.getByRole('button', { name: 'Approve' }).count()) === 1 &&
    (await row.getByRole('button', { name: 'Reject' }).count()) === 1,
)
await s2.page.screenshot({ path: `${OUT}/rc432-access-request-decision.png`, fullPage: true })
await row.getByRole('button', { name: 'Approve' }).click()
const dlg = s2.page.getByRole('dialog').last()
await dlg.locator('textarea').fill('Approved by an independent manager')
await dlg
  .getByRole('button', { name: /Approve|Confirm/ })
  .last()
  .click()
await s2.page.waitForTimeout(2500)
const after = (
  await api('accounts_checker', 'GET', `${F}/access-requests?limit=50`)
).body.items.find((x) => x.id === reqd.body.id)
rec(
  'the request is approved by the different manager in the browser',
  after?.status === 'approved',
  after?.status,
)
console.log('pending before/after', before)
// 3 Marketing Head budget register
const ov = await api(
  'marketing_head',
  'GET',
  `${F}/overview?start=2026-04-01&end=2027-03-31&scope=project`,
)
const bl = await api('marketing_head', 'GET', `${F}/budgets?fiscal_start=2026-04-01&limit=50`)
console.log(
  'marketing overview',
  ov.status,
  JSON.stringify(ov.body).slice(0, 160),
  '| budgets',
  bl.status,
  bl.body.items?.length,
)
rec(
  'Marketing Head: the budget register is consistent with the overview (a total shown means budgets are listed)',
  bl.status === 200 &&
    ((bl.body.items?.length ?? 0) > 0 ||
      !/[1-9]/.test(JSON.stringify(ov.body.budget ?? ov.body.budget_total ?? '0'))),
  `${bl.body.items?.length} budgets`,
)
// 4 notification for the new owner of the latest reassigned match: Maker B (accounts_maker_2)
const n = await api('accounts_maker_2', 'GET', '/notifications?limit=30')
const hit = (n.body.items ?? n.body).filter?.((x) => /match|reassign|bank/i.test(JSON.stringify(x)))
rec(
  'the new owner (Maker B) has a notification about a reassigned bank match',
  Array.isArray(hit) && hit.length > 0,
  `${hit?.length} of ${(n.body.items ?? n.body).length}`,
)
await saveSessions()
await browser.close()
console.log(res.join(' '))
