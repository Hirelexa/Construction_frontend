// Agent 4 read-only live UAT probe (GET only). Prints one JSON summary; no credentials printed.
import { api } from './lib-live.mjs'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F3 = 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0'
const F11 = '7f7e81df-7ab4-474e-84c3-52485cc12f66'
const F10 = '4859c3ed-1235-4465-9ece-65fa96700170'
const out = {}
const g = async (role, p) => {
  const r = await api(role, 'GET', p)
  return {
    s: r.status,
    n: r.body?.items?.length ?? (Array.isArray(r.body) ? r.body.length : null),
    b: r.body,
  }
}
const sh = (x) => ({ s: x.s, n: x.n })
const P = (id) => `/projects/${id}/fpna`
// F17/F18
for (const [tag, id] of [
  ['cedar', CEDAR],
  ['f03', F3],
  ['f10', F10],
  ['f11', F11],
])
  for (const role of ['admin', 'pm']) {
    for (const ep of [
      'insights?limit=100',
      'budget-recommendations?limit=100',
      'automation/runs?limit=100',
    ]) {
      const r = await g(role, `${P(id)}/${ep}`)
      const items = r.b?.items ?? []
      out[`${tag}:${role}:${ep.split('?')[0]}`] = {
        ...sh(r),
        kinds: [...new Set(items.map((i) => i.kind ?? i.rule ?? i.trigger ?? i.status))].slice(
          0,
          12,
        ),
        gen: [...new Set(items.map((i) => i.generated_by))].filter(Boolean),
        statuses: [...new Set(items.map((i) => i.status))].filter(Boolean),
      }
    }
  }
// restricted roles
const eps = [
  'overview',
  'budgets?limit=50',
  'forecasts?limit=5',
  'forecast-versions?limit=5',
  'cash?limit=5',
  'insights',
  'budget-recommendations',
  'automation/runs',
  'approval-policies',
  'access-requests',
  'exports',
  'facilities',
  'bank-rows?limit=5',
  'matches',
  'transfers',
  'department-scopes/me',
  'lookups?kind=department',
]
for (const role of [
  'viewer',
  'sales',
  'marketing_head',
  'pm',
  'accounts',
  'accounts_checker',
  'accounts_supervisor',
  'accounts_maker_2',
  'finance_head',
  'admin',
])
  for (const ep of eps) out[`acc:${role}:${ep}`] = sh(await g(role, `${P(CEDAR)}/${ep}`))
// marketing head detail
for (const id of [CEDAR, F3])
  for (const role of ['marketing_head', 'pm']) {
    const b = await g(role, `${P(id)}/budgets?limit=100`)
    out[`mkt:${id.slice(0, 8)}:${role}:budgets`] = {
      ...sh(b),
      depts: [
        ...new Set(
          (b.b?.items ?? []).map(
            (i) => i.department_name ?? i.department?.label ?? i.department_id,
          ),
        ),
      ].slice(0, 10),
      keys: Object.keys(b.b?.items?.[0] ?? {}).slice(0, 20),
    }
    const o = await g(role, `${P(id)}/overview`)
    out[`mkt:${id.slice(0, 8)}:${role}:overview`] = {
      s: o.s,
      keys: Object.keys(o.b ?? {}).slice(0, 25),
      snippet: JSON.stringify(o.b).slice(0, 600),
    }
    const d = await g(role, `${P(id)}/department-scopes/me`)
    out[`mkt:${id.slice(0, 8)}:${role}:scopes_me`] = {
      s: d.s,
      snippet: JSON.stringify(d.b).slice(0, 500),
    }
  }
// F03 / F11 read
const u = await g('pm', `${P(F3)}/utilization?limit=100`)
out.f03_util = { s: u.s, snippet: JSON.stringify(u.b).slice(0, 1500) }
const fa = await g('pm', `${P(F11)}/facilities?limit=20`)
out.f11_fac = { s: fa.s, snippet: JSON.stringify(fa.b).slice(0, 1500) }
console.log(JSON.stringify(out, null, 1))
