// Generates src/shared/api/planning/rc2.generated.ts from the pinned RC2 design contract.
// Usage: node scripts/gen-rc2-types.mjs [path-to-rc2.json]
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

// RC3 mode: node scripts/gen-rc2-types.mjs --supplement <openapi_rc3.json>
// writes rc3.generated.ts; schemas already in RC2 are imported from rc2.generated, not redefined.
const SUPP = process.argv[2] === '--supplement'
const SRC = SUPP
  ? process.argv[3]
  : (process.argv[2] ??
    'construction_docs/sales-planning/contract/Bonsai_Sales_Payments_Cashflow_OpenAPI_rc2.json')
// Pinned documents: RC2 design, RC3 (frozen) and RC3.1 (outflows).
const PINS = {
  '63bf2cf1819d8c9eeb619070c99054bb88f59b94b2c88c44d4effc78dcc761c9': 'rc2',
  '5fa8f0d5d4e64837e4de56ad0503a5ec79a2e30681f6c064bdec6fd6ff19af2a': 'rc3',
  '846a87295a9f888f94a8b8395fba6dd25ad1e1bd310230d7fd67d13c3ee22603': 'rc3_1',
  '9113bc79f4a1c24958cb774765e0a15f00769b66ce4320430ce64774b081132e': 'rc4',
  '67440c1a7c32888d80dd35c3ac5500b12c75f2be265b4a41e020bae0bf912954': 'rc4_1',
  // RC4.2 (approved 2026-12-23): fund transfers between projects, people lookup, forecast freshness. Additive to RC4 and RC4.1.
  '888319521a30e36939a941d9c948fe90f210c936b68e468ed498213089731e3a': 'rc4_2',
  // RC4.2 revision of 2026-12-23 (later): adds the source-mapping operations (with marketing_plan) and forecast comparison.
  '9f6d1d8714f5efb2613a1883b45ef4d8dd9b72ff098459d954326a24c90bb019': 'rc4_2',
  // RC4.3 (published 2026-12-23): department scope, bank-match maker-checker, forecast versions. Additive to RC4, RC4.1 and RC4.2.
  '207a8b64a1db2ccd1d3f153c2728543a1a567665ead79441816eb92f6f064234': 'rc4_3',
  // RC4.3.1 (published 2026-12-23): default-deny department access, bank-match ownership and reassignment, effective access and change history.
  c527264c432445613bf02ab0764689cd8ad07b4a85d9de878549095e2ca7ad75: 'rc4_3_1',
  // RC4.3.2 (RUNTIME-VERIFIED 2026-12-24: 25 operations). The earlier proposal (27 operations) is kept for comparison.
  '6f53a2fd88e432011eb113f6e584e308ad183b290ca4b447e57adb5c30b5e9c0': 'rc4_3_2',
  // RC4.3.2 addendum (2026-12-24): adds rc432ListCarryBalances (26 operations) and the carry_expiry rule/recommendation kind.
  b1e497caa16aa6f1c4a1d02e34ccd5d39cf17711ee4a289504246fcb0c9ea7a5: 'rc4_3_2',
  // RC4.3.2 final (2026-12-24): 34 operations (approver lookup, retain record, budget pool, carry extensions, payment release rules).
  b595996920f040eaf72127dca78f9f8418e580c2fd9873ec1cca1e81c5e71118: 'rc4_3_2',
  // RC4 final (2026-12-24): 15 new or revised operations; each replaces the same operationId in the RC4.3.x files.
  '3812c26bc2d4b2e66b3b3405021d6ff1e17d7f261748cd8dc47bd39a4d9d94bf': 'rc4_final',
  // RC4 final.1 (2026-12-24): the pool-release preview label (pool_release, deprecated legacy_label); replaces two operations.
  f2a0216273bd38ac6aebadd81f9fb6c5abad78f19893feee020dda2b6b47a570: 'rc4_final_1',
  // RC4 final.2 (2026-12-24): 17 operations (export department scope, automation keys, limited budget-policy readers,
  // release-rule location, transfer-leg matches, forecast financing metadata); each replaces the same operationId.
  '3619338ec0be3a6c80cf6d9177ea823cd54d477eae9e3acd63a305e9b1e192f6': 'rc4_final_2',
  // RC5 (1.0.0-rc.5.1, 2026-12-25): procurement and accounts payable, 118 operations. Its own surface: no schema is shared.
  '32548abaa5460f7ff7b5f77dace89758c47625a365d5f6c19c79af2301811bc7': 'rc5',
}
const KEY = PINS[createHash('sha256').update(readFileSync(SRC)).digest('hex')]
if (!KEY) throw new Error('Unknown contract file (not a pinned RC2, RC3 or RC3.1 document)')
const PINNED = createHash('sha256').update(readFileSync(SRC)).digest('hex')
const CONST = KEY.toUpperCase()
// RC4.1 extends RC4: the schemas it shares with RC4 are re-exported from rc4.generated. The other
// supplements share names with RC2 and get an Rc2 prefix.
const BASE = ['rc4_1', 'rc4_2', 'rc4_3', 'rc4_3_1', 'rc4_3_2', 'rc4_final', 'rc4_final_1', 'rc4_final_2'].includes(KEY)
  ? { file: 'construction_docs/fpna/contract/Bonsai_RC4_OpenAPI.json', mod: 'rc4', prefix: '' }
  : {
      file: 'construction_docs/sales-planning/contract/Bonsai_Sales_Payments_Cashflow_OpenAPI_rc2.json',
      mod: 'rc2',
      prefix: 'Rc2',
    }
const rc2Names = SUPP
  ? new Set(Object.keys(JSON.parse(readFileSync(BASE.file, 'utf8')).components.schemas))
  : new Set()
const bytes = readFileSync(SRC)
const hash = createHash('sha256').update(bytes).digest('hex')
if (hash !== PINNED) throw new Error(`RC2 hash mismatch: ${hash}`)
const spec = JSON.parse(bytes.toString('utf8'))
const schemas = spec.components.schemas
// RC2 names that collide with the runtime (legacy) contract get local names.
const RENAME = { Performance: 'SalesPlanPerformance', RowIssue: 'PlanningImportRowIssue' }
const name = (n) => (SUPP && rc2Names.has(n) ? `${BASE.prefix}${n}` : (RENAME[n] ?? n))

const q = (s) => JSON.stringify(s)
function ref(r) {
  return name(r.split('/').pop())
}
function ts(s) {
  if (s.$ref) return ref(s.$ref)
  if (s.const !== undefined) return q(s.const)
  if (s.enum) return s.enum.map(q).join(' | ')
  if (s.oneOf) return s.oneOf.map(ts).join(' | ')
  if (s.anyOf) return s.anyOf.map(ts).join(' | ')
  if (s.allOf) {
    const parts = s.allOf.filter((p) => !p.if && !p.then)
    return parts.length ? parts.map(ts).join(' & ') : objectOf(s)
  }
  switch (s.type) {
    case 'string':
      return 'string'
    case 'integer':
    case 'number':
      return 'number'
    case 'boolean':
      return 'boolean'
    case 'null':
      return 'null'
    case 'array':
      return `${wrap(ts(s.items ?? {}))}[]`
    case 'object':
      return objectOf(s)
    default:
      return 'unknown'
  }
}
const wrap = (t) => (/[|&]/.test(t) ? `(${t})` : t)
function objectOf(s) {
  const props = s.properties
  if (!props)
    return s.additionalProperties && s.additionalProperties !== true
      ? `Record<string, ${ts(s.additionalProperties)}>`
      : 'Record<string, unknown>'
  const req = new Set(s.required ?? [])
  const lines = Object.entries(props).map(
    ([k, v]) => `  ${/^[A-Za-z_]\w*$/.test(k) ? k : q(k)}${req.has(k) ? '' : '?'}: ${ts(v)}`,
  )
  return `{\n${lines.join('\n')}\n}`
}

let out = `// GENERATED by scripts/gen-rc2-types.mjs — do not edit.\n// Source: Bonsai_Sales_Payments_Cashflow_OpenAPI_rc2.json (${spec.info.version})\n// SHA-256: ${hash}\n// RC2 names that collide with the legacy runtime contract: Performance -> SalesPlanPerformance, RowIssue -> PlanningImportRowIssue.\n\nexport const ${SUPP ? CONST : 'RC2'}_CONTRACT_SHA256 = '${hash}'\nexport const ${SUPP ? CONST : 'RC2'}_VERSION = '${spec.info.version}'\n\n`
if (SUPP && [...Object.keys(schemas)].some((n) => rc2Names.has(n)))
  out += `import type * as Base from './${BASE.mod}.generated'\n\n`
for (const [n, s] of Object.entries(schemas)) {
  if (SUPP && rc2Names.has(n)) {
    out += `export type ${BASE.prefix}${n} = Base.${KEY === 'rc4_1' || KEY === 'rc4_2' ? n : (RENAME[n] ?? n)}\n\n`
    continue
  }
  const body = ts(s)
  out += body.startsWith('{')
    ? `export interface ${name(n)} ${body}\n\n`
    : `export type ${name(n)} = ${body}\n\n`
}

// Operation table
const ops = []
for (const [p, item] of Object.entries(spec.paths)) {
  for (const [method, o] of Object.entries(item)) {
    const params = (o.parameters ?? []).filter(
      (x) => x.name !== 'project_id' && !(x.in === 'header' && x.name === 'Idempotency-Key'),
    )
    const idem = (o.parameters ?? []).some((x) => x.name === 'Idempotency-Key')
    const body = o.requestBody?.content ?? {}
    const bodyType = body['application/json']?.schema?.$ref
      ? ref(body['application/json'].schema.$ref)
      : body['multipart/form-data']
        ? 'FormData'
        : null
    const okCode = Object.keys(o.responses).find((c) => c.startsWith('2'))
    const okContent = o.responses[okCode]?.content ?? {}
    const resSchema = okContent['application/json']?.schema
    ops.push({
      operationId: o.operationId,
      method: method.toUpperCase(),
      path: p.replace('/api/v1/projects/{project_id}', ''),
      permission: o['x-permission'] ?? null,
      ...(o['x-permission-any'] ? { permissionAny: o['x-permission-any'] } : {}),
      ...(o['x-action-permissions'] ? { actionPermissions: o['x-action-permissions'] } : {}),
      idempotent: idem,
      query: params.filter((x) => x.in === 'query').map((x) => x.name),
      requiredQuery: params.filter((x) => x.in === 'query' && x.required).map((x) => x.name),
      pathParams: params.filter((x) => x.in === 'path').map((x) => x.name),
      body: bodyType,
      status: Number(okCode),
      response: resSchema?.$ref ? ref(resSchema.$ref) : resSchema ? 'inline' : 'binary',
    })
  }
}
if (!SUPP)
  out += `export interface Rc2Operation {\n  operationId: string\n  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'\n  /** Relative to /projects/{project_id}; pass through authedFetch (it adds /api/v1). */\n  path: string\n  permission: string | null\n  /** Any one of these keys opens the route (x-permission-any); permission stays the primary key. */\n  permissionAny?: readonly string[]\n  /** The exact key each action needs (x-action-permissions, dispatch by action). */\n  actionPermissions?: Readonly<Record<string, string>>\n  idempotent: boolean\n  query: string[]\n  requiredQuery: string[]\n  pathParams: string[]\n  body: string | null\n  status: number\n  response: string\n}\n\n`
out += SUPP
  ? `import type { Rc2Operation } from './rc2.generated'\nexport const ${CONST}_OPERATIONS = ${JSON.stringify(ops, null, 2)} as const satisfies readonly Rc2Operation[]\n\nexport type ${KEY[0].toUpperCase()}${KEY.slice(1)}OperationId = (typeof ${CONST}_OPERATIONS)[number]['operationId']\n`
  : `export const RC2_OPERATIONS = ${JSON.stringify(ops, null, 2)} as const satisfies readonly Rc2Operation[]\n\nexport type Rc2OperationId = (typeof RC2_OPERATIONS)[number]['operationId']\n`
writeFileSync(`src/shared/api/planning/${SUPP ? KEY : 'rc2'}.generated.ts`, out)
console.log(`schemas=${Object.keys(schemas).length} operations=${ops.length}`)
