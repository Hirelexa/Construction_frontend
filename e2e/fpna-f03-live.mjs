// F03 on the backend's synthetic fixture project: April line 1 has ₹7,00,000 consumed (₹6,00,000 cleared, ₹1,00,000 committed, so ₹2,00,000
// transferable); lines 2 to 4 are untouched (₹10,00,000 transferable each). Carry-forward, retain and surrender go through the ordinary
// adjustment operations with an independent approver; nothing creates cash. Run once: it approves real movements on the fixture (run once on 2026-12-24; line 1 showed ₹6,00,000 consumed and no commitment, so the ₹2,00,000 expectation of the original example is NOT reproduced).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-f03-live.mjs
import fs from 'node:fs'
import { api } from './lib-live.mjs'
const fx = JSON.parse(
  fs.readFileSync(
    process.env.F03_FIXTURE ?? '../Implementation_References/RC4_runtime/f03-f11-synthetic.json',
    'utf8',
  ),
).f03
const F = `/projects/${fx.project_id}/fpna`
const MAKER = 'accounts_maker_2'
const CHECKER = 'finance_head'
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const use = async () =>
  (
    await api(
      MAKER,
      'GET',
      `${F}/utilization?start=2026-04-01&end=2027-03-31&scope=project&limit=100`,
    )
  ).body.items
const cell = (rows, line, m) => rows.find((r) => r.line_key === line && r.month === m)
const rc = async () =>
  (await api(MAKER, 'GET', `${F}/budgets/${fx.plan_id}/annual-reconciliation`)).body
const L = fx.lines
let u = await use()
const l1 = cell(u, L.carry_forward, fx.month)
rec(
  'line 1: consumed ₹7,00,000, committed ₹1,00,000, cleared ₹6,00,000, transferable ₹2,00,000',
  l1.consumed === '700000.00' &&
    l1.committed === '100000.00' &&
    l1.cleared === '600000.00' &&
    l1.transferable === '200000.00',
  JSON.stringify({ c: l1.consumed, m: l1.committed, cl: l1.cleared, t: l1.transferable }),
)
rec(
  'lines 2 to 4 have ₹10,00,000 transferable each',
  [L.redistribute, L.retain, L.surrender].every(
    (k) => cell(u, k, fx.month).transferable === '1000000.00',
  ),
)
const rc0 = await rc()
const plan = (await api(MAKER, 'GET', `${F}/budgets/${fx.plan_id}`)).body
const decide = async (id, role, action, reason) => {
  const g = (await api(role, 'GET', `${F}/adjustments/${id}`)).body
  return api(role, 'POST', `${F}/adjustments/${id}/actions`, {
    expected_version: g.version,
    action,
    reason,
    ...(g.approval_id && !['submit', 'cancel'].includes(action)
      ? { approval_id: g.approval_id }
      : {}),
  })
}
async function run(data, label) {
  const pv = await api(MAKER, 'POST', `${F}/adjustments/preview`, data)
  if (pv.status !== 200) return { pv }
  const cr = await api(MAKER, 'POST', `${F}/adjustments`, {
    data: pv.body.data ?? data,
    digest: pv.body.digest,
  })
  const sub = await decide(cr.body.id, MAKER, 'submit', `Submit ${label}`)
  const self = await decide(cr.body.id, MAKER, 'approve', 'self approval')
  const ap = await decide(cr.body.id, CHECKER, 'approve', `Approve ${label}`)
  return { pv, cr, sub, self, ap }
}
const leg = (line, month, delta) => ({
  plan_id: fx.plan_id,
  line_key: line,
  month,
  delta,
  expected_version: plan.version,
})
// over the transferable amount is refused at preview
const over = await api(MAKER, 'POST', `${F}/adjustments/preview`, {
  kind: 'carry_next',
  reason: 'over',
  legs: [
    leg(L.carry_forward, fx.month, '-200001.00'),
    leg(L.carry_forward, fx.next_month, '200001.00'),
  ],
  reserve_delta: '0.00',
  authority_delta: '0.00',
})
rec(
  'carrying more than the ₹2,00,000 transferable is refused',
  over.status >= 400 || over.body?.warnings?.length > 0,
  `status ${over.status}`,
)
// carry forward ₹2,00,000 April to May
const cf = await run(
  {
    kind: 'carry_next',
    reason: 'F03 carry forward',
    legs: [
      leg(L.carry_forward, fx.month, '-200000.00'),
      leg(L.carry_forward, fx.next_month, '200000.00'),
    ],
    reserve_delta: '0.00',
    authority_delta: '0.00',
  },
  'carry',
)
rec(
  'carry-forward ₹2,00,000: maker cannot approve their own; independent approver approves',
  cf.self?.status === 403 && cf.ap?.status === 200,
  `${cf.self?.status}/${cf.ap?.status}`,
)
u = await use()
rec(
  'April revised ₹8,00,000 and May ₹12,00,000',
  cell(u, L.carry_forward, fx.month).revised === '800000.00' &&
    cell(u, L.carry_forward, fx.next_month).revised === '1200000.00',
)
const rc1 = await rc()
rec(
  'annual authority unchanged by a carry',
  rc1.revised_total === rc0.revised_total && rc1.annual_unchanged === true,
  `${rc0.revised_total} -> ${rc1.revised_total}`,
)
// retain ₹3,00,000 (reserve) on line 3
const pvR = await api(MAKER, 'POST', `${F}/unused-actions/preview`, {
  plan_id: fx.plan_id,
  line_key: L.retain,
  month: fx.month,
  kind: 'retain',
  amount: '300000.00',
  reason: 'F03 retain',
})
rec(
  'retain preview: allowed, no cash effect, annual authority unchanged',
  pvR.body?.valid && pvR.body.no_cash_effect && pvR.body.data.authority_delta === '0.00',
  JSON.stringify({
    k: pvR.body?.data?.kind,
    rd: pvR.body?.data?.reserve_delta,
    ad: pvR.body?.data?.authority_delta,
  }),
)
const rt = await run(pvR.body.data, 'retain')
rec('retain is approved by an independent person', rt.ap?.status === 200, `${rt.ap?.status}`)
const rc2 = await rc()
rec(
  'after retain the server explains the amount as held in reserve, still part of the annual authority',
  rc2.differences.some((d) => /300000\.00 is held in reserve/.test(d)),
  rc2.differences.join(' | '),
)
// surrender ₹2,00,000 on line 4
const pvS = await api(MAKER, 'POST', `${F}/unused-actions/preview`, {
  plan_id: fx.plan_id,
  line_key: L.surrender,
  month: fx.month,
  kind: 'surrender',
  amount: '200000.00',
  reason: 'F03 surrender',
})
rec(
  'surrender preview: allowed, no cash effect, annual authority reduced by the amount',
  pvS.body?.valid && pvS.body.no_cash_effect && pvS.body.data.kind === 'lapse',
  JSON.stringify({ k: pvS.body?.data?.kind, ad: pvS.body?.data?.authority_delta }),
)
const sr = await run(pvS.body.data, 'surrender')
rec('surrender is approved by an independent person', sr.ap?.status === 200, `${sr.ap?.status}`)
const rc3 = await rc()
rec(
  'after surrender the server states the annual authority moved by exactly -₹2,00,000 through the lapse',
  rc3.differences.some((d) => /moved by -200000\.00/.test(d)) && rc3.annual_unchanged === false,
  rc3.differences.join(' | '),
)
const hist = (await api(MAKER, 'GET', `${F}/adjustments?plan_id=${fx.plan_id}&limit=50`)).body.items
rec(
  'every movement is in the audit list with its status',
  [cf, rt, sr].every((x) => hist.some((h) => h.id === x.cr?.body?.id && h.status !== 'draft')),
)
console.log(`${res.filter(Boolean).length}/${res.length}`)
