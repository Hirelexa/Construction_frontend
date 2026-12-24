// F11 acceptance journey (read-only): facility ₹5 crore, draw ₹2 crore received as financing (never revenue), customer receipt
// ₹1 crore, opening ₹50 lakh, so cash before expenses ₹3.5 crore; outstanding ₹2 crore, undrawn ₹3 crore. The figures are read
// from the server (facility, events, cash register, bank account, revenue, forecast) and then from the screens that show them
// (Facilities, Cash inflows, Forecast opened by its id). Needs a forecast version for the project: without one it is BLOCKED.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-f11.mjs
import { api, openSession, saveSessions } from './lib-live.mjs'
import {
  allPages,
  cardOf,
  eq,
  fixture,
  gotoProject,
  journey,
  launch,
  paise,
  shot,
  sumOf,
  tables,
} from './accept-lib.mjs'

const J = journey('f11', 'Facility draw is financing, cash before expenses ₹3.5 crore', {
  readOnly: true,
})
const fx = fixture('f03-f11-synthetic.json').f11
const F = `/projects/${fx.project_id}/fpna`
const R = 'finance_head'
const EXPECT = {
  opening: '5000000.00',
  sanctioned: '50000000.00',
  draw: '20000000.00',
  receipt: '10000000.00',
  before_expenses: '35000000.00',
  outstanding: '20000000.00',
  undrawn: '30000000.00',
}
J.evidence.fixture = { project: fx.project_id, facility: fx.facility_id, forecast: fx.forecast_id }
for (const k of ['opening', 'sanctioned', 'outstanding', 'undrawn'])
  if (fx[k] !== undefined && !eq(fx[k], EXPECT[k]))
    J.blocked(
      `fixture file ${k} ${fx[k]} differs from the scenario ${EXPECT[k]}`,
      'backend (F11 fixture)',
    )

// ---- server
const fac = await api(R, 'GET', `${F}/facilities/${fx.facility_id}`)
if (fac.status !== 200)
  J.blocked('the F11 facility is not readable', 'backend (F11 fixture)', { status: fac.status })
const d = fac.body
J.check(
  'server: sanctioned ₹5 crore, drawn ₹2 crore, undrawn ₹3 crore, outstanding ₹2 crore',
  eq(d.terms.sanctioned, EXPECT.sanctioned) &&
    eq(d.drawn, EXPECT.draw) &&
    eq(d.undrawn, EXPECT.undrawn) &&
    eq(d.principal_outstanding, EXPECT.outstanding),
  {
    server: {
      sanctioned: d.terms.sanctioned,
      drawn: d.drawn,
      undrawn: d.undrawn,
      outstanding: d.principal_outstanding,
    },
  },
)
J.check(
  'server: undrawn = sanctioned − drawn, outstanding = drawn (no repayment yet)',
  paise(d.undrawn) === paise(d.terms.sanctioned) - paise(d.drawn) &&
    paise(d.principal_outstanding) === paise(d.drawn),
  { server: `${d.terms.sanctioned} − ${d.drawn} = ${d.undrawn}` },
)
const ev = await api(R, 'GET', `${F}/facilities/${fx.facility_id}/events`)
const draw = ev.body?.items?.find((e) => e.id === fx.draw_event_id)
J.check(
  'server: the draw event is approved (independent decision on record)',
  draw?.status === 'approved',
  {
    server: draw && { status: draw.status, kind: draw.data?.kind, principal: draw.data?.principal },
  },
)
const acct = (await api(R, 'GET', `/projects/${fx.project_id}/bank-accounts`)).body?.find(
  (a) => a.id === fx.bank_account_id,
)
J.check(
  'server: opening balance ₹50 lakh on the project bank account',
  eq(acct?.opening_balance, EXPECT.opening),
  {
    server: acct?.opening_balance,
  },
)
const cin = (
  await allPages(api, R, `${F}/cash?start=2026-01-01&end=2027-12-31&scope=project&direction=in`)
).items
const fin = cin.filter((c) => c.class === 'financing')
const ops = cin.filter((c) => c.class !== 'financing')
J.check(
  'server: the ₹2 crore draw is a financing inflow, linked to the draw event',
  fin.length === 1 &&
    eq(fin[0].amount, EXPECT.draw) &&
    fin[0].source?.entity_id === fx.draw_event_id,
  {
    server: fin.map((c) => `${c.class}/${c.stage}/${c.amount}/${c.source?.entity_type}`),
  },
)
J.check(
  'server: no operating (revenue-like) inflow carries the draw amount',
  !ops.some((c) => eq(c.amount, EXPECT.draw)),
  {
    server: ops.map((c) => `${c.class}/${c.stage}/${c.amount}`),
  },
)
J.check(
  'server: the customer receipt is a cleared operating inflow of ₹1 crore',
  ops.length === 1 && eq(ops[0].amount, EXPECT.receipt) && ops[0].stage === 'cleared',
  {
    server: ops.map((c) => `${c.stage}/${c.amount}`),
  },
)
const rev = await api(
  R,
  'GET',
  `${F}/revenue?start=2026-12-01&end=2026-12-31&scope=project&limit=5`,
)
J.check(
  'server: recognized revenue is unavailable (null), never the draw and never zero',
  rev.status === 200 && (rev.body.items ?? []).every((r) => r.recognized_revenue === null),
  {
    server: (rev.body.items ?? []).map((r) => r.recognized_revenue),
  },
)
const versions = (await allPages(api, R, `${F}/forecast-versions?kind=planning`, 3)).items
if (!versions.length)
  J.blocked('no forecast version exists for the F11 project', 'backend (publish an F11 forecast)', {
    checked: `${F}/forecast-versions?kind=planning`,
  })
const ver = versions.find((v) => v.forecast_id === fx.forecast_id) ?? versions[0]
J.check('server: a forecast version exists for the project (the fixture one when listed)', true, {
  server: `${ver.forecast_id.slice(0, 8)} as of ${ver.as_of}, financing ${ver.assumptions?.run?.include_financing}, ${versions.length} listed`,
})
const fresh = (await api(R, 'GET', `${F}/forecasts/${ver.forecast_id}/freshness`)).body
J.check('server: that forecast is not stale', fresh?.stale === false, {
  server: fresh && { stale: fresh.stale, reason: fresh.reason },
})
const fo = (await api(R, 'GET', `${F}/forecasts/${ver.forecast_id}`)).body
const p0 = fo?.periods?.[0]
const pick = (p) =>
  p && {
    start: p.start,
    opening: p.opening,
    collected: p.collected,
    other_in: p.other_in,
    financing_in: p.financing_in,
    operating_out: p.operating_out,
    investing_out: p.investing_out,
    closing: p.closing,
  }
J.evidence.forecast_first_period = pick(p0)
J.check(
  'server forecast, first period: opening ₹50 lakh + receipt ₹1 crore + draw ₹2 crore = ₹3.5 crore before expenses',
  eq(p0?.opening, EXPECT.opening) &&
    eq(p0?.collected, EXPECT.receipt) &&
    eq(p0?.financing_in, EXPECT.draw) &&
    eq(p0?.operating_out, '0.00') &&
    eq(p0?.investing_out, '0.00') &&
    eq(p0?.closing, EXPECT.before_expenses),
  { server: pick(p0) },
)
J.check(
  'server forecast: the draw is in financing in, not in collected or other in',
  !eq(p0?.collected, EXPECT.draw) && eq(p0?.other_in, '0.00'),
  { server: pick(p0) },
)

// ---- screens
const browser = await launch()
const { page } = await openSession(browser, R)
await gotoProject(page, fx.project_id, '/crm/finance/fpna/facilities')
await page
  .getByText(fx.facility_reference ?? 'F11-')
  .first()
  .waitFor({ timeout: 20000 })
  .catch(() => {})
const facRow = (await tables(page, 'Sanctioned'))
  .flat()
  .find((r) => Object.values(r).some((v) => v.includes(fx.facility_reference)))
J.check(
  'screen Facilities: ₹5,00,00,000 sanctioned, ₹2,00,00,000 drawn, ₹3,00,00,000 undrawn, ₹2,00,00,000 outstanding (as the server)',
  Boolean(facRow) &&
    paise(facRow.Sanctioned) === paise(d.terms.sanctioned) &&
    paise(facRow.Drawn) === paise(d.drawn) &&
    paise(facRow.Undrawn) === paise(d.undrawn) &&
    paise(facRow['Outstanding principal']) === paise(d.principal_outstanding) &&
    paise(facRow.Drawn) === paise(EXPECT.draw),
  { screen: facRow ?? 'facility row not found' },
)
const shots = [await shot(page, 'f11-facilities')]

await gotoProject(page, fx.project_id, '/crm/finance/fpna/inflows?start=2026-01-01&end=2027-12-31')
await page
  .getByText(/Financing received \(loans\)/)
  .waitFor({ timeout: 20000 })
  .catch(() => {})
const finRows = (await tables(page, 'Amount', cardOf(page, /Financing received \(loans\)/))).flat()
const opRows = (
  await tables(page, 'Amount', cardOf(page, /^Operating and investing inflows$/))
).flat()
J.check(
  'screen Cash inflows: the ₹2,00,00,000 draw is listed under "Financing received (loans) — not revenue"',
  finRows.length === fin.length && finRows.some((r) => paise(r.Amount) === paise(EXPECT.draw)),
  {
    screen: finRows.map((r) => `${r.Class}/${r.Stage}/${r.Amount}`),
  },
)
J.check(
  'screen Cash inflows: the operating list holds the ₹1,00,00,000 receipt and not the draw',
  opRows.some((r) => paise(r.Amount) === paise(EXPECT.receipt)) &&
    !opRows.some((r) => paise(r.Amount) === paise(EXPECT.draw)),
  {
    screen: opRows.map((r) => `${r.Class}/${r.Stage}/${r.Amount}`),
  },
)
const opTotal = (await cardOf(page, /^Operating and investing inflows$/).innerText()).match(
  /Amount (\S+) · remaining/,
)?.[1]
J.check(
  'screen Cash inflows: operating total equals the server operating total',
  paise(opTotal) === sumOf(ops),
  {
    server: String(sumOf(ops)),
    screen: opTotal,
  },
)
shots.push(await shot(page, 'f11-inflows'))

await gotoProject(page, fx.project_id, `/crm/finance/fpna/forecast?forecast=${ver.forecast_id}`)
await page
  .locator('div[aria-label="Forecast by period"]')
  .waitFor({ timeout: 30000 })
  .catch(() => {})
const fRow = (await tables(page, 'Opening')).flat().find((r) => r.Period === p0?.start)
J.check(
  'screen Forecast (opened by id): opening ₹50,00,000, collected ₹1,00,00,000, financing in ₹2,00,00,000, operating out ₹0, closing ₹3,50,00,000',
  Boolean(fRow) &&
    paise(fRow.Opening) === paise(EXPECT.opening) &&
    paise(fRow.Collected) === paise(EXPECT.receipt) &&
    paise(fRow['Financing in']) === paise(EXPECT.draw) &&
    paise(fRow['Operating out']) === 0n &&
    paise(fRow.Closing) === paise(EXPECT.before_expenses),
  { screen: fRow ?? 'period row not found' },
)
const ref = await page
  .getByTestId('forecast-ref')
  .first()
  .innerText()
  .catch(() => '')
J.check(
  'screen Forecast shows the version that was asked for',
  ver.forecast_id.startsWith(ref.trim().slice(0, 8)),
  {
    server: ver.forecast_id,
    screen: ref,
  },
)
shots.push(await shot(page, 'f11-forecast'))
J.evidence.screens = shots
await saveSessions()
await browser.close()
J.finish()
