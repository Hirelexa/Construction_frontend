// RC4.3 bank match maker-checker through real browser sessions of independent synthetic users, on Birch: the Accounts Maker
// prepares a draft, corrects it, submits; the Finance Head returns it with a comment; the maker corrects and resubmits; the
// Finance Head approves; the bank row and the cash line clear; the audit history records every step. Duplicate submission,
// self-approval and a stale correction are checked on the way. A fresh ₹40,000 expense and bank row are made for each run.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const tag = Date.now().toString(36).slice(-5)
const AMOUNT = '40000.00'
const SHOW = '40,000'
const PAYEE = `MC-${tag}`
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
      ...(method !== 'GET' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}
// ---- synthetic records: a recorded transfer leg (an open cash line) and the bank row that settles it. An expense
// is cleared the moment it is entered, so it cannot be matched; a recorded transfer leg can.
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const acct = (await api('finance_head', 'GET', `/projects/${BIRCH}/bank-accounts`)).body[0].id
const wbAcct = (await api('finance_head', 'GET', `/projects/${WB}/bank-accounts`)).body[0].id
const tr = await api('accounts', 'POST', `/projects/${BIRCH}/fpna/transfers`, {
  destination_project_id: WB,
  source_account_id: acct,
  destination_account_id: wbAcct,
  amount: AMOUNT,
  currency: 'INR',
  transfer_date: '2026-12-23',
  reference: PAYEE,
  reason: 'Synthetic cash line for the bank match maker-checker check',
})
rec('a synthetic transfer is drafted', tr.status === 201, String(tr.status))
const dec = async (role, action, reason) => {
  const g = (await api(role, 'GET', `/projects/${BIRCH}/fpna/transfers/${tr.body.id}`)).body
  return api(role, 'POST', `/projects/${BIRCH}/fpna/transfers/${tr.body.id}/actions`, {
    expected_version: g.version,
    action,
    reason,
    ...(g.approval_id && !['submit', 'cancel'].includes(action)
      ? { approval_id: g.approval_id }
      : {}),
  })
}
await dec('accounts', 'submit', 'Please approve')
await dec('finance_head', 'approve', 'Approved')
const g2 = (await api('accounts', 'GET', `/projects/${BIRCH}/fpna/transfers/${tr.body.id}`)).body
const recd = await api(
  'accounts',
  'POST',
  `/projects/${BIRCH}/fpna/transfers/${tr.body.id}/record`,
  {
    expected_version: g2.version,
    executed_on: '2026-12-23',
    external_reference: `UTR${tag}`,
    reason: 'Bank confirmed',
  },
)
rec(
  'the transfer is recorded, leaving an open cash line on Birch',
  recd.status === 200,
  String(recd.status),
)
const stmt = await fetch(
  `${API}/projects/${BIRCH}/bank-statements?bank_account_id=${acct}&dry_run=false`,
  {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await token('finance_head')}`,
      'Content-Type': 'text/csv',
      'X-File-Name': `mc-${tag}.csv`,
    },
    body: `date,description,debit,credit,balance\n2026-12-23,PAID ${PAYEE},${AMOUNT},,\n`,
  },
)
rec('its bank row is imported (the synthetic bank feed)', stmt.status === 200, String(stmt.status))
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const sessions = {}
async function as(role) {
  if (!sessions[role]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1800 } })
    await ctx.addInitScript((x) => {
      localStorage.setItem('project:selected', x)
      localStorage.removeItem('project:last')
    }, BIRCH)
    const page = await ctx.newPage()
    await page.goto(`${APP}/sign-in`)
    await page.locator('input[name=email]').fill(creds[role].email)
    await page.locator('input[name=password]').fill(creds[role].password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL((u) => !u.pathname.includes('sign-in'))
    sessions[role] = page
  }
  return sessions[role]
}
const base = `${APP}/crm/finance/fpna`
const rowOf = (page) => page.locator('tr', { hasText: `₹${SHOW}` }).filter({ hasText: `${tag}` })
async function matchesTable(page) {
  await page.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1800)
}
let matchId = ''
const myMatch = async () => {
  if (matchId)
    return (await api('finance_head', 'GET', `/projects/${BIRCH}/fpna/matches/${matchId}`)).body
  const r = await api(
    'finance_head',
    'GET',
    `/projects/${BIRCH}/fpna/matches?start=2026-12-01&end=2026-12-31&account_id=${acct}&limit=100`,
  )
  const found = r.body.items.find((x) => x.data.reason?.includes(`MC ${tag}`))
  if (found) matchId = found.id
  return found
}
// ---- 1 the maker prepares a draft in the browser
const maker = await as('accounts')
await matchesTable(maker)
const bankRow = maker
  .locator('tr', { hasText: `₹${SHOW}` })
  .filter({ hasText: 'Money out' })
  .first()
await bankRow.getByRole('button', { name: 'Match' }).click()
await maker.waitForTimeout(2500)
const amountBox = maker.getByLabel(`Amount for ${PAYEE}`)
rec('the open ERP record is offered to match', (await amountBox.count()) === 1, PAYEE)
await amountBox.fill('40000')
await maker
  .getByRole('textbox', { name: /^Reason/ })
  .last()
  .fill(`MC ${tag} first version`)
await maker.getByRole('button', { name: 'Propose match' }).click()
await maker.waitForTimeout(2500)
let m = await myMatch()
rec(
  'the maker saves a draft; nothing is cleared',
  m?.status === 'draft',
  `${m?.status} v${m?.version}`,
)
// ---- 2 the maker corrects the draft
await matchesTable(maker)
await maker
  .locator('tr', { hasText: `MC ${tag}` })
  .getByRole('button', { name: 'Edit' })
  .click()
{
  const d = maker.getByRole('dialog').last()
  await d.getByLabel(/Amount of part 1/).fill('39500')
  await d
    .getByRole('textbox', { name: /Reason for the correction/ })
    .fill(`MC ${tag} bank charge of 500 netted off`)
  await d.getByRole('button', { name: 'Save the correction' }).click()
  await maker.waitForTimeout(2500)
}
const edited = await myMatch()
rec(
  'the maker corrects the draft: the version rises and the amount changes',
  edited.version === m.version + 1 && edited.data.allocations[0].amount === '39500.00',
  `v${m.version} to v${edited.version}, ${edited.data.allocations[0].amount}`,
)
// a stale correction is refused
const stale = await api('accounts', 'PUT', `/projects/${BIRCH}/fpna/matches/${m.id}`, {
  expected_version: m.version,
  reason: 'stale',
  allocations: edited.data.allocations,
})
rec(
  'a correction made on a stale version is refused (409)',
  stale.status === 409,
  String(stale.status),
)
// ---- 3 submit, and a duplicate submission
await matchesTable(maker)
const mrow = maker.locator('tr', { hasText: `MC ${tag}` })
rec(
  'the maker is offered Submit and Edit, and no decision',
  (await mrow.getByRole('button', { name: /^submit$/i }).count()) === 1 &&
    (await mrow.getByRole('button', { name: /^(approve|return|reject)$/i }).count()) === 0,
)
await mrow.getByRole('button', { name: /^submit$/i }).click()
{
  const d = maker.getByRole('dialog').last()
  await d.locator('textarea').fill('Ready for review')
  await d.getByRole('button', { name: 'Confirm' }).click()
  await maker.waitForTimeout(2500)
}
m = await myMatch()
rec('submitted: the status is the tracker', m.status === 'submitted', m.status)
const dup = await api('accounts', 'POST', `/projects/${BIRCH}/fpna/matches/${m.id}/actions`, {
  expected_version: m.version,
  action: 'submit',
  reason: 'again',
})
rec('submitting again is refused', dup.status >= 400, String(dup.status))
await matchesTable(maker)
rec(
  'the maker is offered nothing more but withdrawing once it is sent',
  (await maker
    .locator('tr', { hasText: `MC ${tag}` })
    .getByRole('button', { name: /^(approve|return|reject|edit)$/i })
    .count()) === 0,
)
const selfApprove = await api(
  'accounts',
  'POST',
  `/projects/${BIRCH}/fpna/matches/${m.id}/actions`,
  { expected_version: m.version, action: 'approve', reason: 'mine', approval_id: m.approval_id },
)
rec(
  'the maker cannot approve their own match (403)',
  selfApprove.status === 403,
  String(selfApprove.status),
)
// ---- 4 the checker returns it with a comment
const checker = await as('finance_head')
await checker.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
await checker.waitForTimeout(1800)
await checker
  .locator('tr', { hasText: /Bank match/ })
  .filter({ hasText: m.id.slice(0, 8) })
  .first()
  .getByRole('button')
  .first()
  .click()
await checker.getByText('See the business impact on its screen').waitFor()
const offered = await checker
  .getByRole('button', { name: /^(approve|return|reject)$/i })
  .allInnerTexts()
rec(
  'the checker is offered Approve, Return and Reject',
  ['Approve', 'Return', 'Reject'].every((x) => offered.includes(x)),
  offered.join(', '),
)
await checker.screenshot({ path: `${OUT}/rc43-bank-checker-review.png`, fullPage: true })
await checker.getByRole('button', { name: 'Return', exact: true }).click()
{
  const d = checker.getByRole('dialog').last()
  await d.locator('textarea').fill('Please correct: the bank row shows 40,000, not 39,500')
  await d.getByRole('button', { name: /^(Confirm|Return)$/ }).click()
  await checker.waitForTimeout(2500)
}
m = await myMatch()
rec('returned with a comment', m.status === 'returned', m.status)
// ---- 5 the maker corrects and resubmits
await matchesTable(maker)
const rrow = maker.locator('tr', { hasText: `MC ${tag}` })
rec(
  'the maker sees it returned and can edit it again',
  /returned/.test(await rrow.innerText()) &&
    (await rrow.getByRole('button', { name: 'Edit' }).count()) === 1,
)
await maker.screenshot({ path: `${OUT}/rc43-bank-returned.png`, fullPage: true })
await rrow.getByRole('button', { name: 'Edit' }).click()
{
  const d = maker.getByRole('dialog').last()
  await d.getByLabel(/Amount of part 1/).fill('40000')
  await d
    .getByRole('textbox', { name: /Reason for the correction/ })
    .fill(`MC ${tag} corrected to the full bank amount`)
  await d.getByRole('button', { name: 'Save the correction' }).click()
  await maker.waitForTimeout(2500)
}
m = await myMatch()
rec(
  'corrected while returned',
  m.status === 'returned' && m.data.allocations[0].amount === '40000.00',
  `${m.status}, ${m.data.allocations[0].amount}`,
)
await matchesTable(maker)
await maker
  .locator('tr', { hasText: `MC ${tag}` })
  .getByRole('button', { name: /^submit$/i })
  .click()
{
  const d = maker.getByRole('dialog').last()
  await d.locator('textarea').fill('Corrected, please review again')
  await d.getByRole('button', { name: 'Confirm' }).click()
  await maker.waitForTimeout(2500)
}
m = await myMatch()
rec('resubmitted', m.status === 'submitted', m.status)
// ---- 6 the checker approves
await checker.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
await checker.waitForTimeout(1800)
await checker
  .locator('tr', { hasText: /Bank match/ })
  .filter({ hasText: m.id.slice(0, 8) })
  .first()
  .getByRole('button')
  .first()
  .click()
await checker.getByText('See the business impact on its screen').waitFor()
await checker.getByRole('button', { name: 'Approve', exact: true }).click()
{
  const d = checker.getByRole('dialog').last()
  await d.locator('textarea').fill('Matches the bank row')
  await d.getByRole('button', { name: /^(Confirm|Approve)$/ }).click()
  await checker.waitForTimeout(3000)
}
m = await myMatch()
rec('approved', m.status === 'approved', m.status)
await checker.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
await checker.waitForTimeout(1500)
rec(
  'the approval actions disappear once it is decided',
  (await checker
    .locator('tr', { hasText: m.id.slice(0, 8) })
    .filter({ hasText: /approve, return, reject/ })
    .count()) === 0,
)
// ---- 7 the effects
const cash = await api(
  'finance_head',
  'GET',
  `/projects/${BIRCH}/fpna/cash?start=2026-12-01&end=2026-12-31&scope=project&direction=out&limit=100`,
)
const line = cash.body.items.find(
  (c) => c.source.reference === PAYEE && c.obligation_key.includes('transfer'),
)
rec(
  'the cash line is cleared by the bank row',
  line && line.stage === 'cleared' && line.remaining === '0.00',
  `${line?.stage}, remaining ${line?.remaining}`,
)
const bankRows = await api(
  'finance_head',
  'GET',
  `/projects/${BIRCH}/fpna/bank-rows?start=2026-12-01&end=2026-12-31&account_id=${acct}&limit=100`,
)
const settled = bankRows.body.items.find((x) => x.id === m.data.bank_row_id)
rec(
  'the bank row of this match shows nothing left unmatched',
  settled?.unmatched === '0.00',
  `unmatched ${settled?.unmatched}`,
)
const audit = await api(
  'finance_head',
  'GET',
  `/projects/${BIRCH}/fpna/audit?start=2026-12-01&end=2026-12-31&subject_id=${m.id}&limit=50`,
)
const actions = (audit.body?.items ?? []).map((a) => a.action)
rec(
  'the audit history records every step',
  ['proposed', 'submit', 'return', 'submit', 'approve'].every((a) =>
    actions.some((x) => x.includes(a)),
  ),
  actions.join(', '),
)
await maker.screenshot({ path: `${OUT}/rc43-bank-approved.png`, fullPage: true })
fs.writeFileSync(
  'e2e/fpna-rc43-bank-results.json',
  JSON.stringify(
    { at: new Date().toISOString(), tag, match: m.id, audit: actions, results },
    null,
    1,
  ),
)
await browser.close()
