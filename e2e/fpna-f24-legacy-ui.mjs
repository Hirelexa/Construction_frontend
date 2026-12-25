// F24 on the Finance "Rolling forecast" and "Collection matrix" screens (the sales-plan collection forecast), through the
// browser and the live backend: a historical calculation as of 2026-11-01, the eight months by stage compared to the cent
// with the workbook, a reload and reopen, a second calculation with identical inputs compared by exact forecast id, and a
// rolling calculation (as of today) kept apart. The expected figures are the workbook's own, held here as test data only.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const PROJECT = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const ROLE = process.env.F24_ROLE ?? 'admin'
const SCENARIO = process.env.F24_SCENARIO ?? 'Baseline F24 (custom)'
// month: [booking, agreement, construction-linked] in paise-exact rupees
const EXPECTED = {
  '2026-11': ['5252075.00', '0', '0'],
  '2026-12': ['4757850.00', '5252075.00', '0'],
  '2027-01': ['4918425.00', '4757850.00', '13130187.50'],
  '2027-02': ['5148550.00', '4918425.00', '14840475.00'],
  '2027-03': ['5037350.00', '5148550.00', '18133612.50'],
  '2027-04': ['5148550.00', '5037350.00', '22256725.00'],
  '2027-05': ['0', '5148550.00', '16930925.00'],
  '2027-06': ['0', '0', '17865025.00'],
}
const paise = (t) => {
  const [a, b = ''] = String(t)
    .replace(/[₹,\s]/g, '')
    .split('.')
  return BigInt(a || '0') * 100n + BigInt((b + '00').slice(0, 2))
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1800 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, PROJECT)
const p = await ctx.newPage()
const runs = []
p.on('request', (r) => {
  if (r.method() === 'POST' && /cashflow-forecasts\/recalculate$/.test(r.url()))
    runs.push({ payload: JSON.parse(r.postData()) })
})
p.on('response', async (r) => {
  if (r.request().method() === 'POST' && /cashflow-forecasts\/recalculate$/.test(r.url()))
    runs.at(-1).job = (await r.json().catch(() => ({}))).job_id
})
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds[ROLE].email)
await p.locator('input[name=password]').fill(creds[ROLE].password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
const token = (
  await (
    await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds[ROLE]),
    })
  ).json()
).access_token
const date = (n) => p.locator('main input[type=date]').nth(n)
async function calculate(asOf, from, to) {
  await p.goto(`${APP}/crm/finance/forecast`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(1200)
  const sels = p.locator('main select')
  await sels.nth(0).selectOption({ label: SCENARIO })
  await sels.nth(1).selectOption({ index: 1 })
  await sels.nth(2).selectOption('month')
  for (const [n, v] of [
    [0, asOf],
    [1, from],
    [2, to],
  ]) {
    // The range lives in the address bar, so each change is given time to settle before the next.
    for (let i = 0; i < 4 && (await date(n).inputValue()) !== v; i += 1) {
      await date(n).fill(v)
      await p.waitForTimeout(700)
    }
  }
  await p.getByLabel('Opening bank account').click()
  await p.waitForTimeout(800)
  await p.locator('[role=listbox] [role=option]').first().click()
  await p.getByRole('button', { name: 'Recalculate' }).click()
  await p
    .getByText('Forecast recalculated')
    .waitFor({ timeout: 240000 })
    .catch(() => {})
  for (let i = 0; i < 60 && !new URL(p.url()).searchParams.get('forecast'); i += 1)
    await p.waitForTimeout(2000)
  const id = new URL(p.url()).searchParams.get('forecast')
  const badge = (
    await p
      .getByText(/^(Historical|Rolling): as of/)
      .first()
      .innerText()
      .catch(() => '')
  ).trim()
  return { id, run: runs.at(-1), badge }
}
async function matrix(id) {
  await p.goto(`${APP}/crm/finance/collections?forecast=${id}`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(2500)
  const rows = await p.locator('main table tbody tr').allInnerTexts()
  const out = {}
  for (const r of rows) {
    const c = r.split('\t').map((x) => x.trim())
    const m = /^(\w{3}) (\d{4})$/.exec(c[0])
    if (!m) continue
    const mon = String(
      ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(
        m[1],
      ) + 1,
    ).padStart(2, '0')
    out[`${m[2]}-${mon}`] = [c[1], c[2], c[3]].map((x) => (x === '—' ? 0n : paise(x)))
  }
  return out
}
const compare = (got) =>
  Object.entries(EXPECTED).flatMap(([m, want]) =>
    want.flatMap((w, i) =>
      got[m]?.[i] === paise(w)
        ? []
        : [`${m} ${['booking', 'agreement', 'construction'][i]}: ${got[m]?.[i]} ≠ ${paise(w)}`],
    ),
  )
const total = (got, upTo) =>
  Object.entries(got)
    .filter(([m]) => m <= upTo)
    .reduce((a, [, v]) => a + v.reduce((x, y) => x + y, 0n), 0n)
const h1 = await calculate('2026-11-01', '2026-11-01', '2027-07-01')
await p.screenshot({ path: `${OUT}/f24-legacy-forecast.png`, fullPage: true })
rec(
  'historical forecast requested with the intended as-of date',
  h1.run?.payload.as_of === '2026-11-01',
  JSON.stringify(h1.run?.payload),
)
rec('the screen labels it historical', /^Historical: as of 2026-11-01/.test(h1.badge), h1.badge)
const m1 = await matrix(h1.id)
await p.screenshot({ path: `${OUT}/f24-legacy-matrix.png`, fullPage: true })
const d1 = compare(m1)
rec(
  'collection matrix: all eight months, by stage, equal the workbook to ₹0.01',
  d1.length === 0,
  d1.join('; ') || 'all 24 cells match',
)
rec(
  'cumulative through April ₹12,37,38,050 and through June ₹16,36,82,550',
  total(m1, '2027-04') === 12373805000n && total(m1, '2027-06') === 16368255000n,
  `April ${total(m1, '2027-04')} paise, June ${total(m1, '2027-06')} paise`,
)
// reload and reopen the same forecast
await p.reload({ waitUntil: 'networkidle' })
await p.waitForTimeout(2500)
rec(
  'after a browser refresh the same forecast shows the same matrix',
  compare(await matrix(h1.id)).length === 0,
  h1.id,
)
// second calculation with identical inputs
const h2 = await calculate('2026-11-01', '2026-11-01', '2027-07-01')
const m2 = await matrix(h2.id)
rec(
  // An identical request on unchanged sources is answered with the forecast the server already holds (same id) or a new
  // snapshot with the same figures; either is recorded, and the figures must be identical.
  'a second calculation with identical inputs and unchanged sources',
  JSON.stringify(h2.run.payload) === JSON.stringify(h1.run.payload),
  h2.id === h1.id ? `the same forecast ${h1.id}` : `a new forecast ${h2.id} beside ${h1.id}`,
)
rec(
  'both forecasts hold identical figures, compared by exact id',
  JSON.stringify(m1, (k, v) => (typeof v === 'bigint' ? String(v) : v)) ===
    JSON.stringify(m2, (k, v) => (typeof v === 'bigint' ? String(v) : v)),
)
// a rolling forecast (as of today) is a separate thing
const today = new Date()
const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
const r1 = await calculate(t, '2026-11-01', '2027-07-01')
rec('a rolling forecast is labelled rolling', /^Rolling: as of/.test(r1.badge), r1.badge)
const mr = await matrix(r1.id)
rec(
  'the rolling forecast differs from the historical one (overdue amounts move to today)',
  compare(mr).length > 0,
  `${compare(mr).length} cells differ`,
)
rec(
  'the historical forecast is unchanged after the rolling one',
  compare(await matrix(h1.id)).length === 0,
)
const detail = token
  ? await (
      await fetch(`${API}/projects/${PROJECT}/cashflow-forecasts/${h1.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
    )
      .json()
      .catch(() => null)
  : null
fs.writeFileSync(
  'e2e/fpna-f24-legacy-results.json',
  JSON.stringify(
    {
      at: new Date().toISOString(),
      runs,
      historical: {
        id: h1.id,
        secondId: h2.id,
        rollingId: r1.id,
        detail: detail && {
          as_of: detail.as_of,
          computed_at: detail.computed_at,
          scenario_id: detail.scenario_id,
          sales_plan_id: detail.sales_plan_id,
          date_from: detail.date_from,
          date_to: detail.date_to,
        },
      },
      results,
    },
    null,
    1,
  ),
)
await browser.close()
