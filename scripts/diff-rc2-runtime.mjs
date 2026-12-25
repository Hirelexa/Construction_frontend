// Compares the 68 RC2 operations with the backend runtime export (structure only: method, path, params, body, responses, schemas).
import fs from 'node:fs'
const [rcPath, rtPath] = process.argv.slice(2)
const rc = JSON.parse(fs.readFileSync(rcPath, 'utf8'))
const rt = JSON.parse(fs.readFileSync(rtPath, 'utf8'))
const ops = (doc) => {
  const out = {}
  for (const [p, item] of Object.entries(doc.paths))
    for (const [m, op] of Object.entries(item))
      if (op && op.operationId) out[op.operationId] = { p, m, op }
  return out
}
const strip = (v) => {
  if (Array.isArray(v)) return v.map(strip)
  if (v && typeof v === 'object') {
    const o = {}
    for (const k of Object.keys(v).sort()) {
      if (
        [
          'description',
          'summary',
          'title',
          'example',
          'examples',
          'tags',
          'x-permission',
          'security',
        ].includes(k)
      )
        continue
      o[k] = strip(v[k])
    }
    return o
  }
  return v
}
const rcOps = ops(rc),
  rtOps = ops(rt)
const rename = { Performance: 'SalesPlanPerformance', RowIssue: 'PlanningImportRowIssue' }
const norm = (s) =>
  JSON.stringify(strip(s)).replace(
    /#\/components\/schemas\/(\w+)/g,
    (_, n) => '#/' + (rename[n] ?? n),
  )
const report = []
let same = 0
for (const [id, a] of Object.entries(rcOps)) {
  const b = rtOps[id]
  if (!b) {
    report.push(`${id}: MISSING at runtime`)
    continue
  }
  const shape = (x) => ({
    m: x.m,
    params: (x.op.parameters || [])
      .filter((q) => q.name !== 'Idempotency-Key')
      .map((q) => ({ n: q.name, i: q.in, r: !!q.required })),
    idem: !!(x.op.parameters || []).find((q) => q.name === 'Idempotency-Key'),
    body:
      x.op.requestBody?.content?.['application/json']?.schema ??
      x.op.requestBody?.content?.['multipart/form-data']?.schema ??
      null,
    ok: Object.entries(x.op.responses)
      .filter(([c]) => c.startsWith('2'))
      .map(([c, r]) => [
        c,
        Object.keys(r.content || {}),
        r.content?.['application/json']?.schema ?? null,
      ]),
  })
  const ra = norm(shape(a))
  const rb = norm(shape(b))
  const pa = a.p,
    pb = b.p
  if (pa !== pb) report.push(`${id}: path ${pa} vs ${b.p}`)
  else if (ra !== rb) report.push(`${id}: structure differs`)
  else same++
}
const sch = []
const find = (n) =>
  rt.components.schemas[n] ?? rt.components.schemas['app__core__planning_contract__' + n]
for (const [n, s0] of Object.entries(rc.components.schemas)) {
  if (!s0.properties && !s0.enum) continue // primitives are inlined by the runtime export
  const r = find(rename[n] ?? n)
  if (!r) {
    if (s0.properties) sch.push(`${n}: missing`)
    continue
  } // inlined enums are not components at runtime
  const ap = Object.keys(s0.properties || {}),
    bp = Object.keys(r.properties || {})
  const miss = ap.filter((x) => !bp.includes(x)),
    extra = bp.filter((x) => !ap.includes(x))
  const reqDiff =
    JSON.stringify([...(s0.required || [])].sort()) !==
    JSON.stringify([...(r.required || [])].sort())
  const enumDiff =
    JSON.stringify([...(s0.enum || [])].sort()) !== JSON.stringify([...(r.enum || [])].sort())
  if (miss.length || extra.length || reqDiff || enumDiff)
    sch.push(
      `${n}: ${miss.length ? 'missing ' + miss : ''} ${extra.length ? 'extra ' + extra : ''} ${reqDiff ? 'required differs' : ''} ${enumDiff ? 'enum differs' : ''}`,
    )
}
console.log(
  JSON.stringify(
    { operations: Object.keys(rcOps).length, identical: same, opDiffs: report, schemaDiffs: sch },
    null,
    1,
  ),
)
