// Agent 4 read-only probe, part 4: export download isolation, F10 API figures, F21 cross-project, F15/F16/F14 reads.
import fs from 'node:fs'
import { api } from './lib-live.mjs'
const C = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86',
  F3 = 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0',
  P10 = '4859c3ed-1235-4465-9ece-65fa96700170',
  F14 = '32488132-2dfc-47c1-a48a-42351b7f7afb'
const doc = JSON.parse(
  fs.readFileSync('../Implementation_References/RC4_runtime/export-synthetic.json', 'utf8'),
).document_id
const out = {}
for (const role of [
  'finance_head',
  'accounts',
  'accounts_checker',
  'pm',
  'admin',
  'marketing_head',
  'viewer',
  'sales',
]) {
  const r = await api(role, 'GET', `/projects/${C}/planning/files/${doc}`, undefined, true)
  out['download:' + role] = [r.status, r.text?.length]
  const l = await api(role, 'GET', `/projects/${C}/fpna/exports?limit=50`)
  out['register:' + role] = [l.status, l.body?.items?.length]
}
// F10
const cash = (
  await api(
    'pm',
    'GET',
    `/projects/${P10}/fpna/cash?start=2026-04-01&end=2027-12-31&scope=project&direction=in&limit=100`,
  )
).body.items
const by = (f) => cash.filter(f).reduce((a, c) => a + BigInt(c.amount.replace('.', '')), 0n)
const lakh = (n) => Number(n / 100n) / 100000
out.f10 = {
  cleared: lakh(by((c) => c.stage === 'cleared')),
  unbilled: lakh(by((c) => /not yet billed/.test(c.source.reference))),
  unreceived: lakh(by((c) => c.source.entity_type === 'invoice' && c.stage !== 'cleared')),
  pending: lakh(by((c) => c.source.entity_type === 'payment' && c.stage !== 'cleared')),
}
const rev = (
  await api(
    'pm',
    'GET',
    `/projects/${P10}/fpna/revenue?start=2026-12-01&end=2026-12-31&scope=project&limit=5`,
  )
).body.items[0]
out.f10_rev = [
  rev.bookings,
  rev.billed,
  rev.collected,
  rev.recognized_revenue,
  rev.coverage.find((c) => c.source === 'recognized_revenue')?.status,
]
// F21: a Cedar budget read through another project, and project not in membership
const b = (await api('pm', 'GET', `/projects/${C}/fpna/budgets?fiscal_start=2026-04-01&limit=5`))
  .body.items[0]
for (const role of ['pm', 'admin'])
  out['f21:cedar budget via F03 project:' + role] = (
    await api(role, 'GET', `/projects/${F3}/fpna/budgets/${b.id}`)
  ).status
out['f21:org scope sales'] = (
  await api(
    'sales',
    'GET',
    `/projects/${C}/fpna/overview?start=2026-04-01&end=2027-03-31&scope=organization&as_of=2026-12-24`,
  )
).status
out['f21:org scope marketing'] = (
  await api(
    'marketing_head',
    'GET',
    `/projects/${C}/fpna/overview?start=2026-04-01&end=2027-03-31&scope=organization&as_of=2026-12-24`,
  )
).status
// F14 / F15 / F16 reads
const f14 = await api('pm', 'GET', `/projects/${F14}/fpna/forecast-versions?limit=5`)
out.f14_versions = [
  f14.status,
  f14.body?.items?.length,
  JSON.stringify(f14.body?.items?.[0] ?? {}).slice(0, 300),
]
const cv = await api('pm', 'GET', `/projects/${C}/fpna/forecast-versions?limit=10`)
out.cedar_versions = (cv.body.items ?? []).map(
  (v) => Object.keys(v).join(',').slice(0, 120) + ' ' + v.status,
)
const ap = await api('finance_head', 'GET', `/projects/${C}/fpna/access-requests?limit=20`)
out.access_requests = (ap.body.items ?? []).map((i) => [
  i.status,
  i.scope ?? '',
  i.department_id?.slice(0, 6),
])
console.log(JSON.stringify(out))
