// Live contract check of the RC4.3.2 operations that the synthetic accounts can reach today. Every response is checked against the
// runtime-verified contract (required fields, enums, nullability). Nothing is mocked; accounts come from the local credentials file.
// Usage: LIVE_CREDENTIALS_FILE=<file> node e2e/fpna-rc432-live-api.mjs
import fs from 'node:fs'
import { api } from './lib-live.mjs'

const spec = JSON.parse(
  fs.readFileSync('construction_docs/fpna/contract/Bonsai_RC4_3_2_OpenAPI.json', 'utf8'),
)
const S = spec.components.schemas
const resolve = (s) => (s?.$ref ? S[s.$ref.split('/').pop()] : s)
const problems = []
function check(schema, v, at) {
  const s = resolve(schema)
  if (!s) return
  const alts = s.anyOf ?? s.oneOf
  if (alts) {
    const ok = alts.some((a) => {
      const keep = problems.length
      check(a, v, at)
      const good = problems.length === keep
      problems.length = keep
      return good
    })
    if (!ok) problems.push(`${at}: matches no alternative (${JSON.stringify(v)?.slice(0, 60)})`)
    return
  }
  if (v === null) return void (s.type === 'null' || problems.push(`${at}: null`))
  if (s.type === 'array')
    return void (Array.isArray(v)
      ? v.forEach((x, i) => check(s.items, x, `${at}[${i}]`))
      : problems.push(`${at}: not an array`))
  if (s.type === 'object' || s.properties) {
    if (typeof v !== 'object') return void problems.push(`${at}: not an object`)
    for (const k of s.required ?? []) if (!(k in v)) problems.push(`${at}.${k}: missing`)
    for (const [k, sub] of Object.entries(s.properties ?? {}))
      if (k in v) check(sub, v[k], `${at}.${k}`)
    return
  }
  if (s.enum && !s.enum.includes(v)) problems.push(`${at}: ${JSON.stringify(v)} not in enum`)
  if (s.type === 'string' && typeof v !== 'string') problems.push(`${at}: not a string`)
  if (s.type === 'integer' && !Number.isInteger(v)) problems.push(`${at}: not an integer`)
  if (s.type === 'boolean' && typeof v !== 'boolean') problems.push(`${at}: not a boolean`)
}
const out = []
const P = `/projects/${process.env.PROJECT ?? 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'}/fpna`
const today = new Date().toISOString().slice(0, 10)
async function read(op, role, path, schema, want = 200) {
  const r = await api(role, 'GET', `${P}${path}`)
  const before = problems.length
  if (r.status === want && r.body && schema)
    check({ $ref: `#/components/schemas/${schema}` }, r.body, op)
  const ok = r.status === want && problems.length === before
  out.push({ op, role, status: r.status, ok, items: r.body?.items?.length })
  return r
}
const R = process.env.ROLE ?? 'finance_head'
await read('rc432SearchPeople', 'finance_head', '/access-people?limit=100', 'Rc432PersonPage')
await read(
  'rc432ListAccessRequests',
  'finance_head',
  '/access-requests?limit=50',
  'Rc432AccessRequestPage',
)
await read('rc432ListExports', 'finance_head', '/exports?limit=50', 'Rc432ExportPage')
await read(
  'rc432ListCollections',
  'finance_head',
  `/collections?as_of=${today}&limit=100`,
  'Rc432CollectionPage',
)
await read(
  'rc432ListClassifiedCash',
  'finance_head',
  `/cash-classified?start=2026-01-01&end=2027-12-31&scope=project&include_internal=true&limit=100`,
  'Rc432ClassifiedCashPage',
)
await read(
  'rc432ListBudgetPolicies',
  'finance_head',
  '/budget-policies?limit=50',
  'Rc432BudgetPolicyPage',
)
await read(
  'rc432ListBudgetRecommendations',
  'finance_head',
  '/budget-recommendations?limit=50',
  'Rc432RecommendationPage',
)
await read(
  'rc432ListAutomationRuns',
  'finance_head',
  '/automation/runs?limit=50',
  'Rc432AutomationRunPage',
)
// refusals: no financial role holds the policy permission yet
for (const role of ['admin', 'finance_head', 'accounts_checker', 'pm'])
  await read('rc432ListApprovalPolicies', role, '/approval-policies?limit=1', null, 403)
console.table(out)
if (problems.length) console.log('Contract problems:\n' + problems.slice(0, 40).join('\n'))
console.log(out.every((o) => o.ok) && !problems.length ? 'ALL OK' : 'SOME FAILED')
