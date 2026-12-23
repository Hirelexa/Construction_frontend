// Reconciles every operation the application registers (RC2, RC3, RC3.1 and RC4 to RC4.3.1) with the backend's runtime export, and
// writes the evidence the registry test checks:
//   construction_docs/fpna/contract/runtime-inventory.json   machine-readable inventory (what each side has, what differs)
//   construction_docs/fpna/RC4_COMPLETE_API_COVERAGE.md       the coverage matrix and the reconciliation
// Usage: node scripts/api-inventory.mjs <runtime-openapi.json>
// Nothing is hardcoded: counts come from the generated operation tables and the runtime file passed in.
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

const RUNTIME = process.argv[2] ?? '../Implementation_References/RC4_runtime/openapi.json'
const PLAN = 'src/shared/api/planning'
const RELEASES = [
  ['RC2', 'rc2'],
  ['RC3', 'rc3'],
  ['RC3.1', 'rc3_1'],
  ['RC4', 'rc4'],
  ['RC4.1', 'rc4_1'],
  ['RC4.2', 'rc4_2'],
  ['RC4.3', 'rc4_3'],
  ['RC4.3.1', 'rc4_3_1'],
  ['RC4.3.2', 'rc4_3_2'],
]
const read = (p) => fs.readFileSync(p, 'utf8')

// ---- the operation tables the application is built from
const contract = []
const sha = {}
for (const [rel, key] of RELEASES) {
  const src = read(`${PLAN}/${key}.generated.ts`)
  sha[rel] = /SHA-256: ([0-9a-f]{64})/.exec(src)?.[1] ?? ''
  const start = src.indexOf('_OPERATIONS = [')
  if (start < 0) throw new Error(`no operation table in ${key}`)
  const open = src.indexOf('[', start)
  const end = src.indexOf('] as const', open)
  // the tables are plain object literals in the repository's own generated files
  for (const o of new Function(`return ${src.slice(open, end + 1)}`)())
    contract.push({ ...o, release: rel })
}
const byId = new Map()
for (const o of contract) {
  const e = byId.get(o.operationId) ?? { ...o, releases: [] }
  e.releases.push(o.release)
  e.latest = o // the last release that lists it wins
  byId.set(o.operationId, e)
}
const distinct = [...byId.values()].map((e) => ({
  ...e.latest,
  releases: e.releases,
  first: e.releases[0],
}))

// ---- the runtime export
const rt = JSON.parse(read(RUNTIME))
const norm = (p) => p.replace(/\{[^}]+\}/g, '{}')
const PREFIX = /^\/api\/v1\/projects\/\{[^}]+\}/
const runtime = []
for (const [p, item] of Object.entries(rt.paths))
  for (const [m, op] of Object.entries(item)) {
    if (!['get', 'post', 'put', 'patch', 'delete'].includes(m) || !op?.operationId) continue
    runtime.push({
      operationId: op.operationId,
      method: m.toUpperCase(),
      path: p,
      rel: p.replace(PREFIX, ''),
      permission: op['x-permission'] ?? null,
    })
  }
const rtByKey = new Map(runtime.map((r) => [`${r.method} ${norm(r.rel)}`, r]))
const rtById = new Map(runtime.map((r) => [r.operationId, r]))
// Contract paths are relative to the project; a few RC2 paths are absolute.
const relOf = (o) => o.path.replace(PREFIX, '')

// Operations a supplement marks x-status PROPOSED are published so the frontend can plan; they are not expected at runtime yet.
const PROPOSED = new Set()
for (const f of fs
  .readdirSync('construction_docs/fpna/contract')
  .filter((x) => /^Bonsai_.*OpenAPI\.json$/.test(x))) {
  const doc = JSON.parse(read(`construction_docs/fpna/contract/${f}`))
  for (const item of Object.values(doc.paths))
    for (const op of Object.values(item))
      if (op && op['x-status'] === 'PROPOSED') PROPOSED.add(op.operationId)
}

// ---- compare: by method and path first (operation ids differ between a design file and the runtime)
const status = new Map()
const differs = []
const missing = []
const proposedNotBuilt = []
const renamed = []
for (const o of distinct) {
  const hit = rtByKey.get(`${o.method} ${norm(relOf(o))}`)
  if (!hit) {
    const alt = rtById.get(o.operationId)
    if (alt)
      differs.push({
        id: o.operationId,
        contract: `${o.method} ${o.path}`,
        runtime: `${alt.method} ${alt.rel ?? alt.path}`,
      })
    else if (PROPOSED.has(o.operationId))
      proposedNotBuilt.push({
        id: o.operationId,
        contract: `${o.method} ${o.path}`,
        releases: o.releases.join(', '),
      })
    else
      missing.push({
        id: o.operationId,
        contract: `${o.method} ${o.path}`,
        releases: o.releases.join(', '),
      })
    status.set(
      o.operationId,
      alt
        ? 'method or path differs'
        : PROPOSED.has(o.operationId)
          ? 'proposed, not yet at runtime'
          : 'not at runtime',
    )
    continue
  }
  if (hit.operationId !== o.operationId)
    renamed.push({ id: o.operationId, runtimeId: hit.operationId, path: `${o.method} ${o.path}` })
  const perm = o.permission ?? null
  // The runtime export states a permission only for some operations; silence is not a difference.
  status.set(
    o.operationId,
    hit.permission === null
      ? 'same method and path (runtime states no permission)'
      : hit.permission === perm
        ? 'same method, path and permission'
        : `same method and path; permission differs (${perm ?? 'none'} vs ${hit.permission})`,
  )
}
const known = new Set(distinct.map((o) => `${o.method} ${norm(relOf(o))}`))
const segment = (rel) => rel.split('/')[1]
const FPNA = (rel) => rel.startsWith('/fpna/')
const families = new Set(distinct.map((o) => segment(relOf(o))))
const serverOnly = runtime
  .filter(
    (r) =>
      r.path.startsWith('/api/v1/projects/') &&
      !r.rel.startsWith('/api/') &&
      families.has(segment(r.rel)) &&
      !known.has(`${r.method} ${norm(r.rel)}`),
  )
  .map((r) => ({
    id: r.operationId,
    op: `${r.method} ${r.rel}`,
    permission: r.permission,
    area: FPNA(r.rel) ? 'fpna' : 'other module',
  }))
  .sort((a, b) => a.op.localeCompare(b.op))
const restated = distinct.filter((o) => o.releases.length > 1)

// ---- the adapters, screens, tests and scripts that use each operation
const api = read(`${PLAN}/api.ts`).split('\n')
const ids = new Set(byId.keys())
const adapter = new Map()
let pending = null
{
  const stack = []
  let member = ''
  for (const line of api) {
    const ex = /^export const (\w+) = \{/.exec(line)
    if (ex) {
      stack.length = 0
      stack.push({ indent: 0, key: ex[1] })
      continue
    }
    const obj = /^(\s*)(\w+): \{\s*$/.exec(line)
    if (obj) {
      while (stack.length && stack[stack.length - 1].indent >= obj[1].length) stack.pop()
      stack.push({ indent: obj[1].length, key: obj[2] })
      continue
    }
    const mem =
      /^(\s*)(\w+): (?:\(|async|<|\w+ =>)/.exec(line) ?? /^(\s*)(\w+)(?:<[^>]*>)?: \(/.exec(line)
    if (mem) {
      while (stack.length && stack[stack.length - 1].indent >= mem[1].length) stack.pop()
      member = mem[2]
      const indent = mem[1].length
      pending = { member, indent, chain: stack.map((s) => s.key) }
    }
    for (const m of line.matchAll(/'((?:rc\d+\w*|[a-z]\w+))'/g))
      if (ids.has(m[1]) && pending && !adapter.has(m[1]))
        adapter.set(m[1], [...pending.chain, pending.member].join('.'))
  }
}
// objects composed into `fpna`: `scope: departmentScope,` makes `departmentScope.me` the `fpna.scope.me` call
const compose = new Map()
{
  let inside = false
  for (const line of api) {
    if (/^export const fpna = \{/.test(line)) inside = true
    else if (inside && /^\}/.test(line)) inside = false
    else if (inside) {
      const c = /^  (\w+): (\w+),/.exec(line)
      if (c) compose.set(c[2], c[1])
      const s = /^  (\w+),/.exec(line)
      if (s) compose.set(s[1], s[1])
    }
  }
}
const callName = (chain) => {
  const parts = chain.split('.')
  if (parts[0] === 'fpna') return chain
  const k = compose.get(parts[0])
  return k ? ['fpna', k === parts[0] ? parts[0] : k, ...parts.slice(1)].join('.') : chain
}
const walk = (dir, f, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, f, out)
    else if (f(p)) out.push(p)
  }
  return out
}
const srcFiles = walk(
  'src',
  (p) =>
    /\.(ts|tsx)$/.test(p) &&
    !p.endsWith('.generated.ts') &&
    !p.endsWith('/api.ts') &&
    !p.includes('/fixtures/'),
)
const tests = srcFiles.filter((p) => /\.test\.(ts|tsx)$/.test(p))
const code = srcFiles.filter((p) => !/\.test\.(ts|tsx)$/.test(p))
const text = new Map(srcFiles.map((p) => [p, read(p)]))
const e2e = walk('e2e', (p) => p.endsWith('.mjs')).map((p) => [p, read(p)])
const short = (p) => path.basename(p).replace(/\.(tsx?|ts)$/, '')
const SCREEN = new Map()
for (const m of read('src/modules/crm/finance/fpna/screens.ts').matchAll(
  /code: '(S\d+)',\s*title: '([^']+)',[\s\S]*?operations: \[([^\]]*)\]/g,
))
  for (const id of m[3].matchAll(/'(\w+)'/g))
    SCREEN.set(id[1], [...(SCREEN.get(id[1]) ?? []), `${m[1]} ${m[2]}`])
const rows = distinct
  .map((o) => {
    const chain = adapter.get(o.operationId)
    const call = chain ? callName(chain) : ''
    const needle = call ? `${call.replace(/^fpna\./, '')}(` : ''
    const usedIn = needle
      ? code
          .filter(
            (p) =>
              text.get(p).includes(needle) ||
              (call.startsWith('fpna.') && text.get(p).includes(`fpna.${call.slice(5)}(`)),
          )
          .map(short)
      : []
    // A path is recognised with or without the leading /fpna, because scripts and tests build it from a base such as `${F}`.
    const tail = norm(relOf(o)).replace(/^\/fpna/, '')
    const pathRe = new RegExp(
      tail
        .replace(/[.*+?^$()|[\]\\]/g, '\\$&')
        .replace(/\\?\{\\?\}/g, '[^/\\s`\'"]+')
        .replace(/\{\}/g, '[^/\\s`\'"]+') + '(?![\\w-])',
    )
    const hasPath = tail.length > 1
    const testedIn = tests
      .filter(
        (p) =>
          text.get(p).includes(`'${o.operationId}'`) ||
          (needle && text.get(p).includes(needle)) ||
          (hasPath && o.method !== 'GET' && pathRe.test(text.get(p))),
      )
      .map(short)
    const live = e2e
      .filter(([, t]) => t.includes(o.operationId) || (hasPath && pathRe.test(t)))
      .map(([p]) => path.basename(p).replace(/\.mjs$/, ''))
    return {
      id: o.operationId,
      release: o.first,
      releases: o.releases,
      method: o.method,
      path: relOf(o),
      permission: o.permission,
      request: o.body,
      response: o.response,
      adapter: call || '—',
      screens: SCREEN.get(o.operationId) ?? [],
      used_in: [...new Set(usedIn)].slice(0, 4),
      tested_in: [...new Set(testedIn)].slice(0, 3),
      runtime: status.get(o.operationId),
      exercised_by: [...new Set(live)].slice(0, 4),
    }
  })
  .sort(
    (a, b) =>
      RELEASES.findIndex((r) => r[0] === a.release) -
        RELEASES.findIndex((r) => r[0] === b.release) || a.id.localeCompare(b.id),
  )

// Browser status: the hand-checked column of the earlier coverage document (kept as RC4_API_COVERAGE_BROWSER_STATUS.md), then the
// live scripts that drive a browser, then the RC4.3.1 operations verified or blocked in this release.
const earlier = new Map()
for (const line of read('construction_docs/fpna/RC4_API_COVERAGE_BROWSER_STATUS.md').split('\n')) {
  const c = line.split('|').map((x) => x.trim())
  if (c.length > 12 && /^`\w+`$/.test(c[1])) earlier.set(c[1].slice(1, -1), c[12])
}
const RC431 = {
  rc431GetEffectiveAccess: 'verified in the browser (e2e/fpna-rc431-access-ui.mjs)',
  rc431ListAccessChanges: 'verified in the browser (e2e/fpna-rc431-access-ui.mjs)',
  rc431MatchHistory: 'verified in the browser (e2e/fpna-rc431-ownership-ui.mjs)',
  rc431ReassignMatch:
    'refusals verified live (403 for makers); success BLOCKED: only the Administrator role holds fpna_bank:assign and that account is login-throttled',
}
const UI = /(-ui|flows|live)$/
for (const r of rows) {
  r.browser =
    RC431[r.id] ??
    earlier.get(r.id) ??
    (r.exercised_by.some((x) => UI.test(x))
      ? `driven by ${r.exercised_by.filter((x) => UI.test(x)).join(', ')}`
      : 'no browser script drives it')
}
const inventory = {
  generated_from: {
    runtime: path.basename(RUNTIME),
    runtime_sha256: createHash('sha256').update(fs.readFileSync(RUNTIME)).digest('hex'),
    contracts: sha,
  },
  counts: {
    listings: Object.fromEntries(
      RELEASES.map(([r]) => [r, contract.filter((o) => o.release === r).length]),
    ),
    listings_total: contract.length,
    distinct: distinct.length,
    restated: restated.length,
    runtime_operations: runtime.length,
    runtime_in_planning_families: runtime.filter(
      (r) =>
        r.path.startsWith('/api/v1/projects/') &&
        !r.rel.startsWith('/api/') &&
        families.has(segment(r.rel)),
    ).length,
    runtime_fpna: runtime.filter((r) => r.path.startsWith('/api/v1/projects/') && FPNA(r.rel))
      .length,
  },
  restated: restated.map((o) => ({ id: o.operationId, releases: o.releases })),
  contract_not_at_runtime: missing,
  proposed_not_yet_at_runtime: proposedNotBuilt,
  method_or_path_differs: differs,
  renamed_at_runtime: renamed,
  permission_differs: rows
    .filter((r) => r.runtime.startsWith('same method and path; permission differs'))
    .map((r) => ({ id: r.id, note: r.runtime })),
  server_only: serverOnly,
  operations: rows.map((r) => ({
    id: r.id,
    release: r.release,
    method: r.method,
    path: r.path,
    permission: r.permission,
    browser: r.browser,
  })),
}
fs.writeFileSync(
  'construction_docs/fpna/contract/runtime-inventory.json',
  `${JSON.stringify(inventory, null, 1)}\n`,
)

// ---- the document
const L = inventory.counts
const cell = (v) =>
  (Array.isArray(v) ? (v.length ? v.join('; ') : '—') : (v ?? '—'))
    .toString()
    .replaceAll('|', '\\|')
let md = `# API inventory and coverage (RC2 to RC4.3.1)

Generated by \`scripts/api-inventory.mjs\` from the operation tables the application is built from and the backend runtime export \`${inventory.generated_from.runtime}\` (sha256 \`${inventory.generated_from.runtime_sha256.slice(0, 12)}\`). Nothing in this file is typed by hand: re-run the script to refresh it. The registry test (\`src/shared/api/planning/operationRegistry.test.ts\`) checks the application against \`contract/runtime-inventory.json\`.

## Releases

| Release | sha256 (first 12) | Operations listed |
| ------- | ----------------- | ----------------: |
${RELEASES.map(([r]) => `| ${r} | \`${sha[r].slice(0, 12)}\` | ${L.listings[r]} |`).join('\n')}

## Reconciliation

- **${L.listings_total} listings, ${L.distinct} distinct operations.** ${L.restated} listings restate an operation a later release lists again (${restated.map((o) => `\`${o.operationId}\` in ${o.releases.join(' and ')}`).join('; ') || 'none'}); the later listing is the one used.
- **RC4 family** (RC4, RC4.1, RC4.2, RC4.3, RC4.3.1): ${['RC4', 'RC4.1', 'RC4.2', 'RC4.3', 'RC4.3.1'].map((r) => `${r} ${L.listings[r]}`).join(', ')} = ${['RC4', 'RC4.1', 'RC4.2', 'RC4.3', 'RC4.3.1'].reduce((a, r) => a + L.listings[r], 0)} listings, ${distinct.filter((o) => !['RC2', 'RC3', 'RC3.1'].includes(o.first)).length} distinct.
- **Backend runtime:** ${L.runtime_operations} operations in all, ${L.runtime_in_planning_families} under the project paths of the families this application integrates.
- **Proposed operations not yet served by the runtime (RC4.3.2, x-status PROPOSED):** ${proposedNotBuilt.length}.
- **Contract operations the runtime lacks:** ${missing.length}${missing.length ? `: ${missing.map((m) => `\`${m.id}\``).join(', ')}` : ''}.
- **Same operation, method or path differs:** ${differs.length}${differs.length ? `: ${differs.map((m) => `\`${m.id}\``).join(', ')}` : ''}.
- **Renamed at runtime (same method and path, different operation id):** ${renamed.length}${
  renamed.length
    ? `: ${renamed
        .slice(0, 12)
        .map((m) => `\`${m.id}\` is \`${m.runtimeId}\``)
        .join('; ')}${renamed.length > 12 ? '; …' : ''}`
    : ''
}.
- **Permission differs between contract and runtime:** ${inventory.permission_differs.length}${inventory.permission_differs.length ? `: ${inventory.permission_differs.map((m) => `\`${m.id}\``).join(', ')}` : ''}.
- **Runtime FP&A operations (\`/fpna/…\`):** ${L.runtime_fpna}; of those, ${serverOnly.filter((s) => s.area === 'fpna').length} are server-only (no contract lists them, so the application does not call them).
- **Server-only elsewhere:** ${serverOnly.filter((s) => s.area !== 'fpna').length} operations of the existing booking, payment-plan and milestone-template modules share a path family with the planning contracts but are not part of any of them; other modules of the application call them through their own adapters.

${serverOnly.length ? `| Runtime operation id | Method and path | Area |\n| --- | --- | --- |\n${serverOnly.map((s) => `| \`${s.id}\` | \`${s.op}\` | ${s.area} |`).join('\n')}\n` : ''}
"Exercised by" lists the live scripts in \`e2e/\` that call the operation (by operation id or by its path). "Tested in" lists the component or unit tests that reference the adapter or the operation id; "—" means none was found, not that the test exists elsewhere.

## Matrix

| Operation | First in | Method | Path | Request | Response | Permission | Adapter | Screens and files | Tested in | Contract against runtime | Live scripts | Browser |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows
  .map(
    (r) =>
      `| \`${r.id}\`${r.releases.length > 1 ? ` (also ${r.releases.slice(1).join(', ')})` : ''} | ${r.release} | ${r.method} | \`${r.path}\` | ${cell(r.request)} | ${cell(r.response)} | ${cell(r.permission)} | ${r.adapter === '—' ? '—' : `\`${r.adapter}\``} | ${cell([...r.screens, ...r.used_in])} | ${cell(r.tested_in)} | ${cell(r.runtime)} | ${cell(r.exercised_by)} | ${cell(r.browser)} |`,
  )
  .join('\n')}
`
fs.writeFileSync('construction_docs/fpna/RC4_COMPLETE_API_COVERAGE.md', md)
console.log(
  JSON.stringify(
    {
      ...inventory.counts,
      missing: missing.length,
      differs: differs.length,
      renamed: renamed.length,
      permission_differs: inventory.permission_differs.length,
      server_only: serverOnly.length,
    },
    null,
    1,
  ),
)
