// Agent 4 read-only probe, part 3 (GET only).
import { api } from './lib-live.mjs'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86',
  F3 = 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0'
const P = (id) => `/projects/${id}/fpna`
const out = {}
const q = 'start=2026-04-01&end=2027-03-31&scope=project&as_of=2026-12-24'
for (const [tag, id] of [
  ['cedar', CEDAR],
  ['f03', F3],
])
  for (const role of ['marketing_head', 'pm']) {
    for (const fy of ['2026-04-01', '2027-04-01', '2025-04-01', '2028-04-01']) {
      const b = await api(role, 'GET', `${P(id)}/budgets?fiscal_start=${fy}&limit=100`)
      const it = b.body?.items ?? []
      out[`${role}:${tag}:budgets:${fy}`] = {
        s: b.status,
        n: it.length,
        keys: Object.keys(it[0] ?? {}).join(','),
        snip: it.slice(0, 2).map((x) => JSON.stringify(x).slice(0, 300)),
      }
    }
    const u = await api(role, 'GET', `${P(id)}/utilization?${q}&limit=100`)
    out[`${role}:${tag}:util_rows`] = (u.body?.items ?? []).length
    const o = await api(role, 'GET', `${P(id)}/overview?${q}`)
    const { approved, consumed, committed } = o.body ?? {}
    out[`${role}:${tag}:overview`] = { s: o.status, approved, consumed, committed }
  }
const u = await api(
  'pm',
  'GET',
  `${P(F3)}/utilization?start=2026-04-01&end=2026-05-31&scope=project&limit=100`,
)
out.f03 = (u.body.items ?? []).map((x) =>
  [
    x.line_key.slice(0, 8),
    x.month,
    x.baseline,
    x.adjustment,
    x.revised,
    x.consumed,
    x.open_commitments,
    x.unpaid_in_consumed,
    x.cleared_cash,
    x.available,
    x.transferable,
  ].join(' | '),
)
console.log(JSON.stringify(out, null, 1))
