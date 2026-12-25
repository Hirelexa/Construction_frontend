// F14 acceptance journey (read-only): the forecast with financing and the forecast without new borrowing differ by exactly the
// new loan. Fixture (f14-synthetic.json): opening ₹50 lakh, collections ₹1 crore, other receipts ₹5 lakh, new borrowing ₹50 lakh,
// outflows ₹1.2 crore, all due 2027-01-10. Closing with financing ₹85 lakh, without new borrowing ₹35 lakh, difference ₹50 lakh.
// Both saved forecasts are read from the server and opened by id on the Forecast screen; every cell on screen is compared with
// the server, and every rupee of difference between the two is attributed to the financing-in column. Nothing is run or saved.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-f14.mjs
import { api, openSession, saveSessions } from './lib-live.mjs'
import {
  eq,
  fixture,
  gotoProject,
  journey,
  launch,
  paise,
  rupees,
  shot,
  tables,
} from './accept-lib.mjs'

const J = journey('f14', 'With financing vs without new borrowing: exactly the new loan', {
  readOnly: true,
})
const fx = fixture('f14-synthetic.json')
const F = `/projects/${fx.project_id}/fpna`
const R = 'finance_head'
const LOAN = paise(fx.new_borrowing ?? '5000000.00')
const COLS = {
  opening: 'Opening',
  collected: 'Collected',
  other_in: 'Other in',
  financing_in: 'Financing in',
  operating_out: 'Operating out',
  investing_out: 'Investing out',
  principal: 'Principal',
  interest: 'Interest',
  fees: 'Fees',
  closing: 'Closing',
  restricted: 'Restricted',
  available: 'Available',
  gap: 'Gap',
}
J.evidence.fixture = fx
for (const [k, v] of [
  ['opening', '5000000.00'],
  ['collections', '10000000.00'],
  ['other_receipts', '500000.00'],
  ['new_borrowing', '5000000.00'],
  ['outflows', '12000000.00'],
  ['closing_with_financing', '8500000.00'],
  ['closing_without_new_borrowing', '3500000.00'],
])
  if (!eq(fx[k], v))
    J.blocked(`f14 fixture ${k} is ${fx[k]}, the scenario says ${v}`, 'backend (F14 fixture)')

// ---- server
const read = async (id) => (await api(R, 'GET', `${F}/forecasts/${id}`)).body
const W = await read(fx.forecast_with_financing_id)
const N = await read(fx.forecast_without_new_borrowing_id)
if (!W?.periods || !N?.periods)
  J.blocked('one of the two F14 forecasts is not readable', 'backend (F14 fixture)', {
    with: Boolean(W?.periods),
    without: Boolean(N?.periods),
  })
J.check(
  'server: the "with" run includes financing and the "without" run does not',
  W.data.include_financing === true && N.data.include_financing === false,
  { server: `${W.data.include_financing}/${N.data.include_financing}` },
)
const same = ['scope', 'as_of', 'start', 'months', 'grain', 'opening_source_id', 'reserve'].filter(
  (k) => W.data[k] !== N.data[k],
)
J.check(
  'server: the two runs differ only in include_financing (same start, cutoff, months, opening source, reserve)',
  same.length === 0,
  {
    differs: same,
  },
)
const jan = (x) => x.periods.find((p) => p.start === fx.movements_due_on.slice(0, 8) + '01')
const wj = jan(W)
const nj = jan(N)
J.check(
  'server, January with financing: ₹50 lakh + ₹1 crore + ₹5 lakh + ₹50 lakh − ₹1.2 crore = ₹85 lakh',
  eq(wj?.opening, fx.opening) &&
    eq(wj?.collected, fx.collections) &&
    eq(wj?.other_in, fx.other_receipts) &&
    eq(wj?.financing_in, fx.new_borrowing) &&
    eq(wj?.operating_out, fx.outflows) &&
    eq(wj?.closing, fx.closing_with_financing),
  { server: wj },
)
J.check(
  'server, January without new borrowing: financing in ₹0, closing ₹35 lakh',
  eq(nj?.opening, fx.opening) &&
    eq(nj?.financing_in, '0.00') &&
    eq(nj?.closing, fx.closing_without_new_borrowing),
  { server: nj },
)
// attribute every rupee of difference, period by period
const attribution = []
let cumLoan = 0n
let unexplained = 0n
for (const pw of W.periods) {
  const pn = N.periods.find((p) => p.start === pw.start)
  const d = Object.fromEntries(Object.keys(COLS).map((k) => [k, paise(pw[k]) - paise(pn?.[k])]))
  cumLoan += d.financing_in
  // only financing in may differ; closing and available move by the cumulative loan, opening by the loan carried in
  const expectOpening = cumLoan - d.financing_in
  const residue = {
    opening: d.opening - expectOpening,
    closing: d.closing - cumLoan,
    available: d.available - cumLoan,
    ...Object.fromEntries(
      [
        'collected',
        'other_in',
        'operating_out',
        'investing_out',
        'principal',
        'interest',
        'fees',
        'restricted',
      ].map((k) => [k, d[k]]),
    ),
  }
  const left = Object.entries(residue).filter(([, v]) => v !== 0n)
  for (const [, v] of left) unexplained += v < 0n ? -v : v
  attribution.push({
    period: pw.start,
    financing_in_difference: rupees(d.financing_in),
    closing_difference: rupees(d.closing),
    unexplained: Object.fromEntries(left.map(([k, v]) => [k, rupees(v)])),
  })
}
J.evidence.attribution = attribution
J.check(
  'server: the total financing-in difference is exactly the new loan (₹50 lakh)',
  cumLoan === LOAN,
  {
    server: rupees(cumLoan),
  },
)
J.check(
  'server: closing differs by exactly ₹50 lakh from January on (₹85 lakh − ₹35 lakh)',
  paise(wj?.closing) - paise(nj?.closing) === LOAN &&
    W.periods
      .filter((p) => p.start > wj.start)
      .every(
        (p) =>
          paise(p.closing) - paise(N.periods.find((q) => q.start === p.start)?.closing) === LOAN,
      ),
  {
    server: attribution.map((a) => `${a.period} ${a.closing_difference}`),
  },
)
J.check(
  'server: no unexplained difference in any other column or period (₹0 residue)',
  unexplained === 0n,
  {
    unexplained: rupees(unexplained),
    attribution,
  },
)
const cmp = await api(
  R,
  'GET',
  `${F}/forecast-versions/compare?left=${fx.forecast_with_financing_id}&right=${fx.forecast_without_new_borrowing_id}`,
)
J.evidence.server_comparison =
  cmp.status === 200
    ? {
        same_cutoff: cmp.body.same_cutoff,
        same_scenario: cmp.body.same_scenario,
        identical: cmp.body.identical,
        differences: cmp.body.differences,
      }
    : { status: cmp.status }
J.check(
  'server comparison: not identical, same cutoff and scenario',
  cmp.status === 200 &&
    cmp.body.identical === false &&
    cmp.body.same_cutoff === true &&
    cmp.body.same_scenario === true,
  { server: J.evidence.server_comparison },
)

// ---- screens: each saved forecast opened by its id; every cell compared with the server
const browser = await launch()
const { page } = await openSession(browser, R)
const onScreen = {}
for (const [label, f] of [
  ['with', W],
  ['without', N],
]) {
  await gotoProject(page, fx.project_id, `/crm/finance/fpna/forecast?forecast=${f.id}`)
  await page
    .locator('div[aria-label="Forecast by period"]')
    .waitFor({ timeout: 30000 })
    .catch(() => {})
  await page.waitForTimeout(1000)
  const ref = (
    await page
      .getByTestId('forecast-ref')
      .first()
      .innerText()
      .catch(() => '')
  ).trim()
  const rows = (
    await tables(page, 'Opening', page.locator('div[aria-label="Forecast by period"]'))
  ).flat()
  onScreen[label] = rows
  const bad = []
  for (const p of f.periods) {
    const r = rows.find((x) => x.Period === p.start)
    if (!r) bad.push(`${p.start} missing`)
    else
      for (const [k, h] of Object.entries(COLS))
        if (paise(r[h]) !== paise(p[k])) bad.push(`${p.start} ${h}: screen ${r[h]}, server ${p[k]}`)
  }
  J.check(
    `screen Forecast "${label}" (opened by id ${f.id.slice(0, 8)}): every period and column equals the server`,
    f.id.startsWith(ref.slice(0, 8)) &&
      ref.length >= 8 &&
      rows.length === f.periods.length &&
      bad.length === 0,
    {
      screen_ref: ref,
      differs: bad,
    },
  )
  await shot(page, `f14-${label}-financing`)
}
const sj = (label) => onScreen[label]?.find((r) => r.Period === wj.start)
J.check(
  'screen: January closing ₹85,00,000 with financing and ₹35,00,000 without; the difference ₹50,00,000 is the financing-in column',
  paise(sj('with')?.Closing) === paise(fx.closing_with_financing) &&
    paise(sj('without')?.Closing) === paise(fx.closing_without_new_borrowing) &&
    paise(sj('with')?.Closing) - paise(sj('without')?.Closing) === LOAN &&
    paise(sj('with')?.['Financing in']) - paise(sj('without')?.['Financing in']) === LOAN,
  { screen: { with: sj('with'), without: sj('without') } },
)
await saveSessions()
await browser.close()
J.finish()
