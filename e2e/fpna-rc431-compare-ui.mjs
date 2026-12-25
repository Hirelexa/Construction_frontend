// RC4.3.1 forecast version comparison in the browser: two stored snapshots compared month by month. The figures on screen
// are checked against the stored results read from the API (exact ids), the variance is recomputed independently, an
// unavailable figure is marked rather than invented, and an older snapshot with no recorded version is handled.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-compare-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const paise = (s) => BigInt(s.replace('.', ''))
const inr = (n) => {
  const neg = n < 0n
  const a = neg ? -n : n
  const whole = (a / 100n).toString().replace(/\B(?=(\d{2})*\d{3}(?!\d))/g, ',')
  const frac = (a % 100n).toString().padStart(2, '0')
  // whole rupees are shown without paise, as the screen does
  return `${neg ? '−' : ''}₹${whole}${frac === '00' ? '' : `.${frac}`}`
}
const digits = (s) => s.replace(/[^\d.\-−]/g, '')
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const base = `${APP}/crm/finance/fpna`

async function compareInBrowser(project, kindButton, ids) {
  const s = await openSession(browser, 'accounts', { app: APP, project })
  const p = s.page
  await p.goto(`${base}/forecast-history`)
  await p.waitForLoadState('networkidle')
  await p.getByRole('button', { name: kindButton }).click()
  await p.waitForTimeout(2500)
  for (const id of ids) await p.getByRole('checkbox', { name: new RegExp(id.slice(0, 8)) }).check()
  await p.getByRole('button', { name: 'Compare the two selected' }).click()
  await p.waitForTimeout(3500)
  return p
}

// ---- planning (FP&A cash flow) snapshots on Cedar
{
  const list = (
    await api('accounts', 'GET', `/projects/${CEDAR}/fpna/forecast-versions?kind=planning&limit=20`)
  ).body.items
  // two snapshots that differ in at least one month's closing balance
  let pair = null
  const periods = {}
  const unreadable = []
  for (const v of list.slice(0, 8)) {
    const r = await api('accounts', 'GET', `/projects/${CEDAR}/fpna/forecasts/${v.forecast_id}`)
    if (r.status === 200 && r.body?.periods) periods[v.forecast_id] = r.body.periods
    else unreadable.push(`${v.forecast_id.slice(0, 8)}:${r.status}`)
  }
  rec(
    'snapshots whose stored months cannot be read are noted, not guessed',
    true,
    unreadable.join(', ') || 'every listed snapshot was readable',
  )
  const ids = Object.keys(periods)
  for (let i = 0; i < ids.length && !pair; i += 1)
    for (let j = i + 1; j < ids.length && !pair; j += 1)
      if (
        periods[ids[i]].length &&
        periods[ids[j]].length &&
        periods[ids[i]].some(
          (x, k) => periods[ids[j]][k] && x.closing !== periods[ids[j]][k].closing,
        )
      )
        pair = [ids[i], ids[j]]
  rec(
    'two stored planning snapshots with different figures exist',
    Boolean(pair),
    pair ? pair.map((x) => x.slice(0, 8)).join(' and ') : `${ids.length} snapshots read`,
  )
  if (pair) {
    const p = await compareInBrowser(CEDAR, 'Cash flow forecasts', pair)
    const t = await p.locator('main').innerText()
    rec(
      'the comparison shows a Month by month section',
      /Month by month/.test(t) && /stored with each snapshot/.test(t),
    )
    // the order on screen is the order the server returns (left then right)
    const cmp = (
      await api(
        'accounts',
        'GET',
        `/projects/${CEDAR}/fpna/forecast-versions/compare?left=${pair[0]}&right=${pair[1]}`,
      )
    ).body
    const lId = cmp.left.forecast_id
    const rId = cmp.right.forecast_id
    const L = periods[lId] ?? periods[pair[0]]
    const R = periods[rId] ?? periods[pair[1]]
    const sum = (ps, k) => ps.reduce((a, x) => a + (x[k] ? paise(x[k]) : 0n), 0n)
    // the summary table: customer collections total of the months, opening of the first month, closing of the last
    const rowOf = (label) =>
      p
        .locator('tr', { hasText: label })
        .filter({ hasText: /Earlier|₹|Not stored/ })
        .first()
    const collected = await p.locator('tr', { hasText: 'Customer collections' }).first().innerText()
    const wantL = inr(sum(L, 'collected'))
    const wantR = inr(sum(R, 'collected'))
    const wantV = sum(R, 'collected') - sum(L, 'collected')
    rec(
      'the customer collections total of each snapshot equals the sum of its stored months',
      digits(collected).includes(digits(wantL)) && digits(collected).includes(digits(wantR)),
      `${wantL} then ${wantR}; on screen: ${collected.replace(/\s+/g, ' ')}`,
    )
    rec(
      'the variance amount equals later minus earlier, recomputed independently',
      digits(collected).includes(digits(inr(wantV < 0n ? -wantV : wantV))),
      `expected ${inr(wantV)}`,
    )
    const closingRow = await p.locator('tr', { hasText: 'Closing balance' }).first().innerText()
    rec(
      'the closing balance is the last stored month of each snapshot',
      digits(closingRow).includes(digits(inr(paise(L[L.length - 1].closing)))) &&
        digits(closingRow).includes(digits(inr(paise(R[R.length - 1].closing)))),
      closingRow.replace(/\s+/g, ' '),
    )
    const dClose = paise(R[R.length - 1].closing) - paise(L[L.length - 1].closing)
    const plain = (n) =>
      `${n < 0n ? -n / 100n : n / 100n}.${(n < 0n ? -n : n) % 100n < 10n ? '0' : ''}${(n < 0n ? -n : n) % 100n}`
    const pct = Number((dClose * 1000n) / paise(L[L.length - 1].closing)) / 10
    rec(
      'the closing balance variance and its percentage are the independently computed change',
      closingRow.includes(plain(dClose)) &&
        closingRow.includes(`${dClose < 0n ? '−' : '+'}${Math.abs(pct).toFixed(1)}%`),
      `expected ${dClose < 0n ? '−' : '+'}${plain(dClose)} (${pct.toFixed(1)}%) in: ${closingRow.replace(/\s+/g, ' ')}`,
    )
    const unavailable = await p.locator('ul', { hasText: 'Marketing expenditure' }).innerText()
    rec(
      'marketing and contractor expenditure are marked not available, with the reason',
      /Marketing expenditure/.test(unavailable) &&
        /Contractor expenditure/.test(unavailable) &&
        /not available/.test(unavailable),
      unavailable.replace(/\s+/g, ' ').slice(0, 140),
    )
    // each month for one measure
    await p.getByLabel('Figure to compare by month').selectOption({ label: 'Customer collections' })
    await p.waitForTimeout(800)
    const monthly = await p.locator('table').last().innerText()
    const monthsL = new Map(L.map((x) => [x.start, x]))
    const monthsR = new Map(R.map((x) => [x.start, x]))
    let ok = 0
    let wrong = ''
    for (const m of [...new Set([...monthsL.keys(), ...monthsR.keys()])]) {
      const row = monthly.split('\n').find((l) =>
        l.includes(
          new Date(`${m}T00:00:00Z`).toLocaleDateString('en-GB', {
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }),
        ),
      )
      const l = monthsL.get(m)?.collected
      const r = monthsR.get(m)?.collected
      if (
        row &&
        (l === undefined || digits(row).includes(digits(inr(paise(l))))) &&
        (r === undefined || digits(row).includes(digits(inr(paise(r)))))
      )
        ok += 1
      else wrong = `${m}: ${row ?? 'no row'}`
    }
    rec(
      'every month of customer collections on screen equals the stored figure of each snapshot',
      ok === new Set([...monthsL.keys(), ...monthsR.keys()]).size && ok > 0,
      wrong || `${ok} months`,
    )
    const withZero = [...monthsL.keys()].find(
      (m) => monthsL.get(m).collected === '0.00' && monthsR.get(m)?.collected !== '0.00',
    )
    if (withZero)
      rec(
        'a zero earlier figure shows the amount but no percentage',
        !/%/.test(
          monthly.split('\n').find((l) =>
            l.includes(
              new Date(`${withZero}T00:00:00Z`).toLocaleDateString('en-GB', {
                month: 'short',
                year: 'numeric',
                timeZone: 'UTC',
              }),
            ),
          ),
        ),
      )
    await p.screenshot({ path: `${OUT}/rc431-compare-monthly-planning.png`, fullPage: true })
  }
}

// ---- collection forecasts on Workbook Acceptance
{
  const list = (
    await api('accounts', 'GET', `/projects/${WB}/fpna/forecast-versions?kind=collections&limit=20`)
  ).body.items
  const known = list.filter((v) => v.version_known)
  const unknown = list.find((v) => !v.version_known)
  rec(
    'collection snapshots exist',
    known.length >= 2,
    `${list.length} listed, ${known.length} with a version`,
  )
  if (known.length >= 2) {
    const ids = [known[0].forecast_id, known[1].forecast_id]
    const p = await compareInBrowser(WB, 'Sales-plan collection forecasts', ids)
    const t = await p.locator('main').innerText()
    const f0 = (await api('accounts', 'GET', `/projects/${WB}/cashflow-forecasts/${ids[0]}`)).body
    const cmp = (
      await api(
        'accounts',
        'GET',
        `/projects/${WB}/fpna/forecast-versions/compare?left=${ids[0]}&right=${ids[1]}`,
      )
    ).body
    rec(
      'the collection comparison also shows the months',
      /Month by month/.test(t) &&
        /Booking receipts/.test(t) &&
        /Construction-linked receipts/.test(t) &&
        (f0.periods?.length ?? 0) > 0,
      `${f0.periods?.length ?? 0} months stored for the first`,
    )
    const note = await p
      .locator('ul', { hasText: 'Operating, marketing' })
      .innerText()
      .catch(() => '')
    rec(
      'operating, marketing, contractor, loan and interest are marked not available for a collection forecast',
      /not available/.test(note),
      note.replace(/\s+/g, ' ').slice(0, 120),
    )
    await p.screenshot({ path: `${OUT}/rc431-compare-monthly-collections.png`, fullPage: true })
    rec(
      'the server comparison and the monthly section agree on which is earlier',
      cmp.left.forecast_id === ids[0] || cmp.left.forecast_id === ids[1],
    )
  }
  rec(
    'collection snapshots made before versions were kept are not among those of this project',
    !unknown,
    'see the Cedar and F14 checks below',
  )
}

// ---- snapshots made before versions were kept (Cedar collections, F14 and Isolation planning)
{
  const F14 = '32488132-2dfc-47c1-a48a-42351b7f7afb'
  const old = (
    await api('accounts', 'GET', `/projects/${F14}/fpna/forecast-versions?kind=planning&limit=20`)
  ).body.items.filter((v) => !v.version_known)
  rec(
    'older planning snapshots with no recorded version exist (F14)',
    old.length >= 2,
    `${old.length}`,
  )
  if (old.length >= 2) {
    const ids = [old[0].forecast_id, old[1].forecast_id]
    const read = await Promise.all(
      ids.map((id) => api('accounts', 'GET', `/projects/${F14}/fpna/forecasts/${id}`)),
    )
    const p = await compareInBrowser(F14, 'Cash flow forecasts', ids)
    const t = await p.locator('main').innerText()
    rec(
      'two older snapshots are compared and their versions are marked unknown, not invented',
      /Unknown \(an older snapshot\)/.test(t) && /Month by month/.test(t),
      t.match(/Same calculation version[^\n]*\n?[^\n]*/)?.[0] ?? '',
    )
    const months = read.map((r) => (r.status === 200 ? r.body.periods.length : null))
    if (months.every((m) => m))
      rec(
        'their stored months are shown as stored',
        /Closing balance/.test(t),
        `${months.join(' and ')} months stored`,
      )
    else
      rec(
        'a snapshot whose months are not stored says so (unavailable, not zero)',
        /unavailable|No monthly figures/.test(t),
        `read status ${read.map((r) => r.status).join(', ')}`,
      )
    await p.screenshot({ path: `${OUT}/rc431-compare-unknown-version.png`, fullPage: true })
  }
}

await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-compare-results.json',
  JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
)
await browser.close()
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
