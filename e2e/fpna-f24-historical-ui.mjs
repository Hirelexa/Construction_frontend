// F24 historical forecast through the browser, with the exact evidence kept: the request payload of each run, the job and
// forecast ids, the as-of date, the source snapshot times and the monthly figures; then a refresh, the same forecast
// reopened by its id, a second run with identical inputs, and a comparison of the two by id.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const PROJECT = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const EXPECTED = {
  '2026-11': '5252075.00',
  '2026-12': '10009925.00',
  '2027-01': '22806462.50',
  '2027-02': '24907450.00',
  '2027-03': '28319512.50',
  '2027-04': '32442625.00',
  '2027-05': '22079475.00',
  '2027-06': '17865025.00',
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1700 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, PROJECT)
const page = await ctx.newPage()
const captured = { runs: [] }
page.on('request', (r) => {
  if (r.method() === 'POST' && /\/fpna\/forecasts\/run$/.test(r.url()))
    captured.runs.push({ payload: JSON.parse(r.postData()), at: new Date().toISOString() })
})
page.on('response', async (r) => {
  if (r.request().method() === 'POST' && /\/fpna\/forecasts\/run$/.test(r.url())) {
    const j = await r.json().catch(() => null)
    const last = captured.runs.at(-1)
    if (last && j) last.job = { id: j.id, state: j.state }
  }
  if (/\/fpna\/jobs\/[0-9a-f-]+$/.test(r.url()) && r.request().method() === 'GET') {
    const j = await r.json().catch(() => null)
    const last = captured.runs.at(-1)
    if (last && j?.result_id) last.forecast_id = j.result_id
  }
})
const results = []
const rec = (name, ok, note) => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note ?? '')
}
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(creds.pm.email)
await page.locator('input[name=password]').fill(creds.pm.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'))
const token = await (
  await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(creds.pm),
  })
)
  .json()
  .then((j) => j.access_token)
const getForecast = async (id) =>
  (
    await fetch(`${API}/projects/${PROJECT}/fpna/forecasts/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
  ).json()
const months = (f) => Object.fromEntries(f.periods.map((p) => [p.start.slice(0, 7), p.collected]))
const diffs = (m) =>
  Object.entries(EXPECTED).flatMap(([k, v]) => (m[k] === v ? [] : [`${k}: ${m[k]} ≠ ${v}`]))
async function run() {
  await page.goto(`${APP}/crm/finance/fpna/forecast`, { waitUntil: 'networkidle' })
  const dates = page.locator('input[type=date]')
  await dates.nth(0).fill('2026-11-01')
  await dates.nth(1).fill('2026-11-01')
  await page.getByPlaceholder('Search opening source').click()
  await page.locator('[role=listbox] [role=option]').first().click()
  await page.getByRole('button', { name: 'Run forecast' }).click()
  await page.getByText('Finished.').waitFor({ timeout: 240000 })
  await page.waitForTimeout(2500)
  return captured.runs.at(-1)
}
const r1 = await run()
await page.screenshot({ path: `${OUT}/f24-historical-run1.png`, fullPage: true })
const f1 = await getForecast(r1.forecast_id)
const badge = await page
  .getByText(/Historical: figures as of/)
  .first()
  .innerText()
  .catch(() => '')
rec(
  'run 1 is labelled historical, not rolling',
  /Historical: figures as of 2026-11-01/.test(badge),
  badge,
)
rec(
  'run 1 request payload and ids captured',
  Boolean(r1.payload.as_of === '2026-11-01' && r1.job?.id && r1.forecast_id),
  JSON.stringify({ payload: r1.payload, job: r1.job?.id, forecast: r1.forecast_id }),
)
const d1 = diffs(months(f1))
rec(
  'run 1: all eight months equal the workbook',
  d1.length === 0,
  d1.join('; ') || 'all eight match',
)
const snap = f1.coverage.map((c) => `${c.source}@${c.as_of}`).join(',')
console.log(
  'SNAPSHOT run 1:',
  f1.generated_at,
  f1.data.as_of,
  f1.coverage.length,
  'sources; sales_plan as of',
  f1.coverage.find((c) => c.source === 'sales_plan')?.as_of,
)
// refresh and reopen
await page.reload({ waitUntil: 'networkidle' })
await page.getByTestId('forecast-ref').first().waitFor()
const afterRefresh = (await page.getByTestId('forecast-ref').first().innerText()).trim()
rec(
  'after a refresh the screen still shows a forecast of the same inputs',
  (await getForecast((await page.getByTestId('forecast-ref').first().getAttribute('title')) ?? ''))
    .data.as_of === '2026-11-01',
  `shows ${afterRefresh}; the run made ${r1.forecast_id.slice(0, 8)}`,
)
await page.goto(`${APP}/crm/finance/fpna/forecast?forecast=${r1.forecast_id}`, {
  waitUntil: 'networkidle',
})
await page.getByTestId('forecast-ref').first().waitFor()
const reopened = (await page.getByTestId('forecast-ref').first().getAttribute('title')) ?? ''
rec('reopening by id shows exactly that forecast', reopened === r1.forecast_id, reopened)
const rows = await page.locator('div[aria-label="Forecast by period"] tbody tr').allInnerTexts()
const shown = Object.fromEntries(
  rows
    .map((r) => r.split('\t').map((x) => x.trim()))
    .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c[0]))
    .map((c) => [c[0].slice(0, 7), c[2].replace(/[₹,]/g, '')]),
)
const d1s = Object.entries(months(f1)).flatMap(([k, v]) =>
  Number(shown[k]) === Number(v) ? [] : [`${k}: screen ${shown[k]} ≠ ${v}`],
)
rec('the reopened screen shows the saved figures month by month', d1s.length === 0, d1s.join('; '))
await page.screenshot({ path: `${OUT}/f24-historical-reopened.png`, fullPage: true })
// second run, identical inputs
const r2 = await run()
const f2 = await getForecast(r2.forecast_id)
rec(
  'run 2 is a different forecast with an identical request',
  r2.forecast_id !== r1.forecast_id && JSON.stringify(r2.payload) === JSON.stringify(r1.payload),
  `${r1.forecast_id.slice(0, 8)} vs ${r2.forecast_id.slice(0, 8)}`,
)
const same = JSON.stringify(months(f1)) === JSON.stringify(months(f2))
const d2 = diffs(months(f2))
rec(
  'run 2 equals run 1 month by month (deterministic for the same inputs)',
  same,
  same ? 'identical' : `run1 ${JSON.stringify(months(f1))} / run2 ${JSON.stringify(months(f2))}`,
)
rec(
  'run 2: all eight months equal the workbook',
  d2.length === 0,
  d2.join('; ') || 'all eight match',
)
fs.writeFileSync(
  'e2e/fpna-f24-historical-results.json',
  JSON.stringify(
    {
      at: new Date().toISOString(),
      runs: captured.runs,
      forecasts: {
        run1: {
          id: f1.id,
          generated_at: f1.generated_at,
          data: f1.data,
          months: months(f1),
          unscheduled: f1.unscheduled,
          coverage: f1.coverage.map((c) => ({
            source: c.source,
            status: c.status,
            as_of: c.as_of,
          })),
        },
        run2: {
          id: f2.id,
          generated_at: f2.generated_at,
          data: f2.data,
          months: months(f2),
          unscheduled: f2.unscheduled,
        },
      },
      results,
    },
    null,
    1,
  ),
)
await browser.close()
