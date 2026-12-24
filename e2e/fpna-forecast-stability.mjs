// Automatic forecast stability on the live backend (Workbook Acceptance project, synthetic data): no new automatic snapshot while no
// source changes (five worker cycles of about 20 s), exactly the affected forecast families after one synthetic source change, no further
// snapshots on the following idle cycles, and the older snapshots unchanged. Nothing is deleted or edited; the worker is only observed.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-forecast-stability.mjs
import crypto from 'node:crypto'
import { api } from './lib-live.mjs'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const F = `/projects/${WB}/fpna`
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const basis = (v) =>
  `${v.as_of}|${v.assumptions.run.months}m|${v.scenario_id ?? 'none'}|fin=${v.assumptions.run.include_financing}|${v.assumptions.run.scope}`
const newest = async (n = 100) =>
  (await api('accounts_checker', 'GET', `${F}/forecast-versions?kind=planning&limit=${n}`)).body
    .items
const tally = (items) => items.reduce((a, v) => ((a[basis(v)] = (a[basis(v)] ?? 0) + 1), a), {})
const periods = async (id) =>
  crypto
    .createHash('md5')
    .update(
      JSON.stringify((await api('accounts_checker', 'GET', `${F}/forecasts/${id}`)).body.periods),
    )
    .digest('hex')
const t0 = new Date()
const base = await newest()
const known = new Set(base.map((v) => v.forecast_id))
console.log('start', t0.toISOString(), 'newest page by basis', JSON.stringify(tally(base)))
// the older snapshots whose figures must never change (every pinned one on the first page, up to ten)
const pinned = base.filter((v) => v.pinned).slice(0, 10)
const before = Object.fromEntries(
  await Promise.all(pinned.map(async (v) => [v.forecast_id, await periods(v.forecast_id)])),
)
async function idle(label, ms = 130000) {
  const end = Date.now() + ms
  const seen = []
  while (Date.now() < end) {
    await sleep(20000)
    for (const v of await newest())
      if (!known.has(v.forecast_id)) {
        known.add(v.forecast_id)
        seen.push(v)
      }
  }
  rec(
    label,
    seen.length === 0,
    `${seen.length} new in ${Math.round(ms / 1000)} s (~${Math.round(ms / 20000)} cycles)`,
  )
  return seen
}
await idle('five unchanged worker cycles create no automatic snapshot')
const head = (await api('pm', 'GET', `/projects/${WB}/expense-heads`)).body
const heads = head.items ?? head
const posted = await api('pm', 'POST', `/projects/${WB}/expenses`, {
  head_id: heads.find((h) => h.is_active).id,
  amount: '125000.00',
  expense_date: '2026-12-22',
  payee: 'Synthetic site supplier',
  reference: `STAB-${Date.now()}`,
  note: 'Synthetic: one eligible source change for the stability check',
})
rec(
  'one synthetic source change recorded',
  [200, 201].includes(posted.status),
  String(posted.status),
)
const sent = Date.now()
let fresh = []
while (Date.now() - sent < 420000) {
  await sleep(10000)
  fresh = (await newest()).filter((v) => !known.has(v.forecast_id))
  if (fresh.length && Date.now() - sent > 90000) break
}
fresh.forEach((v) => known.add(v.forecast_id))
const t = tally(fresh)
console.log(
  'new snapshots by basis',
  JSON.stringify(t),
  'first after',
  Math.round((Date.now() - sent) / 1000),
  's',
)
rec('the change produced automatic snapshots', fresh.length > 0, `${fresh.length}`)
rec(
  'each affected basis received exactly one new snapshot (no repeats)',
  Object.values(t).every((c) => c === 1),
  JSON.stringify(t),
)
rec(
  'every new snapshot is automatic, pinned to its cutoff and follows a parent',
  fresh.every((v) => v.trigger === 'automatic' && v.pinned && v.parent_id),
)
await idle('five further unchanged cycles create nothing more')
const after = await Promise.all(
  pinned.map(async (v) => [v.forecast_id, await periods(v.forecast_id)]),
)
rec(
  'older pinned snapshots are unchanged',
  after.every(([id, h]) => before[id] === h),
  `${pinned.length} checked`,
)
console.log(`${res.filter(Boolean).length}/${res.length}`, 'ended', new Date().toISOString())
