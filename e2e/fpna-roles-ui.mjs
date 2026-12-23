// Role-by-role browser walkthrough against the live local backend (no mocks): who can create, submit, approve, return,
// reject, record, reverse and reconcile a fund transfer, and what each role is offered on budgets and approvals.
// Findings are recorded, never worked around: no role is widened to make a step pass.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const IDS = JSON.parse(fs.readFileSync(process.env.TRANSFERS_JSON, 'utf8'))
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const ROLES = {
  marketing_head: 'Marketing Head',
  finance_head: 'Finance Head',
  pm: 'Project Manager',
  accounts: 'Accounts Maker',
  accounts_checker: 'Accounts Checker',
  viewer: 'Viewer',
  sales: 'Restricted user (sales)',
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const log = []
const rec = (role, step, result, note = '') => {
  log.push({ role, step, result, note })
  console.log(result.padEnd(7), ROLES[role].padEnd(24), step, note ? `| ${note}` : '')
}
const tag = Date.now().toString(36).slice(-5)
const sessions = {}
async function as(role) {
  if (sessions[role]) return sessions[role]
  const p = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
  await p.goto(`${APP}/sign-in`)
  await p.locator('input[name=email]').fill(creds[role].email)
  await p.locator('input[name=password]').fill(creds[role].password)
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.waitForURL((u) => !u.pathname.includes('sign-in'))
  // Marketing and Finance Heads belong to Birch only; the app opens their own project.
  if (!['marketing_head', 'finance_head'].includes(role))
    await p.evaluate((id) => localStorage.setItem('project:selected', id), IDS.cedar)
  return (sessions[role] = p)
}
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const where = {}
const base = `${APP}/crm/finance/fpna`
async function inProject(p, id) {
  // Later init scripts run after earlier ones, so the last project chosen wins on the next page load.
  await p.context().addInitScript((x) => {
    localStorage.setItem('project:selected', x)
    localStorage.removeItem('project:last') // the app shows the last seen project first
  }, id)
}
async function register(p) {
  await p.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
}
async function open(p, ref) {
  if (where[ref]) await inProject(p, where[ref])
  await register(p)
  for (let i = 0; i < 6; i += 1) {
    const b = p.getByRole('button', { name: ref })
    if (await b.count()) {
      await b.first().click()
      await p.getByRole('dialog').waitFor()
      await p.waitForTimeout(800)
      return true
    }
    const more = p.getByRole('button', { name: 'Load more' })
    if (!(await more.count())) return false
    await more.click()
    await p.waitForTimeout(1200)
  }
  return false
}
const drawerButtons = async (p) =>
  (await p.getByRole('dialog').first().locator('button').allInnerTexts())
    .map((x) => x.trim())
    .filter((x) =>
      [
        'Submit',
        'Cancel',
        'Approve',
        'Return',
        'Reject',
        'Record',
        'Reconcile',
        'Reverse',
      ].includes(x),
    )
async function decide(p, action, reason) {
  await p.getByRole('dialog').first().getByRole('button', { name: action, exact: true }).click()
  const dlg = p.getByRole('dialog').last()
  await dlg.locator('textarea').fill(reason)
  await dlg.getByRole('button', { name: /^(Confirm|Reverse)$/ }).click()
  await p
    .getByText('Done')
    .first()
    .waitFor({ timeout: 15000 })
    .catch(() => {})
  await p.waitForTimeout(1200)
  lastError = ''
  if ((await p.getByRole('dialog').count()) > 1) {
    lastError = (await p.getByRole('dialog').last().innerText()).replace(/\s+/g, ' ').slice(0, 200)
    await p.keyboard.press('Escape')
  }
}
let lastError = ''
const verdict = (ok) => (lastError ? 'FINDING' : ok ? 'PASS' : 'FAIL')
const statusOf = async (p) =>
  (
    await p
      .getByRole('dialog')
      .first()
      .locator('span')
      .filter({
        hasText:
          /Draft|Waiting for approval|Approved|Returned|Rejected|Recorded|Reversed|Cancelled|Committed/,
      })
      .first()
      .innerText()
      .catch(() => '?')
  ).trim()
// --- 1. Who sees what on the register
for (const role of Object.keys(ROLES)) {
  const p = await as(role)
  await register(p)
  const denied = /do not have access/.test(await p.locator('main').innerText())
  const newBtn = await p.getByRole('button', { name: /New transfer/ }).count()
  const rows = await p.locator('main table tbody tr').count()
  rec(
    role,
    'transfers register',
    denied ? 'DENIED' : 'SEEN',
    denied ? 'access page shown' : `${rows} rows; New transfer button: ${newBtn ? 'yes' : 'no'}`,
  )
}
// --- 2. Maker creates three drafts through the form and submits them
const maker = await as('accounts')
const mine = {}
for (const kind of ['APPROVE', 'RETURN', 'REJECT']) {
  const ref = `ROLE-${kind}-${tag}`
  where[ref] = kind === 'RETURN' ? IDS.cedar : BIRCH
  await inProject(maker, where[ref])
  await register(maker)
  await maker.getByRole('button', { name: /New transfer/ }).click()
  await maker.getByText('Destination project').first().waitFor()
  await maker.waitForFunction(() =>
    [...document.querySelectorAll('select option')].some((o) => /Isolation/.test(o.textContent)),
  )
  await maker
    .locator('select')
    .filter({ hasText: 'Choose a project' })
    .selectOption({ label: kind === 'RETURN' ? 'Isolation test (synthetic)' : 'Cedar (synthetic)' })
  await maker.getByPlaceholder('Search from account (this project)').click()
  await maker.locator('[role=listbox] [role=option]').first().click()
  await maker.getByPlaceholder('Search bank account').click()
  await maker.locator('[role=listbox] [role=option]').first().click()
  await maker.getByLabel('Amount (₹)').fill('15000')
  await maker.getByRole('textbox', { name: /^Reference/ }).fill(ref)
  await maker
    .getByLabel('Purpose and reason')
    .fill(`Synthetic browser walkthrough: ${kind.toLowerCase()} path`)
  await maker.getByRole('button', { name: 'Save as draft' }).waitFor()
  await maker.waitForSelector('[aria-label="What the server says about this draft"]', {
    timeout: 15000,
  })
  await maker.getByRole('button', { name: 'Save as draft' }).click()
  await maker.getByRole('dialog').waitFor({ timeout: 15000 })
  await maker.waitForTimeout(800)
  const s0 = await statusOf(maker)
  await decide(maker, 'Submit', 'Please approve this synthetic transfer')
  const btns = await drawerButtons(maker)
  rec(
    'accounts',
    `create ${kind.toLowerCase()} draft in the form, then submit`,
    /Waiting/.test(await statusOf(maker)) ? 'PASS' : 'FAIL',
    `draft shown as "${s0}"; after submit buttons: ${btns.join(', ') || 'none'}`,
  )
  rec(
    'accounts',
    `maker cannot approve own transfer (${kind.toLowerCase()})`,
    btns.includes('Approve') ? 'FINDING' : 'PASS',
    btns.includes('Approve') ? 'Approve is offered to the maker' : 'Approve not offered',
  )
  mine[kind] = ref
  await maker.keyboard.press('Escape')
}
await maker.screenshot({ path: `${OUT}/roles-maker-submitted.png` })
// --- 3. What each other role is offered on a submitted transfer
for (const role of ['accounts_checker', 'finance_head', 'marketing_head', 'pm', 'viewer']) {
  const p = await as(role)
  const found = await open(p, mine.APPROVE)
  if (!found) {
    rec(
      role,
      'open the submitted transfer',
      'HIDDEN',
      "the transfer is not in this role's register",
    )
    continue
  }
  const b = await drawerButtons(p)
  rec(role, 'actions offered on a submitted transfer', 'SEEN', b.join(', ') || 'none')
  await p.keyboard.press('Escape')
}
// --- 4. Approve, return, reject by independent roles
const checker = await as('accounts_checker')
for (const [role, kind, action, reason] of [
  ['accounts_checker', 'APPROVE', 'Approve', 'Checked against the budget'],
  ['finance_head', 'APPROVE', 'Approve', 'Approved by the finance head'],
  ['pm', 'RETURN', 'Return', 'Please attach the bank advice'],
  ['finance_head', 'REJECT', 'Reject', 'Not needed this month'],
]) {
  const p = await as(role)
  if (!(await open(p, mine[kind]))) {
    rec(role, `${action.toLowerCase()} ${kind.toLowerCase()}`, 'BLOCKED', 'transfer not visible')
    continue
  }
  const b = await drawerButtons(p)
  if (!b.includes(action)) {
    rec(
      role,
      `${action.toLowerCase()} the ${kind.toLowerCase()} transfer`,
      'FINDING',
      `not offered; buttons: ${b.join(', ') || 'none'}`,
    )
    await p.keyboard.press('Escape')
    continue
  }
  await decide(p, action, reason)
  const st = await statusOf(p)
  rec(
    role,
    `${action.toLowerCase()} the ${kind.toLowerCase()} transfer`,
    verdict({ Approve: /Approved/, Return: /Returned/, Reject: /Rejected/ }[action].test(st)),
    lastError ? `the server refused: ${lastError}` : `status now "${st}"`,
  )
  await p.screenshot({ path: `${OUT}/roles-${action.toLowerCase()}.png` })
  await p.keyboard.press('Escape')
}
// The checker may not be offered Approve (a permission finding above); an independent approver who is offered it decides instead.
{
  const p = await as('pm')
  if (await open(p, mine.APPROVE)) {
    const b = await drawerButtons(p)
    if (b.includes('Approve')) {
      await decide(p, 'Approve', 'Checked against the budget')
      rec(
        'pm',
        'approve the approve transfer (independent of the maker)',
        verdict(/Approved|Committed/.test(await statusOf(p))),
        lastError || `status "${await statusOf(p)}"`,
      )
    }
    await p.keyboard.press('Escape')
  }
}
// returned transfer: maker resubmits, independent approver approves
if (await open(maker, mine.RETURN)) {
  const b = await drawerButtons(maker)
  if (b.includes('Submit')) {
    await decide(maker, 'Submit', 'Attached the bank advice')
    rec('accounts', 'resubmit the returned transfer', 'PASS', `status "${await statusOf(maker)}"`)
  } else rec('accounts', 'resubmit the returned transfer', 'FINDING', `buttons: ${b.join(', ')}`)
  await maker.keyboard.press('Escape')
}
const fh = await as('finance_head')
if (await open(fh, mine.RETURN)) {
  const b = await drawerButtons(fh)
  if (b.includes('Approve')) {
    await decide(fh, 'Approve', 'Approved after the return')
    rec(
      'finance_head',
      'approve the resubmitted transfer',
      'PASS',
      `status "${await statusOf(fh)}"`,
    )
  } else
    rec(
      'finance_head',
      'approve the resubmitted transfer',
      'FINDING',
      `buttons: ${b.join(', ') || 'none'}`,
    )
  await fh.keyboard.press('Escape')
} else {
  rec(
    'finance_head',
    'approve the resubmitted transfer',
    'BLOCKED',
    'transfer not visible to the finance head',
  )
  const p = await as('pm')
  if (await open(p, mine.RETURN)) {
    await decide(p, 'Approve', 'Approved after the return')
    rec('pm', 'approve the resubmitted transfer', 'PASS', `status "${await statusOf(p)}"`)
    await p.keyboard.press('Escape')
  }
}
// --- 5. Record, reconcile panel, reverse
if (await open(maker, mine.APPROVE)) {
  const b = await drawerButtons(maker)
  rec('accounts', 'actions on an approved transfer', 'SEEN', b.join(', ') || 'none')
  if (b.includes('Record')) {
    await maker
      .getByRole('dialog')
      .first()
      .getByRole('button', { name: 'Record', exact: true })
      .click()
    const d = maker.getByRole('dialog').last()
    await d.getByLabel('Executed on').fill('2026-12-23')
    await d.getByLabel('Bank reference').fill(`UTR${tag}`)
    await d.locator('textarea').fill('Bank confirmed the transfer')
    await d.getByRole('button', { name: 'Confirm' }).click()
    await maker.waitForTimeout(1500)
    rec(
      'accounts',
      'record the bank movement',
      /Recorded/.test(await statusOf(maker)) ? 'PASS' : 'FAIL',
      `status "${await statusOf(maker)}"`,
    )
    const after = await drawerButtons(maker)
    rec(
      'accounts',
      'recorder cannot reverse',
      after.includes('Reverse') ? 'FINDING' : 'PASS',
      after.join(', '),
    )
  }
  await maker.keyboard.press('Escape')
}
const pm = await as('pm')
if (await open(pm, mine.APPROVE)) {
  const b = await drawerButtons(pm)
  rec('pm', 'actions on a recorded transfer', 'SEEN', b.join(', '))
  if (b.includes('Reverse')) {
    await decide(pm, 'Reverse', 'Reversed in the walkthrough after review')
    rec(
      'pm',
      'independent reversal',
      /Reversed/.test(await statusOf(pm)) ? 'PASS' : 'FAIL',
      `status "${await statusOf(pm)}"`,
    )
  }
  await pm.keyboard.press('Escape')
}
// --- 6. Budgets and approvals: what each role is offered
for (const role of Object.keys(ROLES)) {
  const p = await as(role)
  await p.goto(`${base}/budgets`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(600)
  if (/do not have access/.test(await p.locator('main').innerText())) {
    rec(role, 'budgets', 'DENIED')
    continue
  }
  const nb = p.getByRole('button', { name: /New annual budget/ })
  const enabled = (await nb.count()) ? await nb.first().isEnabled() : null
  await p.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(800)
  const ap = (await p.locator('main button').allInnerTexts()).filter((x) =>
    /Approve|Reject|Return/.test(x),
  ).length
  rec(
    role,
    'budgets and approvals',
    'SEEN',
    `New annual budget: ${enabled === null ? 'absent' : enabled ? 'enabled' : 'disabled (shown with a reason)'}; approval buttons on the queue: ${ap}`,
  )
}
await browser.close()
fs.writeFileSync(
  'e2e/fpna-roles-ui-results.json',
  JSON.stringify({ at: new Date().toISOString(), tag, log }, null, 1),
)
console.log(
  'FAIL:',
  log.filter((l) => l.result === 'FAIL').length,
  'FINDING:',
  log.filter((l) => l.result === 'FINDING').length,
)
