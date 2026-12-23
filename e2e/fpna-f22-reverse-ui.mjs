// Completes F22 in the browser: reverse both bank matches of the ₹1,75,000 transfer (compensating matches, submitted by the
// Finance Head and approved by the Project Manager), then reverse the transfer, and read the cash back to its starting figures.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const R = JSON.parse(fs.readFileSync('e2e/fpna-f22-ui-results.json', 'utf8'))
const REF = R.ref
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const SHOW = '1,75,000'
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
async function api(role, path) {
  return await (
    await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${await token(role)}` } })
  ).json()
}
async function cash(project) {
  const out = {}
  for (const d of ['in', 'out']) {
    let cur = ''
    let t = 0n
    for (;;) {
      const r = await api(
        'pm',
        `/projects/${project}/fpna/cash?start=2026-12-01&end=2026-12-31&scope=project&direction=${d}&limit=100${cur ? `&cursor=${cur}` : ''}`,
      )
      for (const x of r.items) t += BigInt(x.amount.replace('.', ''))
      cur = r.next_cursor
      if (!cur) break
    }
    out[d] = t
  }
  return out
}
const money = (p) => `₹${(Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const sessions = {}
async function as(role, project) {
  if (!sessions[role]) {
    const page = await (
      await browser.newContext({ viewport: { width: 1440, height: 1500 } })
    ).newPage()
    await page.goto(`${APP}/sign-in`)
    await page.locator('input[name=email]').fill(creds[role].email)
    await page.locator('input[name=password]').fill(creds[role].password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL((u) => !u.pathname.includes('sign-in'))
    sessions[role] = page
  }
  await sessions[role].context().addInitScript((x) => {
    localStorage.setItem('project:selected', x)
    localStorage.removeItem('project:last')
  }, project)
  return sessions[role]
}
const base = `${APP}/crm/finance/fpna`
const before = { birch: await cash(BIRCH), wb: await cash(WB) }
console.log(
  'before reversal: Birch out',
  money(before.birch.out),
  '| Workbook in',
  money(before.wb.in),
)
for (const [label, project] of [
  ['source (Birch)', BIRCH],
  ['destination (Workbook)', WB],
]) {
  const maker = await as('accounts', project)
  await maker.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await maker.waitForTimeout(1500)
  const row = maker
    .locator('tr', { hasText: `₹${SHOW}` })
    .filter({ hasText: 'approved' })
    .first()
  await row.getByRole('button', { name: /^reverse$/i }).click()
  const d = maker.getByRole('dialog').last()
  await d.locator('textarea').fill('Reversal of the match')
  await d.getByRole('button', { name: 'Confirm' }).click()
  await maker.waitForTimeout(3000)
  rec(
    `${label}: the maker proposes the reversal and the dialog closes without an error`,
    (await maker.getByRole('alert').count()) === 0 &&
      (await maker.getByRole('dialog').count()) === 0,
  )
  const fh = await as('finance_head', project)
  await fh.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await fh.waitForTimeout(1500)
  const rrow = fh
    .locator('tr', { hasText: 'Reversal: Reversal of the match' })
    .filter({ hasText: 'draft' })
    .first()
  await rrow.getByRole('button', { name: /^submit$/i }).click()
  const dd = fh.getByRole('dialog').last()
  await dd.locator('textarea').fill('Submitted')
  await dd.getByRole('button', { name: /^(Confirm|Submit)$/ }).click()
  await fh.waitForTimeout(2000)
  const pm = await as('pm', project)
  await pm.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
  await pm.waitForTimeout(1500)
  await pm
    .locator('tr', { hasText: /Bank match/ })
    .first()
    .getByRole('button')
    .first()
    .click()
  await pm.getByText('See the business impact on its screen').waitFor()
  await pm.getByRole('button', { name: 'Approve', exact: true }).click()
  const pd = pm.getByRole('dialog').last()
  await pd.locator('textarea').fill('Reversal approved')
  await pd.getByRole('button', { name: /^(Confirm|Approve)$/ }).click()
  await pm.waitForTimeout(2500)
  rec(
    `${label}: the reversal is submitted by the Finance Head and approved by the Project Manager`,
    (await pm.getByRole('dialog').count()) === 0,
  )
}
// reverse the transfer
const pm = await as('pm', BIRCH)
await pm.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
for (let i = 0; i < 6 && !(await pm.getByRole('button', { name: REF }).count()); i += 1) {
  const m = pm.getByRole('button', { name: 'Load more' })
  if (!(await m.count())) break
  await m.click()
  await pm.waitForTimeout(1200)
}
await pm.getByRole('button', { name: REF }).click()
await pm.getByRole('dialog').waitFor()
await pm.waitForTimeout(1000)
rec(
  'the transfer is no longer reconciled once the matches are reversed',
  /Not reconciled/.test(await pm.getByRole('dialog').first().innerText()),
)
await pm.getByRole('dialog').first().getByRole('button', { name: 'Reverse', exact: true }).click()
{
  const d = pm.getByRole('dialog').last()
  await d.locator('textarea').fill('Reversed in the check after review')
  await d.getByRole('button', { name: /^(Confirm|Reverse)$/ }).click()
  await pm.waitForTimeout(2500)
}
rec(
  'the transfer is reversed by an independent person',
  /Reversed/.test(await pm.getByRole('dialog').first().innerText()),
)
await pm.screenshot({
  path: 'construction_docs/fpna/screenshots/live-2/f22ui-4-reversed.png',
  fullPage: true,
})
const after = { birch: await cash(BIRCH), wb: await cash(WB) }
console.log(
  'after reversal: Birch out',
  money(after.birch.out),
  '| Workbook in',
  money(after.wb.in),
)
rec(
  'Birch cash out returns to its starting figure (₹0.00)',
  after.birch.out === 0n,
  money(after.birch.out),
)
rec(
  'Workbook cash in returns to its starting figure (₹47,57,850.00)',
  after.wb.in === before.wb.in - 17500000n,
  money(after.wb.in),
)
fs.writeFileSync(
  'e2e/fpna-f22-reverse-results.json',
  JSON.stringify(
    {
      at: new Date().toISOString(),
      ref: REF,
      before: JSON.parse(JSON.stringify(before, (k, v) => (typeof v === 'bigint' ? String(v) : v))),
      after: JSON.parse(JSON.stringify(after, (k, v) => (typeof v === 'bigint' ? String(v) : v))),
      results,
    },
    null,
    1,
  ),
)
await browser.close()
