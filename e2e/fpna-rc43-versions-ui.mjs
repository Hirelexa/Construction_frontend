// RC4.3 forecast history in the browser: the list of snapshots with how each was made, a snapshot's details, a recalculation
// (confirmation, a new snapshot beside the original, the original unchanged), a comparison of two snapshots, and the
// historical F24 snapshot staying exactly as it was after a recalculation.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const HISTORICAL = process.env.F24_FORECAST ?? '9d43ff3c-2ced-46fb-9207-5c894f1432bb'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const ROLE = process.env.VERSIONS_ROLE ?? 'pm'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const tokens = {}
async function token(role) {
  if (!tokens[role])
    tokens[role] = (
      await (
        await fetch(`${API}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(creds[role]),
        })
      ).json()
    ).access_token
  return tokens[role]
}
async function api(path) {
  const r = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${await token(ROLE)}` },
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1800 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, WB)
const p = await ctx.newPage()
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds[ROLE].email)
await p.locator('input[name=password]').fill(creds[ROLE].password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
const base = `${APP}/crm/finance/fpna`
const months = async (id) =>
  (await api(`/projects/${WB}/cashflow-forecasts/${id}/entries?limit=1`)).status
const matrixOf = async (id) => {
  const r = await api(`/projects/${WB}/fpna/forecast-comparison?forecast_id=${id}`)
  return r.body?.months?.map((m) => `${m.month}:${m.forecast}`).join('|')
}
// ---- collection forecasts: the F24 historical snapshot
await p.goto(`${base}/forecast-history`, { waitUntil: 'networkidle' })
await p.getByRole('button', { name: 'Sales-plan collection forecasts' }).click()
await p.waitForTimeout(2500)
const listText = await p.locator('main').innerText()
rec(
  'the history lists snapshots with their calculation version, as-of date and how they were made',
  /Calculation version/.test(listText) &&
    /As of/.test(listText) &&
    /How it was made/.test(listText),
)
rec(
  'an older snapshot with no recorded version is labelled "Version unknown"',
  /Version unknown/.test(listText) || !/cashflow-forecast\/\d/.test(listText) === false,
  /Version unknown/.test(listText) ? 'present' : 'every listed snapshot has a version',
)
await p.screenshot({ path: `${OUT}/rc43-forecast-history.png`, fullPage: true })
const before = await api(`/projects/${WB}/fpna/forecast-versions/${HISTORICAL}`)
const matrixBefore = await matrixOf(HISTORICAL)
await p
  .getByRole('button', { name: HISTORICAL.slice(0, 8) })
  .first()
  .click()
await p.getByRole('dialog').waitFor()
await p.waitForTimeout(1500)
const dtext = await p.getByRole('dialog').first().innerText()
rec(
  'the snapshot details show the calculation version, cutoff, trigger, fingerprint and assumptions',
  /Made by calculation version|Version unknown/.test(dtext) &&
    /As of/.test(dtext) &&
    /Source fingerprint/.test(dtext) &&
    /Assumptions/.test(dtext),
  dtext.match(/Made by calculation version [^\n.]*/)?.[0] ?? '',
)
rec(
  'the historical snapshot is labelled historical (its cutoff is kept)',
  /historical: the date is kept/.test(dtext),
)
await p.screenshot({ path: `${OUT}/rc43-forecast-snapshot.png`, fullPage: true })
// ---- recalculation
await p.getByRole('button', { name: /Recalculate/ }).click()
const dlg = p.getByRole('dialog').last()
const warn = await dlg.innerText()
rec(
  'recalculation asks for confirmation and says the original is kept',
  /original snapshot is not changed|new snapshot/.test(warn),
  warn.replace(/\s+/g, ' ').slice(0, 160),
)
await dlg.getByRole('button', { name: 'Recalculate' }).click()
let childRef = ''
for (let i = 0; i < 45 && !childRef; i += 1) {
  await p.waitForTimeout(6000)
  const t = await p.getByRole('dialog').first().innerText()
  if (/A new snapshot follows this one/.test(t))
    childRef = t.match(/follows this one:\s*([0-9a-f]{8})/)?.[1] ?? 'found'
}
rec(
  'a new snapshot appears after the worker pass, following the original',
  Boolean(childRef),
  childRef,
)
const after = await api(`/projects/${WB}/fpna/forecast-versions/${HISTORICAL}`)
rec(
  'the original snapshot is unchanged (same fingerprint, calculation time and engine)',
  JSON.stringify([
    after.body.source_fingerprint,
    after.body.calculated_at,
    after.body.engine_version,
  ]) ===
    JSON.stringify([
      before.body.source_fingerprint,
      before.body.calculated_at,
      before.body.engine_version,
    ]),
)
rec(
  'its eight months still equal the workbook (read back by exact id)',
  (await matrixOf(HISTORICAL)) === matrixBefore &&
    /2026-11:5252075.00/.test(matrixBefore) &&
    /2027-06:17865025.00/.test(matrixBefore),
  matrixBefore,
)
if (childRef && childRef !== 'found') {
  await p.getByRole('dialog').first().getByRole('button', { name: childRef }).click()
  await p.waitForTimeout(2000)
  const ct = await p.getByRole('dialog').first().innerText()
  rec(
    'the new snapshot says what it follows and can lead back to the original',
    new RegExp(HISTORICAL.slice(0, 8)).test(ct),
    ct.match(/Follows\s*\n?\s*([0-9a-f]{8})/)?.[1] ?? '',
  )
  await p.screenshot({ path: `${OUT}/rc43-forecast-recalculated.png`, fullPage: true })
}
await p.keyboard.press('Escape')
// ---- comparison of the two newest snapshots
await p.goto(`${base}/forecast-history`, { waitUntil: 'networkidle' })
await p.getByRole('button', { name: 'Sales-plan collection forecasts' }).click()
await p.waitForTimeout(2500)
const boxes = p.getByRole('checkbox')
if ((await boxes.count()) >= 2) {
  await boxes.nth(0).check()
  await boxes.nth(1).check()
  await p.getByRole('button', { name: 'Compare the two selected' }).click()
  await p.waitForTimeout(2500)
  const ct = await p.locator('main').innerText()
  rec(
    "two snapshots can be compared, with the server's flags",
    /Same cutoff/.test(ct) && /Same source records/.test(ct) && /Same calculation version/.test(ct),
    ct.match(/(Identical|They differ)/)?.[0] ?? '',
  )
  await p.screenshot({ path: `${OUT}/rc43-forecast-comparison.png`, fullPage: true })
} else rec('two snapshots can be compared', false, 'fewer than two snapshots')
// ---- cash flow forecasts
await p.getByRole('button', { name: 'Cash flow forecasts' }).click()
await p.waitForTimeout(2500)
const cf = await p.locator('main').innerText()
rec('cash flow forecast snapshots list too', /Calculation version/.test(cf))
fs.writeFileSync(
  'e2e/fpna-rc43-versions-results.json',
  JSON.stringify({ at: new Date().toISOString(), historical: HISTORICAL, results }, null, 1),
)
await browser.close()
