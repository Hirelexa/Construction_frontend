// F24 final validation against the corrected backend: the reference snapshot is identified first (project, cutoff, scenario,
// run settings), then a synthetic source change makes the worker refresh it on its own, and every one of the eight months is
// compared with the workbook (expected, actual, variance). The earlier short snapshot (defect 1) is compared with the
// refreshed one in the browser to show where the ₹2,36,34,337.50 went. Nothing is mocked.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-f24-final-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions, API } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const SHORT = process.env.F24_SHORT ?? '2c248793'
const F = `/projects/${WB}/fpna`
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
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const p = (s) => BigInt(s.replace('.', ''))
const fx = (n) =>
  `${n < 0n ? '-' : ''}${(n < 0n ? -n : n) / 100n}.${String((n < 0n ? -n : n) % 100n).padStart(2, '0')}`
const months = async (id) => {
  const r = await api('accounts_checker', 'GET', `${F}/forecasts/${id}`)
  return r.status === 200
    ? Object.fromEntries(r.body.periods.map((x) => [x.start.slice(0, 7), x.collected]))
    : null
}
const versions = async (pages = 1) => {
  let items = []
  let cursor = ''
  for (let i = 0; i < pages; i += 1) {
    const r = (
      await api(
        'accounts_checker',
        'GET',
        `${F}/forecast-versions?kind=planning&limit=100${cursor ? `&cursor=${cursor}` : ''}`,
      )
    ).body
    items = items.concat(r.items)
    cursor = r.next_cursor
    if (!cursor) break
  }
  return items
}

// ---- 0 the running backend
const rt = await (await fetch(`${API.replace('/api/v1', '')}/openapi.json`)).json()
const fpnaOps = Object.keys(rt.paths).filter((x) => x.includes('/fpna/')).length
rec(
  'the running backend answers (runtime openapi read)',
  Boolean(rt.paths),
  `${rt.info.title} ${rt.info.version}; ${Object.keys(rt.paths).length} paths, ${fpnaOps} under /fpna`,
)

// ---- 1 identify the reference: project, cutoff, scenario, run settings, parent chain
const all = await versions()
const everything = await versions(40) // the earlier short snapshot is far down the list now
const historical = all.filter(
  (v) =>
    v.as_of === '2026-11-01' &&
    v.assumptions?.run?.start === '2026-11-01' &&
    v.assumptions.run.include_financing === true &&
    v.pinned,
)
const manual = historical.filter((v) => v.trigger !== 'automatic')
const reference = manual.at(-1) ?? historical.at(-1)
rec(
  'a historical reference snapshot exists (as of 2026-11-01, start 2026-11-01, financing included, pinned)',
  Boolean(reference),
  reference
    ? `${reference.forecast_id.slice(0, 8)} trigger ${reference.trigger}, scenario ${reference.scenario_id ?? 'none'}, engine ${reference.engine_version}, opening source ${reference.assumptions.run.opening_source_id.slice(0, 8)}`
    : 'none',
)
const refMonths = await months(reference.forecast_id)
const refEqual = Object.keys(WORKBOOK).filter((k) => refMonths?.[k] === WORKBOOK[k]).length
rec(
  'the reference snapshot equals the workbook in all eight months',
  refEqual === 8,
  `${refEqual}/8`,
)

// ---- 2 a synthetic source change; the worker refreshes on its own
const newest = historical[0]
const heads = (await api('pm', 'GET', `/projects/${WB}/expense-heads`)).body
const head = heads.find((h) => h.is_active)
const stamp = Date.now()
const posted = await api('pm', 'POST', `/projects/${WB}/expenses`, {
  head_id: head.id,
  amount: '125000.00',
  expense_date: '2026-12-22',
  payee: 'Synthetic site supplier',
  reference: `F24-FINAL-${stamp}`,
  note: 'Synthetic: makes the worker refresh the forecast',
})
rec(
  'a synthetic expense is recorded (a changed source)',
  posted.status === 201 || posted.status === 200,
  `status ${posted.status}`,
)
const sentAt = Date.now()
let fresh = []
while (Date.now() - sentAt < 420000 && fresh.length === 0) {
  await new Promise((r) => setTimeout(r, 6000))
  const now = await versions()
  fresh = now.filter(
    (v) =>
      !all.some((o) => o.forecast_id === v.forecast_id) &&
      v.as_of === '2026-11-01' &&
      v.trigger === 'automatic',
  )
}
rec(
  'the worker made a new automatic historical snapshot by itself',
  fresh.length > 0,
  fresh.length
    ? `${fresh.length} new, first after ${Math.round((Date.now() - sentAt) / 1000)} s`
    : 'none within 7 minutes',
)

const rows = []
let allEqual = true
for (const v of fresh.slice(0, 3)) {
  const m = await months(v.forecast_id)
  const eq = Object.keys(WORKBOOK).filter((k) => m?.[k] === WORKBOOK[k]).length
  allEqual = allEqual && eq === 8
  rows.push({
    id: v.forecast_id.slice(0, 8),
    parent: (v.parent_id ?? '').slice(0, 8),
    pinned: v.pinned,
    as_of: v.as_of,
    scenario: v.scenario_id,
    engine: v.engine_version,
    equal: eq,
  })
  rec(
    `refreshed snapshot ${v.forecast_id.slice(0, 8)} keeps the cutoff, is pinned, follows a parent, and equals the workbook in 8 of 8 months`,
    v.as_of === '2026-11-01' && v.pinned && Boolean(v.parent_id) && eq === 8,
    `${eq}/8, parent ${(v.parent_id ?? '').slice(0, 8)}`,
  )
}
rec('every automatic snapshot of this run is exact', allEqual && fresh.length > 0)

// ---- 3 expected, actual and variance per month, and the cumulative figures
const target = fresh[0] ?? historical[0]
const m = await months(target.forecast_id)
const old = await months(
  everything.find((v) => v.forecast_id.startsWith(SHORT))?.forecast_id ?? 'x',
)
let cum = 0n
let cumW = 0n
const table = []
for (const k of Object.keys(WORKBOOK)) {
  const a = p(m[k])
  const w = p(WORKBOOK[k])
  cum += a
  cumW += w
  table.push({
    month: k,
    expected: WORKBOOK[k],
    actual: m[k],
    variance: fx(a - w),
    earlier_short_snapshot: old?.[k] ?? 'not read',
    recovered: old ? fx(a - p(old[k])) : '',
  })
  if (k === '2027-04')
    rec('cumulative collections to April equal ₹12,37,38,050', fx(cum) === '123738050.00', fx(cum))
  if (k === '2027-06')
    rec('cumulative collections to June equal ₹16,36,82,550', fx(cum) === '163682550.00', fx(cum))
}
console.table(table)
const recovered = old ? Object.keys(WORKBOOK).reduce((s, k) => s + (p(m[k]) - p(old[k])), 0n) : 0n
rec(
  'the ₹2,36,34,337.50 discrepancy is resolved: refreshed minus the earlier short snapshot',
  old ? fx(recovered) === '23634337.50' : false,
  old ? `₹${fx(recovered)} recovered` : `earlier snapshot ${SHORT} not found`,
)
const origAfter = await months(reference.forecast_id)
rec(
  'the reference snapshot is unchanged by the refresh',
  JSON.stringify(origAfter) === JSON.stringify(refMonths),
)
const oldAfter = old
  ? await months(everything.find((v) => v.forecast_id.startsWith(SHORT)).forecast_id)
  : null
rec(
  'the earlier short snapshot is kept exactly as it was (snapshots are never edited)',
  !old || JSON.stringify(oldAfter) === JSON.stringify(old),
)
// the rolling forecast stays separate
const roll = (await versions()).find((v) => v.as_of !== '2026-11-01')
const rm = roll ? await months(roll.forecast_id) : null
rec(
  'the current rolling forecast keeps today as its cutoff and is not forced to equal the workbook',
  !roll || (!roll.pinned && roll.as_of !== '2026-11-01'),
  roll
    ? `${roll.forecast_id.slice(0, 8)} as of ${roll.as_of}; Feb ${rm?.['2027-02']}`
    : 'none listed',
)

// ---- 4 the browser: compare the short snapshot with the refreshed one, month by month
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const s = await openSession(browser, 'accounts_checker', { app: APP, project: WB })
const page = s.page
await page.goto(`${APP}/crm/finance/fpna/forecast-history`)
await page.waitForLoadState('networkidle')
await page.waitForTimeout(2000)
const shortRef = everything.find((v) => v.forecast_id.startsWith(SHORT))?.forecast_id
const boxShort = page.getByRole('checkbox', { name: new RegExp(SHORT) })
for (let i = 0; i < 40 && (await boxShort.count()) === 0; i += 1) {
  const more = page.getByRole('button', { name: /Load more/ })
  if ((await more.count()) === 0) break
  await more.first().click()
  await page.waitForTimeout(1200)
}
const boxNew = page.getByRole('checkbox', { name: new RegExp(target.forecast_id.slice(0, 8)) })
if (shortRef && (await boxShort.count()) && (await boxNew.count())) {
  await boxShort.check()
  await boxNew.check()
  await page.getByRole('button', { name: 'Compare the two selected' }).click()
  await page.waitForTimeout(3500)
  await page
    .getByLabel('Figure to compare by month')
    .selectOption({ label: 'Customer collections' })
  await page.waitForTimeout(800)
  const t = await page.locator('main').innerText()
  const novRow = t.split('\n').find((l) => l.startsWith('Nov 2026')) ?? ''
  rec(
    'the browser comparison shows November 2026 rising from ₹0 to ₹52,52,075 with the variance',
    /52,52,075/.test(novRow),
    novRow.replace(/\s+/g, ' '),
  )
  rec(
    'and the comparison names the same cutoff and the same scenario for both',
    /Same cutoff\s*\n?\s*Yes/.test(t) && /Same scenario\s*\n?\s*Yes/.test(t),
    t.match(/Same cutoff[^\n]*\n?[^\n]*/)?.[0] ?? '',
  )
  await page.screenshot({ path: `${OUT}/f24-final-compare-short-vs-refreshed.png`, fullPage: true })
} else
  rec(
    'the short and the refreshed snapshots can be ticked on Forecast history',
    false,
    'not both listed on the first page',
  )
// the refreshed snapshot reopened by its exact id, as Historical
await page.goto(`${APP}/crm/finance/fpna/forecast?forecast=${target.forecast_id}`)
await page.waitForLoadState('networkidle')
await page.waitForTimeout(2500)
const ft = await page.locator('main').innerText()
rec(
  'the refreshed snapshot reopens by its exact id, labelled Historical, with the November to January figures',
  /Historical/.test(ft) && /52,52,075/.test(ft) && /1,00,09,925/.test(ft) && /2,28,06,462/.test(ft),
  ft.match(/Historical[^\n]*/)?.[0] ?? '',
)
await page.screenshot({ path: `${OUT}/f24-final-refreshed-by-id.png`, fullPage: true })
await page.reload()
await page.waitForLoadState('networkidle')
await page.waitForTimeout(2000)
rec('it survives a browser refresh', /52,52,075/.test(await page.locator('main').innerText()))
await saveSessions()
await browser.close()

fs.writeFileSync(
  'e2e/fpna-f24-final-results.json',
  JSON.stringify(
    {
      at: new Date().toISOString(),
      project: WB,
      reference: reference.forecast_id,
      refreshed: rows,
      table,
      results,
    },
    null,
    1,
  ),
)
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
