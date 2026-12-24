// F03 acceptance journey: ₹2,00,000 eligible unused budget carried from April to May through the browser, with an independent
// approver. Scenario: April line consumed ₹7,00,000 (of which ₹1,00,000 unpaid), open commitments ₹1,00,000, cleared cash
// ₹6,00,000, transferable ₹2,00,000; carry ₹2,00,000 April -> May; May revised ₹12,00,000; annual authority unchanged; no cash entry.
//
// Fixture ids are read from f03-f11-synthetic.json at run time. The journey refuses to act (BLOCKED, exit 2) unless the server's
// starting figures for the carry line are exactly the documented ones: a fixture consumed by earlier runs is never used.
// Without --execute it only runs the preflight and the screen reads (nothing is created).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-f03.mjs [--execute]
import { api, openSession, saveSessions } from './lib-live.mjs'
import {
  EXECUTE,
  allPages,
  eq,
  fixture,
  gotoProject,
  inr,
  journey,
  launch,
  paise,
  rupees,
  shot,
  tables,
} from './accept-lib.mjs'

const J = journey('f03', 'Eligible unused budget carried forward (₹2 lakh)')
const fx = fixture('f03-f11-synthetic.json').f03
const F = `/projects/${fx.project_id}/fpna`
const MAKER = 'accounts_maker_2'
const CHECKER = 'finance_head'
const LINE = fx.lines?.carry_forward
const APR = fx.month ?? '2026-04'
const MAY = fx.next_month ?? '2026-05'
const FY_END = '2027-03-31'
const TAG = `F03ACC-${Date.now().toString(36).slice(-5)}`
J.evidence.fixture = { project: fx.project_id, plan: fx.plan_id, line: LINE, tag: TAG }

// The documented starting figures (scenario) for the carry line.
const START = {
  [APR]: {
    baseline: '1000000.00',
    adjustment: '0.00',
    revised: '1000000.00',
    consumed: '700000.00',
    unpaid_in_consumed: '100000.00',
    open_commitments: '100000.00',
    cleared_cash: '600000.00',
    transferable: '200000.00',
  },
  [MAY]: { baseline: '1000000.00', adjustment: '0.00', revised: '1000000.00' },
}
const AFTER = {
  [APR]: {
    adjustment: '-200000.00',
    revised: '800000.00',
    consumed: '700000.00',
    unpaid_in_consumed: '100000.00',
    open_commitments: '100000.00',
    cleared_cash: '600000.00',
    transferable: '0.00',
  },
  [MAY]: { adjustment: '200000.00', revised: '1200000.00' },
}

// ---- server reads
const useRows = async () => {
  const r = await allPages(
    api,
    CHECKER,
    `${F}/utilization?start=${fx.fiscal_start ?? '2026-04-01'}&end=${FY_END}&scope=project&plan_id=${fx.plan_id}`,
  )
  return r.items.filter((x) => x.line_key === LINE)
}
const cellOf = (rows, m) => rows.find((x) => x.month === m)
const pick = (row, keys) => Object.fromEntries(keys.map((k) => [k, row?.[k] ?? null]))
const cashSnap = async () => {
  const s = {}
  for (const d of ['in', 'out']) {
    const r = await allPages(
      api,
      CHECKER,
      `${F}/cash?start=${fx.fiscal_start ?? '2026-04-01'}&end=${FY_END}&scope=project&direction=${d}`,
    )
    s[d] = r.items.map((c) => `${c.id}:${c.stage}:${c.amount}`).sort()
  }
  return s
}
const recon = async () =>
  (await api(CHECKER, 'GET', `${F}/budgets/${fx.plan_id}/annual-reconciliation`)).body

// ---- 0 preflight: the fixture must be in its documented starting state
if (!fx.project_id || !fx.plan_id || !LINE)
  J.blocked('f03 fixture ids missing from f03-f11-synthetic.json', 'backend (F03 reseed)')
const plan = await api(CHECKER, 'GET', `${F}/budgets/${fx.plan_id}`)
if (plan.status !== 200 || plan.body?.status !== 'active')
  J.blocked('the F03 plan is not readable or not active', 'backend (F03 reseed)', {
    status: plan.status,
    plan_status: plan.body?.status,
  })
let rows = await useRows()
const mismatches = []
for (const [m, want] of Object.entries(START))
  for (const [k, v] of Object.entries(want)) {
    const got = cellOf(rows, m)?.[k]
    if (!eq(got, v)) mismatches.push(`${m} ${k}: server ${got ?? 'missing'}, documented ${v}`)
  }
for (const [k, v] of [
  ['line_1_consumed', START[APR].consumed],
  ['line_1_committed', START[APR].open_commitments],
  ['line_1_cleared', START[APR].cleared_cash],
  ['line_1_transferable', START[APR].transferable],
])
  if (fx[k] !== undefined && !eq(fx[k], v))
    mismatches.push(`fixture file ${k} ${fx[k]} differs from the scenario ${v}`)
const rc0 = await recon()
const pendingApr = rc0?.months?.find((x) => x.month === APR)?.pending_adjustments
if (pendingApr && !eq(pendingApr, '0.00'))
  mismatches.push(`${APR} has pending adjustments ${pendingApr}`)
J.evidence.start = {
  [APR]: cellOf(rows, APR) && pick(cellOf(rows, APR), Object.keys(START[APR])),
  [MAY]: cellOf(rows, MAY) && pick(cellOf(rows, MAY), Object.keys(START[MAY])),
  annual:
    rc0 && pick(rc0, ['original_total', 'revised_total', 'adjustments_net', 'annual_unchanged']),
}
// ACCEPT_PROBE=1 (read-only only) keeps going past a mismatch to validate the screen reads, then still ends BLOCKED.
const PROBE = !EXECUTE && process.env.ACCEPT_PROBE === '1'
const blockF03 = () =>
  J.blocked(
    'the F03 fixture is not in its documented starting state (consumed by earlier runs or not reseeded)',
    'backend (F03 reseed)',
    { mismatches },
  )
if (mismatches.length && !PROBE) blockF03()
if (!mismatches.length)
  J.check('preflight: the carry line is in its documented starting state', true, {
    server: J.evidence.start[APR],
  })
const srvApr = cellOf(rows, APR)
const srvMay = cellOf(rows, MAY)
const cash0 = await cashSnap()
J.evidence.cash_before = { in: cash0.in.length, out: cash0.out.length }

// ---- 1 the screens before (maker)
const browser = await launch()
const M = await openSession(browser, MAKER)
M.page.on('dialog', (d) => d.accept())
// the movement builder panel (other panels on the page have their own Amount and Reason fields)
const builder = (page) =>
  page
    .locator('h2')
    .filter({ hasText: /^Carry-forward and redistribution$/ })
    .locator('xpath=../..')
const openCarry = async (page) => {
  await gotoProject(page, fx.project_id, '/crm/finance/fpna/carry')
  await page.getByLabel('Active budget').selectOption(fx.plan_id)
  await builder(page).getByLabel('Kind of movement').waitFor({ timeout: 20000 })
  await page.waitForTimeout(1200)
}
await openCarry(M.page)
const opt = await builder(M.page)
  .getByLabel('Take from')
  .locator(`option[value="${LINE}|${APR}"]`)
  .innerText()
  .catch(() => '')
const lineLabel = opt.split(' · ').slice(0, 2).join(' · ')
J.check(
  'Carry screen offers the April carry line with the server transferable (₹2,00,000 in the scenario)',
  opt.includes(`(transferable ${inr(paise(srvApr?.transferable))})`),
  { server: srvApr?.transferable, screen: opt },
)
// over the transferable amount: the screen refuses before anything reaches the server
await builder(M.page).getByLabel('Kind of movement').selectOption('carry_next')
await builder(M.page).getByLabel('Take from').selectOption(`${LINE}|${APR}`)
await builder(M.page).getByLabel('Amount (₹)').fill('200001.00')
await M.page.waitForTimeout(400)
const overText = await M.page.locator('main').innerText()
J.check(
  'carrying ₹2,00,001 is refused on screen (only ₹2,00,000 transferable) and cannot be previewed',
  overText.includes(
    `Only ${rupees(paise(srvApr?.transferable))} is transferable from that month`,
  ) && (await builder(M.page).getByRole('button', { name: 'Preview on the server' }).isDisabled()),
  { screen: overText.match(/Only [^.]*\.\d\d is transferable[^.]*\./)?.[0] ?? 'no refusal shown' },
)
await builder(M.page).getByLabel('Amount (₹)').fill('')

const readUse = async (page) => {
  await gotoProject(
    page,
    fx.project_id,
    `/crm/finance/fpna/utilization?start=${fx.fiscal_start ?? '2026-04-01'}&end=${MAY}-31`,
  )
  await page.getByText(/Unused budget by line/).waitFor({ timeout: 20000 })
  const t = (await tables(page, 'Transferable')).flat()
  const find = (m) => t.filter((r) => r.Line === lineLabel && r.Month === m)
  return { apr: find('Apr 2026'), may: find('May 2026') }
}
const screenMatches = (scr, srv, keys) => {
  const map = {
    revised: 'Revised',
    consumed: 'Consumed',
    unpaid_in_consumed: 'of which unpaid',
    open_commitments: 'Open commitments',
    cleared_cash: 'Cleared cash',
    transferable: 'Transferable',
    adjustment: 'Approved movements',
    baseline: 'Baseline',
  }
  const diff = keys.filter(
    (k) => paise(scr?.[map[k]]?.replace(/^Overrun\s*/, '')) !== paise(srv[k]),
  )
  return { ok: Boolean(scr) && diff.length === 0, diff }
}
const s0 = await readUse(M.page)
J.check(
  'the carry line appears exactly once per month on Budget utilisation',
  s0.apr.length === 1 && s0.may.length === 1,
  {
    line: lineLabel,
    rows: `${s0.apr.length}/${s0.may.length}`,
  },
)
{
  // the screen is compared with the server; the preflight has already held the server to the documented figures
  const r = screenMatches(s0.apr[0], srvApr ?? {}, Object.keys(START[APR]))
  J.check(
    'screen before = server: April revised, consumed (₹7,00,000), unpaid (₹1,00,000), commitments (₹1,00,000), cleared (₹6,00,000), transferable (₹2,00,000)',
    r.ok,
    { server: srvApr && pick(srvApr, Object.keys(START[APR])), screen: s0.apr[0], differs: r.diff },
  )
  const r2 = screenMatches(s0.may[0], srvMay ?? {}, Object.keys(START[MAY]))
  J.check('screen before = server: May revised (₹10,00,000)', r2.ok, {
    server: srvMay?.revised,
    screen: s0.may[0],
    differs: r2.diff,
  })
}
J.evidence.screens = [await shot(M.page, 'f03-utilisation-before')]

if (!EXECUTE) {
  await saveSessions()
  await browser.close()
  if (mismatches.length) blockF03()
  J.finish('read-only: run with --execute to carry')
}

// ---- 2 the server refuses more than the transferable amount (preview only, nothing is saved)
const leg = (m, d) => ({
  plan_id: fx.plan_id,
  line_key: LINE,
  month: m,
  delta: d,
  expected_version: plan.body.version,
})
const over = await api(MAKER, 'POST', `${F}/adjustments/preview`, {
  kind: 'carry_next',
  reason: `${TAG} over`,
  legs: [leg(APR, '-200001.00'), leg(MAY, '200001.00')],
  reserve_delta: '0.00',
  authority_delta: '0.00',
})
J.check(
  'the server refuses a ₹2,00,001 carry preview',
  over.status >= 400 || over.body?.valid === false,
  {
    server: `status ${over.status}`,
  },
)

// ---- 3 the maker carries ₹2,00,000 through the Carry screen
await openCarry(M.page)
await builder(M.page).getByLabel('Kind of movement').selectOption('carry_next')
await builder(M.page).getByLabel('Take from').selectOption(`${LINE}|${APR}`)
await builder(M.page).getByLabel('Amount (₹)').fill('200000.00')
await builder(M.page).getByLabel('Reason').fill(`${TAG} carry unused April budget to May`)
await builder(M.page).getByRole('button', { name: 'Preview on the server' }).click()
await M.page.getByText('Preview matches what you entered').waitFor({ timeout: 30000 })
const pv = (await tables(M.page, 'Revised after')).flat()
const pvA = pv.find((r) => r.Month === 'Apr 2026')
const pvM = pv.find((r) => r.Month === 'May 2026')
J.check(
  'preview on screen: April ₹10,00,000 -> ₹8,00,000, May ₹10,00,000 -> ₹12,00,000',
  paise(pvA?.['Revised before']) === 100000000n &&
    paise(pvA?.['Revised after']) === 80000000n &&
    paise(pvM?.['Revised before']) === 100000000n &&
    paise(pvM?.['Revised after']) === 120000000n,
  { screen: pv },
)
await builder(M.page).getByRole('button', { name: 'Save as draft' }).click()
await M.page.getByText(/Saved as a draft/).waitFor({ timeout: 30000 })
const mine = (await allPages(api, MAKER, `${F}/adjustments?plan_id=${fx.plan_id}`, 5)).items.filter(
  (a) => a.data?.reason?.startsWith(TAG),
)
const adj = mine[0]
J.check(
  'the draft is on the server with legs -₹2,00,000 April and +₹2,00,000 May',
  mine.length === 1 &&
    adj.status === 'draft' &&
    adj.data.legs.some((l) => l.month === APR && eq(l.delta, '-200000.00')) &&
    adj.data.legs.some((l) => l.month === MAY && eq(l.delta, '200000.00')),
  {
    server: adj && {
      id: adj.id,
      status: adj.status,
      legs: adj.data.legs.map((l) => `${l.month} ${l.delta}`),
    },
  },
)
if (!adj) {
  await browser.close()
  J.finish('no draft found')
}
rows = await useRows()
J.check(
  'a draft changes nothing: April revised still ₹10,00,000',
  eq(cellOf(rows, APR)?.revised, '1000000.00'),
  {
    server: cellOf(rows, APR)?.revised,
  },
)
await shot(M.page, 'f03-carry-draft')

// submit from the Movements list
const decideOnScreen = async (page, button, reason) => {
  const row = page.locator('tr', { hasText: TAG }).first()
  await row.waitFor({ timeout: 20000 })
  await row.getByRole('button', { name: button }).click()
  const d = page.getByRole('dialog')
  await d.getByRole('textbox').fill(reason)
  await d.getByRole('button', { name: 'Confirm' }).click()
  await d.waitFor({ state: 'hidden', timeout: 30000 })
  await page.waitForTimeout(1500)
}
await openCarry(M.page)
await decideOnScreen(M.page, /^Submit/, 'Submit the April carry for approval')
const a1 = (await api(MAKER, 'GET', `${F}/adjustments/${adj.id}`)).body
J.check('submitted by the maker', a1.status === 'submitted' || a1.status === 'pending', {
  server: a1.status,
})
await openCarry(M.page)
const makerRow = M.page.locator('tr', { hasText: TAG }).first()
J.check(
  'the maker is not offered Approve on their own movement (screen) and the server does not list it',
  (await makerRow.getByRole('button', { name: /^Approve/ }).count()) === 0 &&
    !a1.actions?.includes('approve'),
  { server_actions: a1.actions },
)

// ---- 4 an independent approver approves on screen
const C = await openSession(browser, CHECKER)
C.page.on('dialog', (d) => d.accept())
await openCarry(C.page)
await decideOnScreen(C.page, /^Approve/, 'Approved: unused April budget carried to May')
const a2 = (await api(CHECKER, 'GET', `${F}/adjustments/${adj.id}`)).body
J.check(
  'approved by the Finance Head and applied once',
  a2.status === 'approved' && Boolean(a2.effective_at),
  {
    server: `${a2.status} ${a2.effective_at ?? 'not applied'}`,
  },
)
await shot(C.page, 'f03-carry-approved')

// ---- 5 the server after
rows = await useRows()
for (const [m, want] of Object.entries(AFTER)) {
  const got = pick(cellOf(rows, m), Object.keys(want))
  const bad = Object.keys(want).filter((k) => !eq(got[k], want[k]))
  J.check(
    `server after: ${m} ${Object.entries(want)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}`,
    bad.length === 0,
    {
      server: got,
      differs: bad,
    },
  )
}
const rc1 = await recon()
J.check(
  'annual authority unchanged by the carry (revised total and original total)',
  eq(rc1.revised_total, rc0.revised_total) && eq(rc1.original_total, rc0.original_total),
  {
    server: `${rc0.revised_total} -> ${rc1.revised_total}; annual_unchanged ${rc1.annual_unchanged}`,
  },
)
const cash1 = await cashSnap()
const added = ['in', 'out'].flatMap((d) =>
  cash1[d].filter((x) => !cash0[d].includes(x)).map((x) => `${d} ${x}`),
)
const gone = ['in', 'out'].flatMap((d) =>
  cash0[d].filter((x) => !cash1[d].includes(x)).map((x) => `${d} ${x}`),
)
J.check(
  'no cash entry is created, changed or removed by the carry',
  added.length === 0 && gone.length === 0,
  {
    added,
    removed: gone,
  },
)

// ---- 6 the screen after
const s1 = await readUse(C.page)
{
  const r = screenMatches(s1.apr[0], AFTER[APR], Object.keys(AFTER[APR]))
  J.check('screen after: April revised ₹8,00,000, transferable ₹0, consumption unchanged', r.ok, {
    screen: s1.apr[0],
    differs: r.diff,
  })
  const r2 = screenMatches(s1.may[0], AFTER[MAY], Object.keys(AFTER[MAY]))
  J.check('screen after: May revised ₹12,00,000 with +₹2,00,000 approved movement', r2.ok, {
    screen: s1.may[0],
    differs: r2.diff,
  })
}
J.evidence.after = {
  [APR]: pick(cellOf(rows, APR), Object.keys(AFTER[APR])),
  [MAY]: pick(cellOf(rows, MAY), Object.keys(AFTER[MAY])),
  annual: pick(rc1, ['original_total', 'revised_total', 'adjustments_net', 'annual_unchanged']),
  carried: rupees(200000_00n),
  adjustment_id: adj.id,
}
J.evidence.screens.push(await shot(C.page, 'f03-utilisation-after'))
await saveSessions()
await browser.close()
J.finish()
