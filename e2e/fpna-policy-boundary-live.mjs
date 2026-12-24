// Approval policy bands and the ₹10 lakh boundary on the live backend, with the dedicated policy accounts and the server's own approver
// lookup. Two synthetic bands (start 2030-01-01, retired at the end): A up to and including ₹10,00,000.00, B above it. The server reads a band as above its minimum and up to and including its maximum, so B starts at the same ₹10,00,000.00 (a band starting at ₹10,00,000.01 leaves ₹10,00,000.01 uncovered, which is reported below). For ₹9,99,999.99,
// ₹10,00,000.00 and ₹10,00,000.01 the simulation must name the right policy and approvers. Nothing financial is executed.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-policy-boundary-live.mjs
import { api } from './lib-live.mjs'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const P = `/projects/${CEDAR}/fpna`
const TYPE = process.env.POLICY_TYPE ?? 'budget_movement'
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const lk = await api(
  'policy_admin',
  'GET',
  `${P}/approval-policy-approvers?transaction_type=${TYPE}&limit=50`,
)
rec(
  'the policy administrator can list eligible approvers (names only)',
  lk.status === 200 && lk.body.items.length >= 2,
  `${lk.status}, ${lk.body?.items?.length} options`,
)
console.log(lk.body?.items?.map((o) => `${o.kind}:${o.label}`).join(' | '))
const ppl = (lk.body?.items ?? []).filter((o) => o.kind === 'user')
const keys = Object.keys(lk.body?.items?.[0] ?? {}).join(',')
rec(
  'options carry only id, kind and label',
  keys === 'id,kind,label' ||
    keys === 'id,label,kind' ||
    keys.split(',').sort().join() === 'id,kind,label',
  keys,
)
const mk = (name, min, max, a, b) => ({
  name,
  transaction_type: TYPE,
  currency: 'INR',
  min_amount: min,
  max_amount: max,
  mode: 'sequential',
  required_count: 2,
  levels: [
    { order: 1, name: 'Checker', approver_user_id: a },
    { order: 2, name: 'Head', approver_user_id: b },
  ],
  delegation_allowed: false,
  effective_from: '2030-01-01',
  reason: 'Synthetic boundary acceptance',
})
const created = []
const tag = Date.now() % 100000
const A = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies`,
  mk(`Boundary A ${tag}`, '0.00', '1000000.00', ppl[0].id, ppl[1].id),
)
rec('band A (0 to ₹10,00,000.00) is created as a draft', A.status === 201, String(A.status))
const B = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies`,
  mk(
    `Boundary B ${tag}`,
    '1000000.00',
    '5000000.00',
    ppl[Math.min(2, ppl.length - 1)].id,
    ppl[Math.min(3, ppl.length - 1)].id,
  ),
)
rec(
  'band B (above ₹10,00,000.00 up to ₹50,00,000.00) is created as a draft',
  B.status === 201,
  String(B.status),
)
for (const x of [A, B]) if (x.status === 201) created.push(x.body)
for (const x of created) {
  const act = await api('policy_approver', 'POST', `${P}/approval-policies/${x.id}/actions`, {
    action: 'activate',
    expected_version: x.version,
    reason: 'Independent activation',
  })
  rec(
    `${x.name}: an independent approver activates it`,
    act.status === 200 && act.body.status === 'active',
    String(act.status),
  )
}
const ovl = await api(
  'policy_admin',
  'POST',
  `${P}/approval-policies/validate`,
  mk(`Boundary C ${tag}`, '999999.99', '5000000.00', ppl[0].id, ppl[1].id),
)
rec(
  'a band starting below ₹10,00,000.00 overlaps the active band A (the maximum is inclusive)',
  ovl.status === 200 && !ovl.body.valid && ovl.body.conflicts.length > 0,
  JSON.stringify(ovl.body.conflicts).slice(0, 100),
)
const sim = (amount) =>
  api('policy_viewer', 'POST', `${P}/approval-policies/simulate`, {
    transaction_type: TYPE,
    amount,
    project_id: CEDAR,
    as_of: '2030-06-01',
  })
const expect = { 999999.99: A.body?.id, '1000000.00': A.body?.id, 1000000.01: B.body?.id }
for (const [amt, id] of Object.entries(expect)) {
  const s = await sim(amt)
  rec(
    `₹${amt}: covered by ${id === A.body?.id ? 'band A' : 'band B'} and its approvers are listed`,
    s.status === 200 &&
      s.body.coverage === 'covered' &&
      s.body.policy_id === id &&
      s.body.levels?.length === 2,
    `${s.body?.coverage} policy ${s.body?.policy_id?.slice(0, 6)} ${s.body?.levels
      ?.map((l) =>
        l.approvers
          .filter((a) => a.eligible)
          .map((a) => a.name)
          .join('+'),
      )
      .join(' > ')}`,
  )
}
const top = await sim('5000000.01')
rec(
  'above the last band there is a gap and the preview says so',
  top.body.coverage === 'gap' && top.body.blockers.length > 0,
  top.body.blockers?.[0],
)
const vs = await api('policy_viewer', 'GET', `${P}/approval-policies/${A.body?.id}/versions`)
rec('version history readable', vs.status === 200 && vs.body.items.length >= 1)
for (const x of created) {
  const g = (await api('policy_approver', 'GET', `${P}/approval-policies/${x.id}`)).body
  await api('policy_approver', 'POST', `${P}/approval-policies/${x.id}/actions`, {
    action: 'retire',
    expected_version: g.version,
    reason: 'cleanup of synthetic policy',
  })
}
const left = (
  await api('policy_admin', 'GET', `${P}/approval-policies?status=active&limit=100`)
).body.items.filter((p) => p.effective_from === '2030-01-01')
rec('no synthetic policy is left active', left.length === 0, `${left.length}`)
console.log(`${res.filter(Boolean).length}/${res.length}`)
