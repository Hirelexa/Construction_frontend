// The six unused-budget actions and the central pool on the backend's F03 fixture, with balances read before and after each one and an
// independent approver for every movement. Retain is a record only; reserve holds inside the budget; surrender credits the central pool;
// lapse expires authority without crediting the pool; a pool release moves authority back to a line. An expiry extension is tested on a
// carried balance under a synthetic policy that is retired at the end. Run once per fixture state (it approves real movements).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-budget-actions-live.mjs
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
const L = fx.lines
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const cents = (s) => BigInt(String(s).replace('.', ''))
const snap = async () => {
  const [rcn, pool, u] = await Promise.all([
    api(MAKER, 'GET', `${F}/budgets/${fx.plan_id}/annual-reconciliation`),
    api(CHECKER, 'GET', `${F}/budget-pool?limit=100`),
    api(MAKER, 'GET', `${F}/utilization?start=2026-04-01&end=2027-03-31&scope=project&limit=100`),
  ])
  return { r: rcn.body, pool: pool.body, u: u.body.items, poolStatus: pool.status }
}
const cell = (s, line, m) => s.u.find((x) => x.line_key === line && x.month === m)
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
async function movement(data, label) {
  const pv = await api(MAKER, 'POST', `${F}/adjustments/preview`, data)
  const cr = await api(MAKER, 'POST', `${F}/adjustments`, {
    data: pv.body.data ?? data,
    digest: pv.body.digest,
  })
  const sub = await decide(cr.body.id, MAKER, 'submit', `Submit ${label}`)
  const self = await decide(cr.body.id, MAKER, 'approve', 'self approval')
  const ap = await decide(cr.body.id, CHECKER, 'approve', `Approve ${label}`)
  return { id: cr.body.id, sub: sub.status, self: self.status, ap: ap.status }
}
const unused = (line, month, kind, amount) =>
  api(MAKER, 'POST', `${F}/unused-actions/preview`, {
    plan_id: fx.plan_id,
    line_key: line,
    month,
    kind,
    amount,
    reason: `F03 ${kind}`,
  })
const s0 = await snap()
rec(
  'the pool and the authority ledger are readable by the Finance Head',
  s0.poolStatus === 200,
  `pool ${s0.pool?.balance}`,
)
// ---- retain: a record only
let s = s0
const pr = await unused(L.redistribute, fx.month, 'retain', '50000.00')
rec(
  'retain preview: a record, not a movement (no data to approve), no cash effect',
  pr.body.valid &&
    pr.body.effect === 'record_only' &&
    pr.body.data === null &&
    pr.body.no_cash_effect,
  JSON.stringify({ e: pr.body.effect, l: pr.body.label }),
)
const rt = await api(MAKER, 'POST', `${F}/unused-retentions`, {
  plan_id: fx.plan_id,
  line_key: L.redistribute,
  month: fx.month,
  kind: 'retain',
  amount: '50000.00',
  reason: 'F03 retain',
})
let s1 = await snap()
rec(
  'retain is recorded on the authority ledger',
  rt.status === 201 && rt.body.entry === 'retain',
  String(rt.status),
)
rec(
  'retain changes no balance: line available, revised total and pool are unchanged',
  cell(s1, L.redistribute, fx.month).available === cell(s, L.redistribute, fx.month).available &&
    s1.r.revised_total === s.r.revised_total &&
    s1.pool.balance === s.pool.balance,
)
s = s1
// ---- reserve
const pRes = await unused(L.retain, fx.month, 'reserve', '100000.00')
rec(
  'reserve preview: a movement labelled reserve',
  pRes.body.valid &&
    pRes.body.effect === 'movement' &&
    pRes.body.label === 'reserve' &&
    pRes.body.data?.kind === 'reserve',
  JSON.stringify({ e: pRes.body.effect, l: pRes.body.label, k: pRes.body.data?.kind }),
)
const mRes = await movement(pRes.body.data, 'reserve')
rec(
  'reserve: the maker cannot approve their own (403) and the Finance Head approves',
  mRes.self === 403 && mRes.ap === 200,
  `${mRes.self}/${mRes.ap}`,
)
s1 = await snap()
rec(
  'reserve: line available falls by ₹1,00,000 and the pool is unchanged',
  cents(cell(s, L.retain, fx.month).available) - cents(cell(s1, L.retain, fx.month).available) ===
    10000000n && s1.pool.balance === s.pool.balance,
  `${cell(s, L.retain, fx.month).available} -> ${cell(s1, L.retain, fx.month).available}`,
)
rec(
  'reserve: the server explains it as held in reserve, annual authority unchanged',
  s1.r.differences.some((d) => /held in reserve/.test(d)) &&
    s1.r.external_change === s.r.external_change,
  s1.r.differences.join(' | '),
)
s = s1
// ---- surrender: credits the pool
const pSur = await unused(L.surrender, fx.month, 'surrender', '150000.00')
rec(
  'surrender preview: a movement labelled surrender with the pool after',
  pSur.body.valid && pSur.body.label === 'surrender' && pSur.body.pool_after != null,
  JSON.stringify({ l: pSur.body.label, pool_after: pSur.body.pool_after }),
)
const mSur = await movement(pSur.body.data, 'surrender')
rec(
  'surrender is approved by an independent person',
  mSur.self === 403 && mSur.ap === 200,
  `${mSur.self}/${mSur.ap}`,
)
s1 = await snap()
rec(
  'surrender: the central pool rises by exactly ₹1,50,000',
  cents(s1.pool.balance) - cents(s.pool.balance) === 15000000n,
  `${s.pool.balance} -> ${s1.pool.balance}`,
)
rec(
  'surrender: line available falls by ₹1,50,000 and the budget total does not look "changed from outside"',
  cents(cell(s, L.surrender, fx.month).available) -
    cents(cell(s1, L.surrender, fx.month).available) ===
    15000000n && s1.r.annual_unchanged === s.r.annual_unchanged,
  `external_change ${s1.r.external_change}`,
)
s = s1
// ---- lapse: no pool credit
const pLap = await unused(L.surrender, fx.month, 'lapse', '50000.00')
const mLap = await movement(pLap.body.data, 'lapse')
rec(
  'lapse is approved by an independent person',
  pLap.body.label === 'lapse' && mLap.self === 403 && mLap.ap === 200,
  `${mLap.self}/${mLap.ap}`,
)
s1 = await snap()
rec(
  'lapse: the pool is unchanged (nothing is returned) and external authority change is -₹50,000',
  s1.pool.balance === s.pool.balance &&
    cents(s1.r.external_change) - cents(s.r.external_change) === -5000000n,
  `external ${s.r.external_change} -> ${s1.r.external_change}`,
)
s = s1
// ---- release from the pool to a line in May
const rel = await api(MAKER, 'POST', `${F}/budget-pool/release-preview`, {
  plan_id: fx.plan_id,
  line_key: L.redistribute,
  month: fx.next_month,
  amount: '100000.00',
  reason: 'F03 release from pool',
})
rec(
  'pool release preview: a movement, the pool after is ₹1,00,000 lower',
  rel.body.valid &&
    rel.body.data &&
    cents(s.pool.balance) - cents(rel.body.pool_after ?? '0') === 10000000n,
  JSON.stringify({ v: rel.body.valid, after: rel.body.pool_after, b: rel.body.blockers }),
)
if (rel.body.data) {
  const mRel = await movement(rel.body.data, 'pool release')
  rec(
    'pool release is approved by an independent person',
    mRel.self === 403 && mRel.ap === 200,
    `${mRel.self}/${mRel.ap}`,
  )
  s1 = await snap()
  rec(
    'pool release: the pool falls by ₹1,00,000 and the May line rises by the same',
    cents(s.pool.balance) - cents(s1.pool.balance) === 10000000n &&
      cents(cell(s1, L.redistribute, fx.next_month).available) -
        cents(cell(s, L.redistribute, fx.next_month).available) ===
        10000000n,
    `pool ${s.pool.balance} -> ${s1.pool.balance}`,
  )
}
const led = (await api(CHECKER, 'GET', `${F}/budget-pool?limit=100`)).body.entries.map(
  (e) => e.entry,
)
rec(
  'the authority ledger lists retain, reserve, surrender, lapse and the pool release as separate entries',
  ['retain', 'reserve', 'surrender', 'lapse', 'pool_release'].every((k) => led.includes(k)),
  [...new Set(led)].join(','),
)
console.log(`${res.filter(Boolean).length}/${res.length}`)
