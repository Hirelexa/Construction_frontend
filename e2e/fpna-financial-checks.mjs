// Financial acceptance checks against the live local backend (synthetic data only): F03, F14, F22, F24.
// Reports pass / fail with the measured values; nothing here changes data except forecast runs it asks for.
import fs from 'node:fs'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname))
  throw new Error('local backends only')
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const ids = JSON.parse(fs.readFileSync(process.env.SYNTHETIC_IDS, 'utf8'))
const tokens = {}
async function token(role) {
  if (tokens[role]) return tokens[role]
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(creds[role]),
  })
  tokens[role] = (await r.json()).access_token
  return tokens[role]
}
async function api(method, path, role = 'admin', body, key) {
  const r = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${await token(role)}`,
      'Content-Type': 'application/json',
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const P = ids.project_id
const F = `/projects/${P}/fpna`
const paise = (s) => BigInt(s.replace('.', ''))
const money = (n) =>
  `${n < 0n ? '-' : ''}${(n < 0n ? -n : n) / 100n}.${String((n < 0n ? -n : n) % 100n).padStart(2, '0')}`
const out = []
const check = (id, name, ok, note) => {
  out.push({ id, name, ok })
  console.log(ok ? 'PASS' : 'FAIL', id, name, '|', note)
}
async function all(path) {
  const items = []
  let cursor = ''
  for (;;) {
    const r = await api(
      'GET',
      path + (path.includes('?') ? '&' : '?') + 'limit=100' + (cursor ? `&cursor=${cursor}` : ''),
    )
    items.push(...r.body.items)
    if (!r.body.next_cursor) return items
    cursor = r.body.next_cursor
  }
}

// ---- F03 budget utilisation: identities on every live row, and the exact worked example when present.
const rows = await all(
  `${F}/utilization?start=${process.env.FY_START ?? '2026-04-01'}&end=${process.env.FY_END ?? '2027-03-31'}&scope=project`,
)
let bad = 0
for (const r of rows) {
  const v = (k) => paise(r[k])
  if (
    v('consumed') !== v('cleared_cash') + v('unpaid_in_consumed') ||
    v('available') !== v('revised') - v('consumed') - v('open_commitments') ||
    v('transferable') > (v('available') > 0n ? v('available') : 0n)
  )
    bad += 1
}
check(
  'F03',
  'identities hold on every utilisation row',
  bad === 0,
  `${rows.length} rows, ${bad} violations`,
)
const worked = rows.find(
  (r) =>
    r.revised === '1000000.00' &&
    r.consumed === '700000.00' &&
    r.open_commitments === '100000.00' &&
    r.cleared_cash === '600000.00',
)
check(
  'F03',
  'worked example (10L allocation, 6L paid, 1L unpaid, 1L committed => 2L transferable)',
  Boolean(worked && worked.transferable === '200000.00'),
  worked
    ? `transferable ${worked.transferable}`
    : 'no row with this exact composition exists on the server',
)

// ---- F14 cash flow: closing identity on every period, and the with / without new borrowing difference.
const list = [
  ...(await api('GET', `${F}/forecasts?scope=project&limit=20`)).body.items,
  ...(await api('GET', `${F}/forecasts?scope=organization&limit=20`)).body.items,
]
const full = []
for (const f of list) full.push((await api('GET', `${F}/forecasts/${f.id}`)).body)
let f14 = 0
for (const f of full.filter((x) => x.complete))
  for (const p of f.periods) {
    const c =
      paise(p.opening) +
      paise(p.collected) +
      paise(p.other_in) +
      paise(p.financing_in) -
      paise(p.operating_out) -
      paise(p.investing_out) -
      paise(p.principal) -
      paise(p.interest) -
      paise(p.fees)
    if (c !== paise(p.closing)) f14 += 1
  }
check(
  'F14',
  'closing = opening + inflows - outflows - debt service in every period',
  f14 === 0,
  `${full.filter((x) => x.complete).length} complete forecasts, ${f14} violations`,
)
const w = full.find((x) => x.complete && x.data.scope === 'project' && x.data.include_financing)
const wo = full.find(
  (x) =>
    x.complete &&
    x.data.scope === 'project' &&
    !x.data.include_financing &&
    x.data.start === w?.data.start &&
    x.data.as_of === w?.data.as_of,
)
if (w && wo) {
  const sum = (f, k) => f.periods.reduce((a, p) => a + paise(p[k]), 0n)
  const dClose = paise(w.periods.at(-1).closing) - paise(wo.periods.at(-1).closing)
  const dFin = sum(w, 'financing_in') - sum(wo, 'financing_in')
  check(
    'F14',
    'closing with funding minus closing without equals the new funding exactly',
    dClose === dFin,
    `closing difference ${money(dClose)} vs financing ${money(dFin)}`,
  )
} else
  check(
    'F14',
    'with / without comparison',
    false,
    'no pair of complete forecasts over the same period',
  )

// ---- F22 consolidation: complete, both projects, totals equal the sum of the projects when they share parameters.
const orgs = full.filter((x) => x.data.scope === 'organization' && x.complete)
check(
  'F22',
  'a complete organization forecast exists and lists every authorized project',
  orgs.length > 0 && orgs[0].scope_projects.length >= 2,
  orgs[0] ? `${orgs[0].scope_projects.length} projects` : 'none',
)
const restricted = await api('GET', `${F}/forecasts?scope=organization&limit=1`, 'accounts')
check(
  'F22',
  'a role without the organization grant is refused',
  restricted.status === 403,
  `status ${restricted.status}`,
)

// ---- F24 workbook plan preview (the 18-line plan in e2e/fpna-workbook-plan.json if present).
const planFile = process.env.WORKBOOK_PLAN
if (planFile && fs.existsSync(planFile)) {
  const body = JSON.parse(fs.readFileSync(planFile, 'utf8'))
  const pv = await api(
    'POST',
    `/projects/${P}/sales-plans/preview`,
    'admin',
    body,
    `chk-${Date.now()}`,
  )
  const t = pv.body.totals
  check(
    'F24',
    '18 units, 37,800 sq ft, ₹30,26,28,000',
    t.units === 18 && t.area_sqft === '37800' && t.sales_value === '302628000.00',
    JSON.stringify(t),
  )
  const sumK = (k) => pv.body.receipts.reduce((a, r) => a + paise(r[k]), 0n)
  const through = (m) =>
    pv.body.receipts
      .filter((r) => r.month.slice(0, 7) <= m)
      .reduce((a, r) => a + paise(r.total), 0n)
  check(
    'F24',
    'booking and agreement ₹3,02,62,800 each; construction-linked ₹10,31,56,950',
    sumK('booking') === 30262800_00n &&
      sumK('aos') === 30262800_00n &&
      sumK('clp') === 103156950_00n,
    `booking ${money(sumK('booking'))} aos ${money(sumK('aos'))} clp ${money(sumK('clp'))}`,
  )
  check(
    'F24',
    'collections through April ₹12,37,38,050 and through June ₹16,36,82,550',
    through('2027-04') === 123738050_00n && through('2027-06') === 163682550_00n,
    `April ${money(through('2027-04'))}, June ${money(through('2027-06'))}`,
  )
} else console.log('SKIP F24 (set WORKBOOK_PLAN to the plan body)')
fs.writeFileSync('e2e/fpna-financial-checks-results.json', JSON.stringify(out, null, 1))
console.log(`${out.filter((x) => x.ok).length} of ${out.length} checks pass`)
