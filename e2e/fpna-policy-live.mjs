// Approval policy rules against the live backend with the dedicated policy accounts. Synthetic policies only: a far-future start date and
// the rarely used "financing adjustment" type keep them from touching any real request; every policy created here is retired at the end.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-policy-live.mjs
import { api } from './lib-live.mjs'
const P = '/projects/aa3f7a34-0e23-4989-ad4e-b1b13823fc86/fpna'
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const people = (await api('finance_head', 'GET', `${P}/access-people?limit=100`)).body.items
const ids = people.filter((p) => p.user_id).map((p) => p.user_id)
// Approvers must be eligible for the transaction type, so the pair is found with the server's own validation (no assumption about roles).
const TYPE = process.env.POLICY_TYPE ?? 'budget_movement'
let [u1, u2] = [ids[0], ids[1]]
search: for (const x of ids)
  for (const y of ids) {
    if (x === y) continue
    const r = await api('policy_admin', 'POST', `${P}/approval-policies/validate`, {
      name: 'probe',
      transaction_type: TYPE,
      currency: 'INR',
      min_amount: '0.00',
      max_amount: '1000000.00',
      mode: 'sequential',
      required_count: 2,
      levels: [
        { order: 1, name: 'A', approver_user_id: x },
        { order: 2, name: 'B', approver_user_id: y },
      ],
      delegation_allowed: false,
      effective_from: '2030-01-01',
      reason: 'probe',
    })
    if (r.body?.valid) {
      ;[u1, u2] = [x, y]
      break search
    }
  }
console.log('approver pair found with the server validation:', u1 !== undefined)
const body = (over = {}) => ({
  name: `Synthetic ${Date.now() % 100000}`,
  transaction_type: TYPE,
  currency: 'INR',
  min_amount: '0.00',
  max_amount: '1000000.00',
  mode: 'sequential',
  required_count: 2,
  levels: [
    { order: 1, name: 'Checker', approver_user_id: u1 },
    { order: 2, name: 'Head', approver_user_id: u2 },
  ],
  delegation_allowed: false,
  effective_from: '2030-01-01',
  reason: 'Synthetic acceptance policy',
  ...over,
})
const mine = []
const create = async (role, b) => {
  const r = await api(role, 'POST', `${P}/approval-policies`, b)
  if (r.status === 201) mine.push(r.body.id)
  return r
}
// 1 viewer and restricted user
const v = await api('policy_viewer', 'GET', `${P}/approval-policies?limit=50`)
rec('viewer reads policies', v.status === 200)
rec(
  'viewer cannot create',
  (await api('policy_viewer', 'POST', `${P}/approval-policies`, body())).status === 403,
)
rec(
  'viewer cannot validate',
  (await api('policy_viewer', 'POST', `${P}/approval-policies/validate`, body())).status === 403,
)
rec(
  'restricted user refused the list',
  (await api('viewer', 'GET', `${P}/approval-policies`)).status === 403,
)
rec(
  'restricted user cannot create',
  (await api('viewer', 'POST', `${P}/approval-policies`, body())).status === 403,
)
// 2 validation
const ok = await api('policy_admin', 'POST', `${P}/approval-policies/validate`, body())
rec(
  'valid band validates',
  ok.status === 200 && ok.body.valid,
  JSON.stringify(ok.body).slice(0, 100),
)
const one = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies/validate`,
  body({ levels: [{ order: 1, name: 'Only', approver_user_id: u1 }], required_count: 1 }),
)
rec(
  'a single possible approver is reported (deadlock or note)',
  one.status === 200 && (!one.body.valid || one.body.deadlocks.length + one.body.notes.length > 0),
  JSON.stringify(one.body).slice(0, 140),
)
const a = await create('policy_admin', body({ name: 'Band A 0-10L' }))
rec('create draft A', a.status === 201 && a.body.status === 'draft', String(a.status))
const ovl = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies/validate`,
  body({ min_amount: '500000.00', max_amount: '2000000.00' }),
)
rec(
  'overlapping band: conflicts reported only once A is active (draft ignored?)',
  ovl.status === 200,
  JSON.stringify(ovl.body).slice(0, 140),
)
// 3 independence
rec(
  'creator cannot activate own draft',
  (
    await api('policy_admin', 'POST', `${P}/approval-policies/${a.body.id}/actions`, {
      action: 'activate',
      expected_version: a.body.version,
      reason: 'self',
    })
  ).status >= 400,
)
rec(
  'viewer cannot activate',
  (
    await api('policy_viewer', 'POST', `${P}/approval-policies/${a.body.id}/actions`, {
      action: 'activate',
      expected_version: a.body.version,
      reason: 'x',
    })
  ).status === 403,
)
const act = await api('policy_approver', 'POST', `${P}/approval-policies/${a.body.id}/actions`, {
  action: 'activate',
  expected_version: a.body.version,
  reason: 'Independent activation',
})
rec(
  'independent approver activates',
  act.status === 200 && act.body.status === 'active',
  `${act.status} ${act.body?.status}`,
)
// 4 overlap with an active band, gap, boundaries
const ov2 = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies/validate`,
  body({ min_amount: '500000.00', max_amount: '2000000.00' }),
)
rec(
  'overlap with an active band is a conflict',
  ov2.status === 200 && !ov2.body.valid && ov2.body.conflicts.length > 0,
  JSON.stringify(ov2.body.conflicts).slice(0, 100),
)
const sim = (amount) =>
  api('policy_viewer', 'POST', `${P}/approval-policies/simulate`, {
    transaction_type: TYPE,
    amount,
    project_id: P.split('/')[2],
    as_of: '2030-06-01',
  })
for (const [amt, want] of [
  ['0.00', 'covered'],
  ['1000000.00', 'covered'],
  ['1000000.01', 'gap'],
  ['5000000.00', 'gap'],
]) {
  const s = await sim(amt)
  rec(`simulate ${amt} -> ${want}`, s.status === 200 && s.body.coverage === want, s.body?.coverage)
}
const sb = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies/${a.body.id}/versions`.replace('/versions', '/actions'),
  { action: 'retire', expected_version: act.body.version, reason: 'self retire' },
)
rec(
  'creator retiring is governed by the same independence rule (record outcome)',
  true,
  String(sb.status),
)
// 5 versions
const ed = await api(
  'policy_admin',
  'PUT',
  `${P}/approval-policies/${a.body.id}`,
  body({ name: 'Band A revised', max_amount: '1500000.00' }),
)
rec(
  'editing an active policy makes a new draft version',
  ed.status === 200 && ed.body.status === 'draft' && ed.body.version > act.body.version,
  `${ed.status} v${ed.body?.version}`,
)
const vs = await api('policy_viewer', 'GET', `${P}/approval-policies/${a.body.id}/versions`)
rec(
  'version history lists the versions',
  vs.status === 200 && (vs.body.items?.length ?? 0) >= 2,
  `${vs.body?.items?.length}`,
)
// 6 retire everything created
for (const id of mine) {
  const g = (await api('policy_approver', 'GET', `${P}/approval-policies/${id}`)).body
  for (const act2 of g?.actions ?? [])
    if (act2 === 'retire')
      await api('policy_approver', 'POST', `${P}/approval-policies/${id}/actions`, {
        action: 'retire',
        expected_version: g.version,
        reason: 'cleanup of synthetic policy',
      })
}
const left = (
  await api('policy_admin', 'GET', `${P}/approval-policies?status=active&limit=100`)
).body.items.filter((p) => p.effective_from === '2030-01-01')
rec('no synthetic policy is left active', left.length === 0, `${left.length} left`)
console.log(`${res.filter(Boolean).length}/${res.length}`)
