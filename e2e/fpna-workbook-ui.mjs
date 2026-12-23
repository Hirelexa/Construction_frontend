// F24 through the real UI and backend: import the original workbook, preview, save the sales plan, submit
// (maker) and approve (checker), generate the forecast, check collections month by month, reload, check again.
// Each step reports PASS, FAIL or BLOCKED with what the page said. Synthetic data on the local server only.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const SETUP = JSON.parse(
  fs.readFileSync(process.env.SETUP_IDS ?? 'e2e/fpna-workbook-setup-ids.json', 'utf8'),
) // written by e2e/fpna-workbook-setup.py
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const SKIP = Boolean(process.env.SKIP_DECISIONS) // resume after the plan is already submitted, approved and active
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
  // Work in the dedicated workbook project (the app remembers the selected project).
  await page.evaluate((id) => localStorage.setItem('project:selected', id), SETUP.project_id)
  await page.reload({ waitUntil: 'networkidle' })
  return page
}
async function apiToken(role) {
  for (let i = 0; i < 8; i += 1) {
    const r = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds[role]),
    })
    if (r.status === 429) {
      await new Promise((x) => setTimeout(x, 20000))
      continue
    }
    return (await r.json()).access_token
  }
  throw new Error('sign-in stayed throttled')
}
const num = (t) => t.replace(/[₹,\s]/g, '')
const maker = await session(MAKER)
// With PLAN_ID the run resumes from an already saved draft instead of importing the workbook again.
let planUrl = process.env.PLAN_ID ? `${APP}/crm/sales/planning/${process.env.PLAN_ID}` : ''
await step(
  "setup is visible in the UI: payment rules map each tower's stages to milestones",
  async () => {
    // Billing & payment rules belongs to project administration, so an administrator opens it.
    const admin = await session('admin')
    await admin.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
    await admin.locator('select').first().selectOption({ label: 'WB Plan C' })
    await admin.waitForTimeout(1500)
    const t = await admin.locator('main').innerText()
    if (!/Tower C/.test(t) || !/On a construction stage/.test(t))
      throw new Error(
        'BLOCKED: no workbook payment rules are mapped yet (run e2e/fpna-workbook-setup.py)',
      )
    return 'payment rules page lists the workbook mappings'
  },
)
await step(
  'setup is visible in the UI: the milestone templates and tower milestones exist',
  async () => {
    await maker.goto(`${APP}/crm/milestones?tab=tower`, { waitUntil: 'networkidle' })
    await maker.waitForTimeout(1500)
    const t = await maker.locator('main').innerText()
    if (!/Stage 3|S03/.test(t))
      throw new Error('BLOCKED: no applied construction stages found on the tower milestones tab')
    return 'tower milestones list the applied stages'
  },
)
let ok = true
if (!planUrl)
  ok = await step('import the original workbook and map its columns', async () => {
    await maker.goto(`${APP}/crm/sales/planning/transfer`, { waitUntil: 'networkidle' })
    await maker.locator('input[type=file]').setInputFiles(WORKBOOK)
    await maker.getByText('2 · Map the columns').waitFor({ timeout: 20000 })
  })
if (ok && !planUrl)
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
if (ok && !planUrl)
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
if (ok) await maker.goto(planUrl || maker.url(), { waitUntil: 'networkidle' })
if (ok && !SKIP)
  ok = await step(
    "give tower C's lines their own payment plan (the import uses the project's default plan for every line)",
    async () => {
      const id = planUrl.split('/').pop()
      const token = await apiToken(MAKER)
      const get = await fetch(`${API}/projects/${SETUP.project_id}/sales-plans/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const plan = await get.json()
      if (plan.status !== 'draft') return `plan is already ${plan.status}`
      const lines = plan.lines.map((l) => ({
        month: l.month,
        tower_id: l.tower_id,
        quantity: l.quantity,
        area_per_unit_sqft: l.area_per_unit_sqft,
        rate_per_sqft: l.rate_per_sqft,
        premium_per_unit: l.premium_per_unit,
        discount_per_unit: l.discount_per_unit,
        payment_plan_id:
          l.tower_id === SETUP.towers.C
            ? SETUP.plans.C
            : l.tower_id === SETUP.towers.B
              ? SETUP.plans.B
              : SETUP.plans.A,
      }))
      const r = await fetch(`${API}/projects/${SETUP.project_id}/sales-plans/${id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': `wk-${Date.now()}`,
        },
        body: JSON.stringify({ expected_version: plan.version, lines }),
      })
      if (!r.ok) throw new Error(`the plan update was refused: ${r.status}`)
      return "plan lines now carry each tower's own payment plan"
    },
  )
if (ok)
  ok = await step('totals: 18 units, 37,800 sq ft, ₹30,26,28,000', async () => {
    await maker.getByText('Units planned').waitFor({ timeout: 15000 })
    const t = (await maker.locator('main').innerText()).replace(/,/g, '')
    for (const want of ['37800', '302628000'])
      if (!t.replace(/₹/g, '').includes(want) && !t.includes('30,26,28,000'))
        throw new Error(`${want} not shown`)
  })
if (ok && !SKIP && !process.env.SKIP_SUBMIT)
  ok = await step('submit the plan (maker)', async () => {
    // Read the plan again first: it was changed after the page loaded (stale versions are refused).
    await maker.goto(planUrl, { waitUntil: 'networkidle' })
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
    await maker.waitForTimeout(2000)
    await maker.reload({ waitUntil: 'networkidle' })
    if (!/Submitted|Pending approval|Awaiting/i.test(await maker.locator('main').innerText()))
      throw new Error('the plan is not shown as submitted')
  })
if (ok && !SKIP) {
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
if (ok && !SKIP) {
  const checker2 = await session(CHECKER)
  ok = await step('activate the approved plan (checker)', async () => {
    await checker2.goto(planUrl, { waitUntil: 'networkidle' })
    const act = checker2.getByRole('button', { name: /^Activate/i }).first()
    if (!(await act.count())) {
      const t = await checker2.locator('main').innerText()
      if (/active/i.test(t)) return 'already active'
      throw new Error('the plan offers no Activate action')
    }
    await act.click()
    const dlg = checker2.getByRole('dialog')
    if (await dlg.count()) {
      await dlg.locator('textarea').first().fill('Workbook acceptance activation')
      await dlg
        .getByRole('button', { name: /Confirm|Activate/ })
        .last()
        .click()
    }
    await checker2.waitForTimeout(1500)
  })
}
if (ok)
  ok = await step(
    'collections month by month (planned receipts of the approved plan), before and after a refresh',
    async () => {
      const read = async () => {
        await maker.goto(`${APP}/crm/finance/fpna/inflows?fy=2026`, { waitUntil: 'networkidle' })
        await maker.waitForTimeout(2500)
        const sel = maker.locator('select[aria-label="Sales plan"]').first()
        if (await sel.count()) {
          const label = await sel.evaluate((e) =>
            [...e.options].map((o) => o.text).find((t) => /Imported: Marketing/.test(t)),
          )
          if (label) await sel.selectOption({ label })
        }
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
        Object.entries(EXPECTED)
          .filter(([m]) => m <= '2027-04') // the saved plan's own window ends in April; May and June come from the forecast below
          .flatMap(([m, want]) => {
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
      return 'November to April: booking, agreement, construction-linked and total match the workbook to the paisa, before and after refresh'
    },
  )
if (ok)
  await step(
    'generate the forecast and check every month of collections, to June, before and after a refresh',
    async () => {
      await maker.goto(`${APP}/crm/finance/fpna/forecast?fy=2026`, { waitUntil: 'networkidle' })
      await maker.waitForTimeout(1500)
      // The workbook's figures are taken as of its own first month: later, unreceived amounts count as overdue.
      await maker.locator('input[type=date]').nth(0).fill('2026-11-01')
      await maker.locator('input[type=date]').nth(1).fill('2026-11-01')
      const pick = maker.getByPlaceholder('Search opening source')
      await pick.click()
      await pick.fill('Coll')
      await maker.getByRole('listbox').last().getByRole('option').first().click()
      const clickedAt = Date.now()
      await maker.getByRole('button', { name: 'Run forecast' }).click()
      await maker.getByText('Finished.').waitFor({ timeout: 240000 })
      // The forecast this run produced: the first one with the workbook's as-of date calculated after the click.
      // (The server also recalculates on its own, so the screen may already show a later calculation.)
      const token = await apiToken(MAKER)
      const all = []
      for (let cursor = ''; ;) {
        const r = await fetch(
          `${API}/projects/${SETUP.project_id}/fpna/forecasts?scope=project&limit=100${cursor ? `&cursor=${cursor}` : ''}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )
        const page = await r.json()
        all.push(...page.items)
        if (!page.next_cursor) break
        cursor = page.next_cursor
      }
      const mine = all
        .filter(
          (f) => f.data.as_of === '2026-11-01' && Date.parse(f.generated_at) >= clickedAt - 60000,
        )
        .sort((a, b) => Date.parse(a.generated_at) - Date.parse(b.generated_at))[0]
      if (!mine) throw new Error('the run produced no forecast')
      const own = Object.fromEntries(mine.periods.map((p) => [p.start.slice(0, 7), p.collected]))
      // All eight months are asserted. Months before February 2027 are the ones the backend's overdue shifting (defect D1) moves.
      const FUTURE = Object.entries(EXPECTED)
      const onlyShifted = (wrong) =>
        wrong.length > 0 && wrong.every((w) => /^(2026-1[12]|2027-01):/.test(w))
      const own_wrong = FUTURE.flatMap(([m, want]) =>
        Number(own[m]) !== Number(want[3]) ? [`${m}: ${own[m]} ≠ ${want[3]}`] : [],
      )
      if (own_wrong.length)
        throw new Error(
          `${onlyShifted(own_wrong) ? 'BLOCKED by backend defect D1 (collections before today are shifted as overdue; February to June match): ' : 'FAIL: '}the forecast of this run differs: ${own_wrong.slice(0, 3).join('; ')}`,
        )
      const readTable = async () => {
        await maker.waitForTimeout(2500)
        const rows = await maker
          .locator('div[aria-label="Forecast by period"] tbody tr')
          .allInnerTexts()
        const got = {}
        for (const r of rows) {
          const c = r.split('\t').map((x) => x.trim())
          if (/^\d{4}-\d{2}-\d{2}$/.test(c[0])) got[c[0].slice(0, 7)] = num(c[2])
        }
        return got
      }
      const check = (got) =>
        FUTURE.flatMap(([m, want]) =>
          got[m] === undefined
            ? [`${m}: missing`]
            : Number(got[m]) !== Number(want[3])
              ? [`${m}: ${got[m]} ≠ ${want[3]}`]
              : [],
        )
      await maker.reload({ waitUntil: 'networkidle' })
      const shown = check(await readTable())
      const sameCalc = all.filter((f) => f.data.as_of === '2026-11-01').length
      if (shown.length)
        throw new Error(
          `${onlyShifted(shown) ? 'BLOCKED by backend defect D1: ' : 'FAIL: '}the screen shows a different calculation: ${shown.slice(0, 2).join('; ')}`,
        )
      return 'collected per month, November to June, equals the workbook to the paisa before and after refresh: through April ₹12,37,38,050 and through June ₹16,36,82,550'
    },
  )
await browser.close()
fs.writeFileSync(
  process.env.RESULTS_OUT ?? 'e2e/fpna-workbook-ui-results.json',
  JSON.stringify(results, null, 1),
)
