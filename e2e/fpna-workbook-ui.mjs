// F24 through the real UI and backend: import the original workbook, preview, save the sales plan, submit
// (maker) and approve (checker), generate the forecast, check collections month by month, reload, check again.
// Each step reports PASS, FAIL or BLOCKED with what the page said. Synthetic data on the local server only.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const MAKER = process.env.MAKER ?? 'admin'
const CHECKER = process.env.CHECKER ?? 'pm'
const WORKBOOK =
  process.env.WORKBOOK ??
  '/Users/hirelexainfotech/Documents/GitHub/Implementation_References/Marketing Projections for 6 Months.xlsx'
const EXPECTED = {
  '2026-11': ['5252075.00', '0.00', '0.00', '5252075.00'],
  '2026-12': ['4757850.00', '5252075.00', '0.00', '10009925.00'],
  '2027-01': ['4918425.00', '4757850.00', '13130187.50', '22806462.50'],
  '2027-02': ['5148550.00', '4918425.00', '14840475.00', '24907450.00'],
  '2027-03': ['5037350.00', '5148550.00', '18133612.50', '28319512.50'],
  '2027-04': ['5148550.00', '5037350.00', '22256725.00', '32442625.00'],
  '2027-05': ['0.00', '5148550.00', '16930925.00', '22079475.00'],
  '2027-06': ['0.00', '0.00', '17865025.00', '17865025.00'],
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const results = []
const step = async (name, fn) => {
  try {
    const note = await fn()
    results.push({ name, result: 'PASS', note })
    console.log('PASS   ', name, note ?? '')
    return true
  } catch (e) {
    const blocked = /blocked/i.test(String(e.message))
    results.push({
      name,
      result: blocked ? 'BLOCKED' : 'FAIL',
      note: String(e.message).split('\n')[0].slice(0, 220),
    })
    console.log(
      blocked ? 'BLOCKED' : 'FAIL   ',
      name,
      '|',
      String(e.message).split('\n')[0].slice(0, 220),
    )
    return false
  }
}
async function session(role) {
  const page = await (
    await browser.newContext({ viewport: { width: 1440, height: 1600 } })
  ).newPage()
  await page.goto(`${APP}/sign-in`)
  await page.locator('input[name=email]').fill(creds[role].email)
  await page.locator('input[name=password]').fill(creds[role].password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.includes('sign-in'))
  return page
}
const num = (t) => t.replace(/[₹,\s]/g, '')
const maker = await session(MAKER)
let planUrl = ''
let ok = await step('import the original workbook and map its columns', async () => {
  await maker.goto(`${APP}/crm/sales/planning/transfer`, { waitUntil: 'networkidle' })
  await maker.locator('input[type=file]').setInputFiles(WORKBOOK)
  await maker.getByText('2 · Map the columns').waitFor({ timeout: 20000 })
})
if (ok)
  ok = await step('preview the sales plan from the workbook', async () => {
    await maker.locator('input[type=month]').fill('2026-11')
    await maker.getByRole('button', { name: 'Preview import' }).click()
    try {
      await maker.getByText('3 · Review the preview').waitFor({ timeout: 90000 })
    } catch {
      throw new Error(
        'BLOCKED: the server did not return a preview (the uploaded file is not scanned or the import is refused)',
      )
    }
    return (
      await maker
        .getByRole('heading', { name: '3 · Review the preview' })
        .locator('xpath=..')
        .innerText()
    )
      .replace(/\s+/g, ' ')
      .slice(0, 200)
  })
if (ok)
  ok = await step('save the sales plan as a draft', async () => {
    const create = maker.getByRole('button', { name: 'Create draft plan' })
    if (await create.isDisabled()) {
      const why =
        (await maker.locator('main').innerText()).match(/The plan sells[^\n]*/)?.[0] ??
        'the preview accepted no rows'
      throw new Error(`BLOCKED: the server refuses the plan (${why})`)
    }
    await create.click({ force: true })
    const saved = await Promise.race([
      maker
        .getByRole('button', { name: /Open draft/ })
        .first()
        .waitFor({ timeout: 20000 })
        .then(() => true),
      maker
        .getByRole('alert')
        .first()
        .waitFor({ timeout: 20000 })
        .then(() => false),
    ]).catch(() => false)
    if (!saved) {
      const msg = (await maker.getByRole('alert').allInnerTexts())
        .join(' ')
        .replace(/\s+/g, ' ')
        .slice(0, 160)
      const why = (await maker.locator('main').innerText()).match(/The plan sells[^\n]*/)?.[0] ?? ''
      throw new Error(`BLOCKED: the server did not save the plan: ${msg} ${why}`)
    }
    await maker
      .getByRole('button', { name: /Open draft/ })
      .first()
      .click()
    await maker.waitForURL(/\/crm\/sales\/planning\/[0-9a-f-]{36}/, { timeout: 20000 })
    planUrl = maker.url()
    const txt = await maker.locator('main').innerText()
    if (!/18/.test(txt)) throw new Error('the saved plan does not show 18 units')
    return planUrl
  })
if (ok)
  ok = await step('totals: 18 units, 37,800 sq ft, ₹30,26,28,000', async () => {
    const t = (await maker.locator('main').innerText()).replace(/,/g, '')
    for (const want of ['37800', '302628000'])
      if (!t.replace(/₹/g, '').includes(want) && !t.includes('30,26,28,000'))
        throw new Error(`${want} not shown`)
  })
if (ok)
  ok = await step('submit the plan (maker)', async () => {
    await maker
      .getByRole('button', { name: /^Submit/i })
      .first()
      .click()
    const dlg = maker.getByRole('dialog')
    if (await dlg.count()) {
      await dlg.locator('textarea').first().fill('Workbook acceptance submission')
      await dlg
        .getByRole('button', { name: /Confirm|Submit/ })
        .last()
        .click()
    }
    await maker.waitForTimeout(1500)
  })
if (ok) {
  const checker = await session(CHECKER)
  ok = await step('approve the plan (checker, a different person)', async () => {
    await checker.goto(planUrl, { waitUntil: 'networkidle' })
    await checker
      .getByRole('button', { name: /^Approve/i })
      .first()
      .click()
    const dlg = checker.getByRole('dialog')
    if (await dlg.count()) {
      await dlg.locator('textarea').first().fill('Workbook acceptance approval')
      await dlg
        .getByRole('button', { name: /Confirm|Approve/ })
        .last()
        .click()
    }
    await checker.waitForTimeout(1500)
    const t = await checker.locator('main').innerText()
    if (!/approved|active/i.test(t)) throw new Error('the plan is not shown as approved')
  })
}
if (ok)
  await step('collections month by month on Cash inflows, before and after a refresh', async () => {
    const read = async () => {
      await maker.goto(`${APP}/crm/finance/fpna/inflows?fy=2026`, { waitUntil: 'networkidle' })
      await maker.waitForTimeout(2500)
      const sel = maker.getByLabel('Sales plan').first()
      if (await sel.count()) await sel.selectOption({ index: 0 })
      await maker.waitForTimeout(1500)
      const rows = await maker
        .locator('section[aria-label="Planned sales collections"] tbody tr')
        .allInnerTexts()
      const got = {}
      for (const r of rows) {
        const cells = r.split('\t').map((c) => c.trim())
        const m = new Date(`1 ${cells[0]}`)
        if (Number.isNaN(m.getTime())) continue
        got[`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`] = cells
          .slice(1, 5)
          .map(num)
      }
      return got
    }
    const wrong = (got) =>
      Object.entries(EXPECTED).flatMap(([m, want]) => {
        const g = got[m]
        if (!g) return [`${m}: missing`]
        return want.flatMap((w, i) =>
          Number(g[i]) !== Number(w) ? [`${m} col${i}: ${g[i]} ≠ ${w}`] : [],
        )
      })
    const first = wrong(await read())
    if (first.length)
      throw new Error(`${first.length} differences, e.g. ${first.slice(0, 3).join('; ')}`)
    await maker.reload({ waitUntil: 'networkidle' })
    const second = wrong(await read())
    if (second.length) throw new Error(`after refresh ${second.length} differences`)
    return 'all eight months match, before and after refresh'
  })
await browser.close()
fs.writeFileSync('e2e/fpna-workbook-ui-results.json', JSON.stringify(results, null, 1))
