// Carry-forward validity and extension on the F03 fixture under a SYNTHETIC budget policy with expiry_months. Creates the policy with
// policy_admin, activates it with a different person (policy_approver), carries a small amount, and RETIRES the policy when done (an
// active policy restricts other movements on the project). Approves one real movement per run: do not rerun blindly.
// Usage: LIVE_CREDENTIALS_FILE=<file> node e2e/fpna-budget-carry-live.mjs <expiry_months> [extend]
import fs from 'node:fs'
import { api } from './lib-live.mjs'
const fx = JSON.parse(
  fs.readFileSync(
    process.env.F03_FIXTURE ?? '../Implementation_References/RC4_runtime/f03-f11-synthetic.json',
    'utf8',
  ),
).f03
const F = `/projects/${fx.project_id}/fpna`
const months = Number(process.argv[2] ?? 8)
const AMOUNT = process.env.CARRY_AMOUNT ?? '10000.00'
const MAKER = 'accounts_maker_2'
const CHECKER = 'finance_head'
const out = (n, v) => console.log(n, JSON.stringify(v))
const pol = await api('policy_admin', 'POST', `${F}/budget-policies`, {
  name: `Synthetic carry expiry ${months}m`,
  actions_allowed: ['carry_forward', 'retain', 'reserve', 'surrender', 'lapse'],
  effective_from: '2026-04-01',
  expiry_months: months,
  reason: 'Synthetic acceptance policy for carry expiry',
  project_id: fx.project_id,
})
out('create policy', { s: pol.status, id: pol.body?.id, st: pol.body?.status, e: pol.body?.detail })
let id = pol.body?.id
let ok = false
try {
  const act = await api('policy_approver', 'POST', `${F}/budget-policies/${id}/actions`, {
    action: 'activate',
    expected_version: pol.body.version,
    reason: 'Activate synthetic policy',
  })
  out('activate', { s: act.status, st: act.body?.status, d: act.body?.detail })
  const leg = (m, d) => ({
    plan_id: fx.plan_id,
    line_key: fx.lines.carry_forward,
    month: m,
    delta: d,
    expected_version: fx.plan_version,
  })
  const data = {
    kind: 'carry_next',
    reason: `Synthetic carry under ${months}-month expiry`,
    legs: [leg(fx.month, `-${AMOUNT}`), leg(fx.next_month, AMOUNT)],
    reserve_delta: '0.00',
    authority_delta: '0.00',
  }
  const pv = await api(MAKER, 'POST', `${F}/adjustments/preview`, data)
  out('preview', { s: pv.status, w: pv.body?.warnings, d: pv.body?.detail })
  const cr = await api(MAKER, 'POST', `${F}/adjustments`, {
    data: pv.body.data ?? data,
    digest: pv.body.digest,
  })
  const step = async (role, action, reason) => {
    const g = (await api(role, 'GET', `${F}/adjustments/${cr.body.id}`)).body
    const r = await api(role, 'POST', `${F}/adjustments/${cr.body.id}/actions`, {
      expected_version: g.version,
      action,
      reason,
      ...(g.approval_id && !['submit', 'cancel'].includes(action)
        ? { approval_id: g.approval_id }
        : {}),
    })
    return r.status
  }
  out('submit/self/approve', [
    await step(MAKER, 'submit', 'Submit carry'),
    await step(MAKER, 'approve', 'self'),
    await step(CHECKER, 'approve', 'Approve synthetic carry'),
  ])
  const c = await api(MAKER, 'GET', `${F}/carry-balances?limit=100`)
  out('balances', c.body)
  ok = true
} finally {
  const cur = (await api('finance_head', 'GET', `${F}/budget-policies?limit=50`)).body.items.find(
    (p) => p.id === id,
  )
  if (cur && cur.status === 'active' && !process.env.KEEP_POLICY) {
    const r = await api('policy_approver', 'POST', `${F}/budget-policies/${id}/actions`, {
      action: 'retire',
      expected_version: cur.version,
      reason: 'Retire synthetic policy',
    })
    out('retire', { s: r.status, st: r.body?.status, d: r.body?.detail })
  } else out('policy left', { id, st: cur?.status })
}
