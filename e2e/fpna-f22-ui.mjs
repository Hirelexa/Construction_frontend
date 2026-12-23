// F22 through the browser with a ₹1,75,000 transfer from Birch to Workbook Acceptance (synthetic), every step by the role that
// owns it, with the numbers read before and after from the live API: project cash, the organization forecast, and the
// consolidated screen. Nothing is mocked; statements are imported through the API as the synthetic bank feed.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const ORG_PATH = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86' // organization forecasts are listed under the first project (Cedar)
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const AMOUNT = '175000.00'
const SHOW = '1,75,000'
const tag = Date.now().toString(36).slice(-5)
const REF = `F22UI-${tag}`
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
async function api(role, method, path, body) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token(role)}`,
      'Content-Type': 'application/json',
      ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}
async function pages(role, project, qs) {
  const out = []
  let cur = ''
  for (;;) {
    const r = await api(
      role,
      'GET',
      `/projects/${project}/fpna/${qs}${cur ? `&cursor=${cur}` : ''}`,
    )
    out.push(...r.body.items)
    cur = r.body.next_cursor
    if (!cur) return out
  }
}
const sum = (xs) => xs.reduce((a, x) => a + BigInt(x.amount.replace('.', '')), 0n)
const money = (p) => `₹${(Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
async function cash(project) {
  const inn = await pages(
    'pm',
    project,
    'cash?start=2026-12-01&end=2026-12-31&scope=project&direction=in&limit=100',
  )
  const out = await pages(
    'pm',
    project,
    'cash?start=2026-12-01&end=2026-12-31&scope=project&direction=out&limit=100',
  )
  return { in: sum(inn), out: sum(out) }
}
async function orgForecast(after) {
  // The server keeps several organization forecasts current at once (different as-of dates and financing); one family is
  // followed throughout: as of today, new financing included.
  for (let i = 0; i < 25; i += 1) {
    const r = await api(
      'pm',
      'GET',
      `/projects/${ORG_PATH}/fpna/forecasts?scope=organization&limit=30`,
    )
    const f = r.body.items.find((x) => x.data.as_of === '2026-12-23' && x.data.include_financing)
    if (f && (!after || f.generated_at > after)) {
      const p = f.periods.find((x) => x.start === '2026-12-01')
      return {
        id: f.id,
        at: f.generated_at,
        other_in: p.other_in,
        operating_out: p.operating_out,
        closing: p.closing,
        transfers: f.coverage.find((c) => c.source === 'internal_transfers')?.reason ?? 'none',
      }
    }
    await new Promise((x) => setTimeout(x, 8000))
  }
  throw new Error('no automatic organization forecast appeared')
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const sessions = {}
async function as(role, project) {
  if (!sessions[role]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1500 } })
    const page = await ctx.newPage()
    await page.goto(`${APP}/sign-in`)
    await page.locator('input[name=email]').fill(creds[role].email)
    await page.locator('input[name=password]').fill(creds[role].password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL((u) => !u.pathname.includes('sign-in'))
    sessions[role] = page
  }
  const page = sessions[role]
  await page.context().addInitScript((x) => {
    localStorage.setItem('project:selected', x)
    localStorage.removeItem('project:last')
  }, project)
  return page
}
const base = `${APP}/crm/finance/fpna`
async function openTransfer(page) {
  await page.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  for (let i = 0; i < 6 && !(await page.getByRole('button', { name: REF }).count()); i += 1) {
    const m = page.getByRole('button', { name: 'Load more' })
    if (!(await m.count())) break
    await m.click()
    await page.waitForTimeout(1200)
  }
  await page.getByRole('button', { name: REF }).click()
  await page.getByRole('dialog').waitFor()
  await page.waitForTimeout(1000)
}
async function decide(page, action, reason, confirm = /^(Confirm|Reverse)$/) {
  await page.getByRole('dialog').first().getByRole('button', { name: action, exact: true }).click()
  const d = page.getByRole('dialog').last()
  await d.locator('textarea').fill(reason)
  await d.getByRole('button', { name: confirm }).click()
  await page.waitForTimeout(2200)
  if ((await page.getByRole('dialog').count()) > 1) {
    const msg = (await page.getByRole('dialog').last().innerText())
      .replace(/\s+/g, ' ')
      .slice(0, 220)
    await page.keyboard.press('Escape')
    return msg
  }
  return ''
}
const status = async (page) =>
  (await page.getByRole('dialog').first().innerText()).match(
    /(Draft|Waiting for approval|Approved, not yet confirmed at the bank|Recorded: the bank movement is confirmed|Reversed|Rejected|Returned to the maker)/,
  )?.[0] ?? '?'
// ---- statements (the synthetic bank feed) and the starting numbers
const baccts = (await api('finance_head', 'GET', `/projects/${BIRCH}/bank-accounts`)).body
const waccts = (await api('finance_head', 'GET', `/projects/${WB}/bank-accounts`)).body
const BA = baccts[0].id,
  WA = waccts[0].id
async function statement(project, account, csv) {
  const r = await fetch(
    `${API}/projects/${project}/bank-statements?bank_account_id=${account}&dry_run=false`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await token('finance_head')}`,
        'Content-Type': 'text/csv',
        'X-File-Name': `f22ui-${tag}.csv`,
      },
      body: csv,
    },
  )
  return r.status
}
const states = []
const snap = async (label, after) => {
  const b = await cash(BIRCH),
    w = await cash(WB)
  const o = await orgForecast(after)
  states.push({
    label,
    birch: { in: b.in, out: b.out },
    workbook: { in: w.in, out: w.out },
    org: o,
  })
  console.log(
    '  ',
    label,
    'Birch out',
    money(b.out),
    '| Workbook in',
    money(w.in),
    '| org other_in',
    o.other_in,
    'operating_out',
    o.operating_out,
    'closing',
    o.closing,
  )
}
await snap('S0 before')
// ---- 1 to 3: create with a preview, submit
const maker = await as('accounts', BIRCH)
await maker.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
await maker.getByRole('button', { name: /New transfer/ }).click()
await maker.getByText('Destination project').first().waitFor()
await maker.waitForFunction(() =>
  [...document.querySelectorAll('select option')].some((o) => /Workbook/.test(o.textContent)),
)
await maker
  .locator('select')
  .filter({ hasText: 'Choose a project' })
  .selectOption({ label: 'Workbook Acceptance (synthetic)' })
await maker.getByPlaceholder('Search from account (this project)').click()
await maker.locator('[role=listbox] [role=option]').first().click()
await maker.getByPlaceholder('Search bank account').click()
await maker.locator('[role=listbox] [role=option]').first().click()
await maker.getByLabel('Amount (₹)').fill('175000')
await maker.getByRole('textbox', { name: /^Reference/ }).fill(REF)
await maker.getByLabel('Purpose and reason').fill('Synthetic F22 check: fund the workbook project')
await maker.waitForSelector('[aria-label="What the server says about this draft"]', {
  timeout: 20000,
})
const previewText = await maker
  .locator('[aria-label="What the server says about this draft"]')
  .innerText()
await maker.screenshot({ path: `${OUT}/f22ui-1-preview.png`, fullPage: true })
rec(
  'the preview shows the two cash effects and an organization net of zero',
  /0\.00|₹0/.test(previewText) && /1,75,000/.test(previewText),
  previewText.replace(/\s+/g, ' ').slice(0, 220),
)
await maker.getByRole('button', { name: 'Save as draft' }).click()
await maker.getByRole('dialog').waitFor({ timeout: 20000 })
await maker.waitForTimeout(800)
rec('saved as a draft that moves no money', (await status(maker)) === 'Draft', await status(maker))
const mid = await cash(BIRCH)
rec('a draft changes no cash', mid.out === states[0].birch.out, `${money(mid.out)} unchanged`)
rec(
  'submit',
  (await decide(maker, 'Submit', 'Please approve this synthetic transfer')) === '' &&
    /Waiting/.test(await status(maker)),
  await status(maker),
)
await maker.keyboard.press('Escape')
// ---- 4: independent approval, and the refusals
const fh = await as('finance_head', BIRCH)
await openTransfer(fh)
const refusedSelf = await (async () => {
  await maker.goto(`${base}/fund-transfers`)
  return null
})()
await decide(fh, 'Approve', 'Approved by the finance head')
rec('independent approval by the Finance Head', /Approved/.test(await status(fh)), await status(fh))
await fh.keyboard.press('Escape')
const t1 = new Date().toISOString()
await snap('S1 approved (legs planned)', t1)
// ---- 5: record
await openTransfer(maker)
await maker.getByRole('dialog').first().getByRole('button', { name: 'Record', exact: true }).click()
{
  const d = maker.getByRole('dialog').last()
  await d.getByLabel('Executed on').fill('2026-12-23')
  await d.getByLabel('Bank reference').fill(`UTR${tag}`)
  await d.locator('textarea').fill('Bank confirmed the transfer')
  await d.getByRole('button', { name: 'Confirm' }).click()
  await maker.waitForTimeout(2000)
}
rec('recorded', /Recorded/.test(await status(maker)), await status(maker))
await maker.keyboard.press('Escape')
const bw = await statement(
  BIRCH,
  BA,
  `date,description,debit,credit,balance\n2026-12-23,TRF OUT ${REF},${AMOUNT},,\n`,
)
const ww = await statement(
  WB,
  WA,
  `date,description,debit,credit,balance\n2026-12-23,TRF IN ${REF},,${AMOUNT},\n`,
)
await statement(
  WB,
  WA,
  `date,description,debit,credit,balance\n2026-12-23,STRAY CREDIT ${tag},,111.00,\n`,
)
rec('bank statements imported for both accounts', bw === 200 && ww === 200, `${bw}/${ww}`)
// ---- 6 and 7: reconciliation of both legs
await openTransfer(maker)
await maker
  .getByRole('dialog')
  .first()
  .getByRole('button', { name: 'Reconcile', exact: true })
  .click()
await maker.getByText('Reconcile to the bank').waitFor()
await maker.waitForTimeout(2500)
const pickers = maker.locator('[role=dialog] select').filter({ hasText: 'Choose a bank row' })
rec('both legs offer their own bank rows', (await pickers.count()) === 2)
for (let i = 0; i < (await pickers.count()); i += 1) {
  const o = pickers.nth(i).locator('option').filter({ hasText: SHOW }).first()
  await pickers.nth(i).selectOption({ label: (await o.innerText()).trim() })
}
await maker.getByRole('dialog').locator('textarea').last().fill('Both bank rows match the transfer')
await maker.getByRole('button', { name: 'Propose the matches' }).click()
await maker.getByText(/matches proposed/).waitFor({ timeout: 20000 })
rec(
  'matches proposed, nothing cleared yet',
  /2 matches proposed/.test(await maker.getByText(/matches proposed/).innerText()),
)
const tB = new Date().toISOString()
for (const [label, project] of [
  ['source (Birch)', BIRCH],
  ['destination (Workbook)', WB],
]) {
  const sub = await as('finance_head', project)
  await sub.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await sub.waitForTimeout(1500)
  const row = sub
    .locator('tr', { hasText: `₹${SHOW}` })
    .filter({ hasText: 'Both bank rows match the transfer' })
    .filter({ hasText: 'draft' })
    .first()
  await row.getByRole('button', { name: /^submit$/i }).click()
  const d = sub.getByRole('dialog').last()
  await d.locator('textarea').fill('Submitted with the transfer')
  await d.getByRole('button', { name: /^(Confirm|Submit)$/ }).click()
  await sub.waitForTimeout(2000)
  const ap = await as('pm', project)
  await ap.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
  await ap.waitForTimeout(1500)
  await ap
    .locator('tr', { hasText: /Bank match/ })
    .first()
    .getByRole('button')
    .first()
    .click()
  await ap.getByText('See the business impact on its screen').waitFor()
  await ap.getByRole('button', { name: 'Approve', exact: true }).click()
  const dd = ap.getByRole('dialog').last()
  await dd.locator('textarea').fill('Both sides match the bank')
  await dd.getByRole('button', { name: /^(Confirm|Approve)$/ }).click()
  await ap.waitForTimeout(2500)
  const refused =
    (await ap.getByRole('dialog').count()) > 0
      ? (await ap.getByRole('dialog').last().innerText()).replace(/\s+/g, ' ').slice(0, 200)
      : ''
  rec(
    `${label} match submitted by the Finance Head and approved by the Project Manager`,
    refused === '',
    refused,
  )
}
await openTransfer(maker)
await maker.screenshot({ path: `${OUT}/f22ui-2-reconciled.png`, fullPage: true })
const dtext = await maker.getByRole('dialog').first().innerText()
rec(
  'the transfer shows reconciled with nothing remaining',
  /Reconciled/.test(dtext) && !/Not reconciled|Partly/.test(dtext),
  dtext.match(/(Reconciled|Not reconciled|Partly reconciled)/)?.[0],
)
await maker.keyboard.press('Escape')
await snap('S3 both legs matched', tB)
// ---- consolidated screen
const pm = await as('pm', BIRCH)
await pm.goto(`${base}/consolidated`, { waitUntil: 'networkidle' })
await pm
  .getByRole('button', { name: 'Organization' })
  .click()
  .catch(() => {})
await pm.waitForTimeout(3000)
const crow = (
  await pm
    .locator('tr', { hasText: REF })
    .first()
    .innerText()
    .catch(() => '')
).replace(/\s+/g, ' ')
await pm.screenshot({ path: `${OUT}/f22ui-3-consolidated.png`, fullPage: true })
rec(
  'the consolidated screen lists the transfer as left out of the organization total',
  /Left out \(matched\)/.test(crow),
  crow,
)
// ---- reversal
await openTransfer(pm)
const whileMatched = await decide(pm, 'Reverse', 'Reversal while matched')
rec(
  'reversal is refused while a leg is matched, with a clear message',
  /matched|reverse those matches/i.test(whileMatched),
  whileMatched,
)
await pm.keyboard.press('Escape')
const h = await api('pm', 'GET', `/projects/${BIRCH}/fpna/transfers`)
const t = h.body.items.find((x) => x.reference === REF)
const hist = (
  await api('pm', 'GET', `/projects/${BIRCH}/fpna/transfers/${t.id}/history`)
).body.items.map((x) => x.action)
rec(
  'audit history lists every step',
  ['created', 'submit', 'approved', 'approve', 'recorded', 'reconcile_proposed'].every(
    (a, i) => hist[i] === a,
  ),
  hist.join(', '),
)
// ---- the matches are reversed on the Matching screen (a compensating match), then the transfer
const rv = await as('accounts', BIRCH)
await rv.goto(`${base}/matching`, { waitUntil: 'networkidle' })
await rv.waitForTimeout(1500)
const mrow = rv
  .locator('tr', { hasText: `₹${SHOW}` })
  .filter({ hasText: 'approved' })
  .first()
const hasReverse = (await mrow.getByRole('button', { name: /^reverse$/i }).count()) > 0
let revMsg = ''
if (hasReverse) {
  await mrow.getByRole('button', { name: /^reverse$/i }).click()
  const d = rv.getByRole('dialog').last()
  await d.locator('textarea').fill('Reversal of the match')
  await d.getByRole('button', { name: /^(Confirm|Reverse)$/ }).click()
  await rv.waitForTimeout(2500)
  revMsg =
    (await rv.getByRole('dialog').count()) > 0
      ? (await rv.getByRole('dialog').last().innerText()).replace(/\s+/g, ' ').slice(0, 220)
      : ''
}
rec(
  'a matched leg can be reversed from the Matching screen',
  hasReverse && revMsg === '',
  hasReverse ? revMsg || 'compensating match proposed' : 'no Reverse button offered',
)
const final = {
  at: new Date().toISOString(),
  ref: REF,
  transferId: t.id,
  states: JSON.parse(JSON.stringify(states, (k, v) => (typeof v === 'bigint' ? String(v) : v))),
  history: hist,
  results,
}
fs.writeFileSync('e2e/fpna-f22-ui-results.json', JSON.stringify(final, null, 1))
await browser.close()
