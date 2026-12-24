// F24 acceptance journey: the eight-month workbook (customer collections Nov 2026 to Jun 2027) and automatic refresh without
// pressing Run. First the refresh machinery is checked on the server: the freshness of the newest historical snapshot and of the
// newest rolling forecast, and the state, attempts and error of their refresh jobs. If a refresh job carries an error, or a queued
// job is not picked up by a worker within F24_WORKER_WAIT seconds (default 45), the journey stops with BLOCKED and the job error;
// it never waits the full refresh window on a broken worker.
// With --execute (after the backend fix) a viewer keeps the Forecast screen open and never presses Run; another person records a
// synthetic expense through the API; the server must make a new automatic historical snapshot that equals the workbook in 8 of 8
// months, and the open screen must pick up a new forecast by itself (no POST forecasts/run from the page).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-f24.mjs [--execute]
import { api, openSession, saveSessions } from './lib-live.mjs'
import {
  EXECUTE,
  allPages,
  gotoProject,
  journey,
  launch,
  paise,
  rupees,
  shot,
  tables,
} from './accept-lib.mjs'

const J = journey('f24', 'Eight-month workbook and automatic refresh without Run')
const WB = process.env.F24_PROJECT ?? '2383ab15-faba-45f8-820b-8b8d328bddd8'
const F = `/projects/${WB}/fpna`
const R = 'accounts_checker' // watcher and reader
const ACTOR = 'pm' // records the synthetic source change
const WAIT = Number(process.env.F24_WAIT ?? 420) * 1000
const WORKER_WAIT = Number(process.env.F24_WORKER_WAIT ?? 45) * 1000
const PROBE = !EXECUTE && process.env.ACCEPT_PROBE === '1'
const WORKBOOK = {
  '2026-11': '5252075.00',
  '2026-12': '10009925.00',
  '2027-01': '22806462.50',
  '2027-02': '24907450.00',
  '2027-03': '28319512.50',
  '2027-04': '32442625.00',
  '2027-05': '22079475.00',
  '2027-06': '17865025.00',
}
const months = async (id) => {
  const r = await api(R, 'GET', `${F}/forecasts/${id}`)
  return r.status === 200
    ? Object.fromEntries(r.body.periods.map((x) => [x.start.slice(0, 7), x.collected]))
    : null
}
const vsWorkbook = (m) =>
  Object.keys(WORKBOOK).map((k) => ({
    month: k,
    expected: WORKBOOK[k],
    actual: m?.[k] ?? null,
    variance: m?.[k] ? rupees(paise(m[k]) - paise(WORKBOOK[k])) : null,
  }))
const exact = (m) => Object.keys(WORKBOOK).filter((k) => m?.[k] === WORKBOOK[k]).length
const isHistorical = (v) =>
  v.as_of === '2026-11-01' &&
  v.assumptions?.run?.start === '2026-11-01' &&
  v.assumptions?.run?.include_financing === true &&
  v.pinned
const freshOf = async (id) => (await api(R, 'GET', `${F}/forecasts/${id}/freshness`)).body
const jobOf = (f) =>
  f?.refresh && {
    id: f.refresh.id,
    state: f.refresh.state,
    attempts: f.refresh.attempts,
    error: f.refresh.error,
  }

// ---- 0 the reference and the refresh machinery (server)
const list0 = (await allPages(api, R, `${F}/forecast-versions?kind=planning`, 5)).items
const hist0 = list0.filter(isHistorical)
const reference = hist0.filter((v) => v.trigger !== 'automatic').at(-1) ?? hist0.at(-1)
if (!reference)
  J.blocked(
    'no historical reference snapshot (as of 2026-11-01, financing, pinned)',
    'backend (F24 fixture)',
  )
const refMonths = await months(reference.forecast_id)
J.evidence.reference = {
  id: reference.forecast_id,
  trigger: reference.trigger,
  months: vsWorkbook(refMonths),
}
J.check(
  'server: the reference snapshot equals the workbook in 8 of 8 months',
  exact(refMonths) === 8,
  {
    server: `${exact(refMonths)}/8 (${reference.forecast_id.slice(0, 8)}, ${reference.trigger})`,
  },
)
const newestHist = hist0[0]
const newestRoll = list0.find((v) => v.as_of !== '2026-11-01')
const watched = [newestHist, newestRoll].filter(Boolean)
const fr0 = {}
for (const v of watched) fr0[v.forecast_id] = await freshOf(v.forecast_id)
J.evidence.freshness_before = Object.fromEntries(
  watched.map((v) => [
    v.forecast_id,
    {
      as_of: v.as_of,
      trigger: v.trigger,
      stale: fr0[v.forecast_id]?.stale,
      reason: fr0[v.forecast_id]?.reason,
      job: jobOf(fr0[v.forecast_id]),
    },
  ]),
)
const nm = await months(newestHist.forecast_id)
J.evidence.newest_historical = { id: newestHist.forecast_id, months: vsWorkbook(nm) }
J.check(
  'server: the newest historical snapshot equals the workbook in 8 of 8 months',
  exact(nm) === 8,
  {
    server: `${exact(nm)}/8 (${newestHist.forecast_id.slice(0, 8)}, ${newestHist.trigger})`,
  },
)

let block = null
const erred = watched.filter((v) => fr0[v.forecast_id]?.refresh?.error)
if (erred.length) {
  const f = fr0[erred[0].forecast_id]
  block = {
    reason: 'the automatic refresh job fails on the server',
    detail: {
      forecast: erred[0].forecast_id,
      stale: f.stale,
      job: jobOf(f),
      error: String(f.refresh.error).split('\n')[0],
    },
  }
} else {
  const queued = watched.filter(
    (v) =>
      fr0[v.forecast_id]?.stale &&
      fr0[v.forecast_id]?.refresh &&
      ['queued', 'pending'].includes(fr0[v.forecast_id].refresh.state),
  )
  if (queued.length) {
    // a queued job: give a worker a short while to pick it up, never the full refresh window
    const t0 = Date.now()
    let moved = false
    while (Date.now() - t0 < WORKER_WAIT && !moved) {
      await new Promise((r) => setTimeout(r, 7500))
      for (const v of queued) {
        const f = await freshOf(v.forecast_id)
        const a = fr0[v.forecast_id].refresh
        if (!f?.stale || f.refresh?.state !== a.state || f.refresh?.attempts !== a.attempts)
          moved = true
        if (f?.refresh?.error) {
          block = {
            reason: 'the automatic refresh job fails on the server',
            detail: {
              forecast: v.forecast_id,
              job: jobOf(f),
              error: String(f.refresh.error).split('\n')[0],
            },
          }
          moved = true
        }
      }
    }
    if (!moved && !block)
      block = {
        reason: `a stale forecast's refresh job stays queued: no worker picked it up within ${WORKER_WAIT / 1000} s`,
        detail: { jobs: queued.map((v) => jobOf(fr0[v.forecast_id])) },
      }
  }
}
if (block && !PROBE)
  J.blocked(
    block.reason,
    'backend (refresh query refund_requests.settled_on / worker)',
    block.detail,
  )
if (!block)
  J.check('server: no refresh job carries an error and none is stuck', true, {
    server: J.evidence.freshness_before,
  })

// ---- 1 the screens: the watcher's Forecast screen, its freshness bar, and the reference opened by id
const browser = await launch()
const W = await openSession(browser, R)
const runs = []
W.page.on(
  'request',
  (q) => q.method() === 'POST' && /\/fpna\/forecasts\/run/.test(q.url()) && runs.push(q.url()),
)
const ref = async () =>
  (
    await W.page
      .getByTestId('forecast-ref')
      .first()
      .innerText()
      .catch(() => '')
  ).trim()
const bar = async () =>
  (
    await W.page
      .locator('section[aria-label="Forecast freshness"]')
      .first()
      .innerText()
      .catch(() => '')
  ).replace(/\s+/g, ' ')
const collectedOnScreen = async () => {
  const rows = (
    await tables(W.page, 'Opening', W.page.locator('div[aria-label="Forecast by period"]'))
  ).flat()
  return Object.fromEntries(rows.map((r) => [r.Period.slice(0, 7), r.Collected]))
}
await gotoProject(W.page, WB, `/crm/finance/fpna/forecast?forecast=${reference.forecast_id}`)
await W.page
  .locator('div[aria-label="Forecast by period"]')
  .waitFor({ timeout: 30000 })
  .catch(() => {})
const scrRef = await collectedOnScreen()
const badRef = Object.keys(WORKBOOK).filter((k) => paise(scrRef[k]) !== paise(WORKBOOK[k]))
J.check(
  'screen: the reference snapshot opened by id shows the workbook collections in all eight months',
  badRef.length === 0,
  {
    screen: scrRef,
    differs: badRef,
  },
)
await shot(W.page, 'f24-reference-by-id')
// the screen states the same refresh state as the server
await gotoProject(W.page, WB, `/crm/finance/fpna/forecast?forecast=${newestHist.forecast_id}`)
await W.page
  .getByTestId('forecast-ref')
  .first()
  .waitFor({ timeout: 30000 })
  .catch(() => {})
const histBar = await bar()
const fh = fr0[newestHist.forecast_id]
const st = fh?.refresh?.state
const wantWord =
  st === 'failed'
    ? /Recalculation failed/
    : st === 'running' || st === 'started'
      ? /Recalculation in progress/
      : fh?.stale
        ? /Recalculation (pending|waiting for a worker)/
        : /Up to date with its sources|Recalculation completed/
const jobSeen = {
  stale: fh?.stale,
  job: jobOf(fh) && {
    state: st,
    attempts: fh.refresh.attempts,
    error: fh.refresh.error ? String(fh.refresh.error).split('\n')[0] : null,
  },
}
J.check(
  'screen: the freshness bar of the newest historical snapshot states the server refresh job state',
  wantWord.test(histBar),
  {
    server: jobSeen,
    screen: histBar.match(/Recalculation [a-z ]+|Up to date with its sources/)?.[0] ?? histBar,
  },
)
if (fh?.refresh?.error)
  // a queued job whose last attempt failed: the person must be told it failed, not only that a refresh is queued
  J.check(
    'screen: a refresh job whose last attempt failed is shown as failed (with its error), not only as queued',
    /fail|error|could not/i.test(histBar),
    {
      server: jobSeen,
      screen: histBar,
    },
  )
await shot(W.page, 'f24-newest-historical-freshness')
if (block) {
  await saveSessions()
  await browser.close()
  J.blocked(
    block.reason,
    'backend (refresh query refund_requests.settled_on / worker)',
    block.detail,
  )
}
if (!EXECUTE) {
  await saveSessions()
  await browser.close()
  J.finish('read-only: run with --execute for the automatic refresh')
}

// ---- 2 the watcher opens the Forecast screen and never presses Run
await gotoProject(W.page, WB, '/crm/finance/fpna/forecast')
await W.page.getByTestId('forecast-ref').first().waitFor({ timeout: 30000 })
const before = { ref: await ref(), bar: await bar() }
J.evidence.screen_before = before
await shot(W.page, 'f24-watch-before')

// ---- 3 a synthetic source change by another person
const heads = (await api(ACTOR, 'GET', `/projects/${WB}/expense-heads`)).body
const head = heads?.find((h) => h.is_active)
const stamp = Date.now()
const posted = await api(ACTOR, 'POST', `/projects/${WB}/expenses`, {
  head_id: head?.id,
  amount: '125000.00',
  expense_date: '2026-12-22',
  payee: 'Synthetic site supplier',
  reference: `F24-ACC-${stamp}`,
  note: 'Synthetic: makes the server refresh the forecast by itself',
})
J.check(
  'a synthetic expense is recorded by another person (a changed source)',
  posted.status === 201 || posted.status === 200,
  {
    server: `status ${posted.status}`,
  },
)

// ---- 4 wait for the server and for the screen, failing early on a job error
const sentAt = Date.now()
let freshHist = []
let screenRef = before.ref
let jobError = null
const seenBars = new Set()
while (Date.now() - sentAt < WAIT) {
  await new Promise((r) => setTimeout(r, 6000))
  const now = (await allPages(api, R, `${F}/forecast-versions?kind=planning`, 2)).items
  freshHist = now.filter(
    (v) =>
      !list0.some((o) => o.forecast_id === v.forecast_id) &&
      isHistorical(v) &&
      v.trigger === 'automatic',
  )
  screenRef = await ref()
  seenBars.add((await bar()).match(/Recalculation [a-z ]+|Up to date with its sources/)?.[0] ?? '')
  for (const v of watched) {
    const f = await freshOf(v.forecast_id)
    if (f?.refresh?.error && f.refresh.error !== fr0[v.forecast_id]?.refresh?.error)
      jobError = { forecast: v.forecast_id, job: jobOf(f) }
  }
  if (jobError || (freshHist.length && screenRef !== before.ref)) break
}
const secs = Math.round((Date.now() - sentAt) / 1000)
J.evidence.freshness_states_seen_on_screen = [...seenBars].filter(Boolean)
J.check(
  'the refresh job does not fail',
  !jobError,
  jobError ? { error: String(jobError.job.error).split('\n')[0], job: jobError.job } : {},
)
J.check('the server made a new automatic historical snapshot by itself', freshHist.length > 0, {
  server: freshHist.length
    ? `${freshHist.length} new after about ${secs} s`
    : `none within ${secs} s`,
})
J.check(
  'the open Forecast screen picked up a new forecast without Run being pressed',
  screenRef !== before.ref && runs.length === 0,
  {
    screen: `${before.ref} -> ${screenRef}`,
    run_requests_from_page: runs.length,
  },
)
await shot(W.page, 'f24-watch-after')

// ---- 5 the refreshed snapshot against the workbook, on the server and on screen
const target = freshHist[0]
if (target) {
  const m = await months(target.forecast_id)
  const table = vsWorkbook(m)
  console.table(table)
  J.evidence.refreshed = { id: target.forecast_id, parent: target.parent_id, months: table }
  J.check(
    'server: the refreshed snapshot keeps the cutoff, is pinned, has a parent and equals the workbook in 8 of 8 months',
    exact(m) === 8 && target.pinned && Boolean(target.parent_id),
    {
      server: `${exact(m)}/8, parent ${target.parent_id?.slice(0, 8)}`,
      variances: table.filter((r) => r.variance !== '0.00'),
    },
  )
  let cum = 0n
  for (const k of Object.keys(WORKBOOK)) {
    cum += paise(m?.[k] ?? '0.00')
    if (k === '2027-04')
      J.check(
        'server: cumulative collections to April ₹12,37,38,050',
        rupees(cum) === '123738050.00',
        { server: rupees(cum) },
      )
    if (k === '2027-06')
      J.check(
        'server: cumulative collections to June ₹16,36,82,550',
        rupees(cum) === '163682550.00',
        { server: rupees(cum) },
      )
  }
  J.check(
    'server: the reference snapshot is unchanged by the refresh',
    JSON.stringify(await months(reference.forecast_id)) === JSON.stringify(refMonths),
  )
  await gotoProject(W.page, WB, `/crm/finance/fpna/forecast?forecast=${target.forecast_id}`)
  await W.page
    .locator('div[aria-label="Forecast by period"]')
    .waitFor({ timeout: 30000 })
    .catch(() => {})
  const scr = await collectedOnScreen()
  const bad = Object.keys(WORKBOOK).filter((k) => paise(scr[k]) !== paise(WORKBOOK[k]))
  J.check(
    'screen: the refreshed snapshot opened by id shows the workbook collections in all eight months, labelled Historical',
    bad.length === 0 && /Historical/.test(await bar()),
    {
      screen: scr,
      differs: bad,
    },
  )
  await shot(W.page, 'f24-refreshed-by-id')
  await W.page.reload({ waitUntil: 'networkidle' })
  await W.page.waitForTimeout(2000)
  const kept = await collectedOnScreen()
  J.check('screen: it survives a browser refresh', JSON.stringify(kept) === JSON.stringify(scr))
}
await saveSessions()
await browser.close()
J.finish()
