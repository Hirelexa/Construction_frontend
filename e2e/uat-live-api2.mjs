// Agent 4 read-only live UAT probe, part 2 (GET only, required query parameters supplied).
import { api } from './lib-live.mjs'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86',
  F3 = 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0',
  F11 = '7f7e81df-7ab4-474e-84c3-52485cc12f66'
const P = (id) => `/projects/${id}/fpna`
const out = {}
const g = async (role, p) => {
  const r = await api(role, 'GET', p)
  return r
}
const det = (r) => r.body?.error?.details?.map((d) => d.field + ':' + d.message).join(',')
for (const ep of ['budgets', 'forecasts', 'bank-rows', 'matches']) {
  const r = await g('pm', `${P(CEDAR)}/${ep}`)
  out['need:' + ep] = det(r)
}
const q = 'start=2026-04-01&end=2027-03-31&scope=project&as_of=2026-12-24'
const run = async (role, id, ep, extra = '') => {
  const r = await g(role, `${P(id)}/${ep}?${q}${extra}&limit=100`)
  return r
}
for (const role of ['marketing_head', 'pm', 'viewer', 'sales']) {
  for (const [tag, id] of [
    ['cedar', CEDAR],
    ['f03', F3],
  ]) {
    const b = await run(role, id, 'budgets')
    const items = b.body?.items ?? []
    const o = await run(role, id, 'overview')
    const u = await run(role, id, 'utilization')
    const c = await run(role, id, 'cash')
    out[`${role}:${tag}`] = {
      budgets: [
        b.status,
        items.length,
        [
          ...new Set(
            items.map((i) => JSON.stringify(i.department ?? i.department_name ?? i.department_id)),
          ),
        ].slice(0, 6),
        Object.keys(items[0] ?? {}).slice(0, 18),
      ],
      overview: [o.status, JSON.stringify(o.body).slice(0, 500)],
      util: [u.status, JSON.stringify(u.body).slice(0, 300)],
      cash: [c.status, c.body?.items?.length],
    }
  }
}
// F03 utilization details (pm, read only)
const u = await run('pm', F3, 'utilization')
out.f03_util_rows = (u.body?.items ?? []).slice(0, 8).map((x) => ({
  k: Object.keys(x).join(','),
  line: x.budget_line_id?.slice(0, 8) ?? x.line_id?.slice(0, 8),
  consumed: x.consumed,
  committed: x.committed,
  cleared: x.cleared,
  transferable: x.transferable,
  available: x.available,
  month: x.month ?? x.period,
}))
out.f03_util_raw = JSON.stringify(u.body).slice(0, 1200)
// F11 facility
const fa = (await g('pm', `${P(F11)}/facilities?limit=20`)).body.items
out.f11 = fa.map((f) => ({
  ref: f.terms.reference,
  sanctioned: f.terms.sanctioned,
  drawn: f.drawn,
  undrawn: f.undrawn,
  out: f.principal_outstanding,
  status: f.status,
}))
const fc = await g('pm', `${P(F11)}/forecast-versions?limit=5`)
out.f11_forecasts = [fc.status, fc.body?.items?.length]
// exports
const ex = await g('finance_head', `${P(CEDAR)}/exports?limit=50`)
out.exports_fh = (ex.body.items ?? []).map((e) => ({
  id: e.id.slice(0, 8),
  report: e.report,
  status: e.status,
  dl: e.can_download,
  file: !!e.file_id,
}))
console.log(JSON.stringify(out, null, 1))
