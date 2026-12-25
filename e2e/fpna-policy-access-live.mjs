// Permission-driven visibility of the policy and access screens, live, per dedicated account on Cedar: navigation entries, direct-route
// refusal (browser) and mutation refusal (API). Read-only for permitted roles: nothing is created or approved; mutations are sent only by
// accounts that must be refused (403). One browser session per account.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-policy-access-live.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F = `/projects/${CEDAR}/fpna`
const ROLES = [
  'policy_admin',
  'policy_viewer',
  'policy_approver',
  'viewer',
  'finance_head',
  'accounts_checker',
]
let fail = 0
const rec = (n, ok, note = '') => {
  if (!ok) fail++
  console.log(ok ? 'PASS' : 'FAIL', n, note)
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const policyBody = {
  name: 'Refusal probe',
  transaction_type: 'budget_movement',
  currency: 'INR',
  min_amount: '0.00',
  max_amount: null,
  department_id: null,
  project_id: CEDAR,
  levels: [{ name: 'L', order: 1, approver_user_id: '00000000-0000-0000-0000-000000000000' }],
  mode: 'sequential',
  required_count: 1,
  delegation_allowed: false,
  escalation: null,
  effective_from: '2030-01-01',
  expires_on: null,
  reason: 'probe',
}
for (const role of ROLES) {
  const ctx = (await api(role, 'GET', `${F}/context`)).body
  const perms = ctx?.permissions ?? []
  const has = (p) => perms.includes(p)
  const viewPol = has('fpna_policy:view')
  const managePol = has('fpna_policy:manage')
  const viewAcc = has('fpna_setup:view')
  const s = await openSession(browser, role, { app: APP, project: CEDAR })
  const p = s.page
  console.log(
    `-- ${role}: policy view=${viewPol} manage=${managePol} access view=${viewAcc} manage=${has('fpna_setup:manage')}`,
  )
  for (const [path, label, allowed, text] of [
    ['approval-policies', 'Approval policies', viewPol, 'Approval policies'],
    ['department-access', 'Department financial access', viewAcc, 'Employee register'],
  ]) {
    await p.goto(`${APP}/crm/finance/fpna/${path}`, { waitUntil: 'networkidle' })
    await p.waitForTimeout(1500)
    const nav = await p.locator(`nav a[href$="/fpna/${path}"], a[href$="/fpna/${path}"]`).count()
    rec(
      `${role}: navigation entry for ${label} ${allowed ? 'shown' : 'hidden'}`,
      allowed ? nav > 0 : nav === 0,
      `links=${nav}`,
    )
    const refused = await p.getByText('You do not have access to this screen').count()
    const shown = refused === 0 && (await p.getByText(text, { exact: false }).count()) > 0
    rec(
      `${role}: direct route ${path} ${allowed ? 'opens' : 'is refused'}`,
      allowed ? shown : !shown,
      allowed
        ? ''
        : (
            await p
              .locator('main')
              .innerText()
              .catch(() => '')
          )
            .replace(/\s+/g, ' ')
            .slice(0, 120),
    )
    if (allowed && path === 'approval-policies') {
      const create = await p.getByRole('button', { name: 'New policy' }).count()
      const act = await p.getByRole('button', { name: /^(Activate|Retire)$/ }).count()
      rec(
        `${role}: New policy/Activate ${managePol ? 'offered' : 'not offered'}`,
        managePol ? create > 0 : create === 0 && act === 0,
        `new=${create} act=${act}`,
      )
    }
  }
  const pol = await api(role, 'GET', `${F}/approval-policies?limit=5`)
  rec(
    `${role}: policy list API ${viewPol ? '200' : '403'}`,
    viewPol ? pol.status === 200 : pol.status === 403,
    String(pol.status),
  )
  const acc = await api(role, 'GET', `${F}/access-people?limit=3`)
  const people = acc.body?.items ?? []
  const WL = [
    'access_status',
    'assigned_projects',
    'department',
    'designation',
    'display_name',
    'effective_mode',
    'employee_code',
    'employee_id',
    'financial_roles',
    'user_id',
  ]
  if (acc.status === 200)
    rec(
      `${role}: register returns only whitelisted fields`,
      people.every((x) => Object.keys(x).every((k) => WL.includes(k))),
      Object.keys(people[0] ?? {}).join(','),
    )
  else console.log('INFO', role, 'access-people', acc.status)
  if (!managePol) {
    const w = await api(role, 'POST', `${F}/approval-policies`, policyBody)
    rec(`${role}: policy create refused`, w.status === 403, String(w.status))
    const v = await api(role, 'POST', `${F}/approval-policies/validate`, policyBody)
    rec(`${role}: policy validate refused`, v.status === 403, String(v.status))
  }
  if (!has('fpna_setup:manage')) {
    const w = await api(role, 'POST', `${F}/access-requests`, {
      user_id: '00000000-0000-0000-0000-000000000000',
      department_id: '00000000-0000-0000-0000-000000000000',
      reason: 'probe refusal',
    })
    rec(`${role}: access request create refused`, w.status === 403, String(w.status))
  }
}
await saveSessions()
await browser.close()
console.log(fail ? `FAILED ${fail}` : 'ALL PASS')
process.exit(fail ? 1 : 0)
