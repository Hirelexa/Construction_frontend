// F11 on the backend's fixture project: opening ₹50 lakh, facility ₹5 crore, cleared draw ₹2 crore (financing, never revenue), cleared
// customer receipt ₹1 crore. Read-only: figures are compared with the server's own records and the screens that show them.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-f11-live.mjs
import fs from 'node:fs'
import { api } from './lib-live.mjs'
const fx = JSON.parse(
  fs.readFileSync(
    process.env.F11_FIXTURE ?? '../Implementation_References/RC4_runtime/f03-f11-synthetic.json',
    'utf8',
  ),
).f11
const F = `/projects/${fx.project_id}/fpna`
const res = []
const rec = (n, ok, note = '') => (res.push(ok), console.log(ok ? 'PASS' : 'FAIL', n, note))
const num = (s) => Number(s ?? 'NaN')
const fac = await api('finance_head', 'GET', `${F}/facilities/${fx.facility_id}`)
rec('the facility is readable', fac.status === 200, `${fac.status}`)
const d = fac.body
rec(
  'sanctioned ₹5 crore, drawn ₹2 crore, undrawn ₹3 crore, outstanding ₹2 crore',
  d.terms.sanctioned === fx.sanctioned &&
    d.drawn === fx.cleared_draw &&
    d.undrawn === fx.undrawn &&
    d.principal_outstanding === fx.outstanding,
  `${d.drawn}/${d.undrawn}/${d.principal_outstanding}`,
)
const ev = await api('finance_head', 'GET', `${F}/facilities/${fx.facility_id}/events`)
rec(
  'the draw event is approved (independent decision on record)',
  ev.body.items.some((e) => e.id === fx.draw_event_id && e.status === 'approved'),
)
const cash = await api(
  'finance_head',
  'GET',
  `${F}/cash?start=2026-01-01&end=2027-12-31&scope=project&direction=in&limit=100`,
)
const rows = cash.body.items
const fin = rows.filter((c) => c.class === 'financing' && c.direction === 'in')
rec(
  'the draw is financing, not revenue (its cash stage is reported, not assumed: the fixture calls it cleared, the register may say recorded until the bank statement is matched)',
  fin.some((c) => c.amount === fx.cleared_draw),
  fin.map((c) => `${c.amount}/${c.stage}`).join(' '),
)
const rec1 = rows.filter(
  (c) => c.direction === 'in' && c.class === 'operating' && c.stage === 'cleared',
)
rec(
  'the customer receipt is a cleared operating inflow of ₹1 crore',
  rec1.some((c) => c.amount === fx.cleared_customer_receipt),
  rec1.map((c) => c.amount).join(' '),
)
const rev = await api(
  'finance_head',
  'GET',
  `${F}/revenue?start=2026-12-01&end=2026-12-31&scope=project&limit=5`,
)
rec(
  'recognized revenue is unavailable (null), never zero',
  rev.body.items?.every((r) => r.recognized_revenue === null),
  JSON.stringify(rev.body.items?.[0]?.coverage?.find((c) => c.source === 'recognized_revenue')),
)
const classified = await api(
  'finance_head',
  'GET',
  `${F}/cash-classified?start=2026-01-01&end=2027-12-31&scope=project&classification=financing&limit=50`,
)
rec(
  'the classification view lists the draw as financing',
  classified.body.items?.some((c) => c.amount === fx.cleared_draw),
  `${classified.body.items?.length} financing lines`,
)
console.log(`${res.filter(Boolean).length}/${res.length}`)
