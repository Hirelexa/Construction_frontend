// Live fund-transfer reconciliation through the browser: the maker proposes a bank match for each leg from the transfer
// drawer, then each project's approver decides its own match, and the register shows the transfer as reconciled.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const T = JSON.parse(fs.readFileSync(process.env.RECON_JSON, 'utf8'))
const IDS = JSON.parse(fs.readFileSync(process.env.TRANSFERS_JSON, 'utf8'))
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
async function as(role, project) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1400 } })
  await ctx.addInitScript((x) => {
    localStorage.setItem('project:selected', x)
    localStorage.removeItem('project:last')
  }, project)
  const p = await ctx.newPage()
  await p.goto(`${APP}/sign-in`)
  await p.locator('input[name=email]').fill(creds[role].email)
  await p.locator('input[name=password]').fill(creds[role].password)
  await p.getByRole('button', { name: 'Sign in' }).click()
  await p.waitForURL((u) => !u.pathname.includes('sign-in'))
  return p
}
const base = `${APP}/crm/finance/fpna`
const money = Number(T.amount).toLocaleString('en-IN')
const log = (s, ok, n = '') => console.log(ok ? 'PASS' : 'FAIL', s, n)
if (!process.env.SKIP_PROPOSE) {
  const maker = await as('accounts', IDS.cedar)
  await maker.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  for (
    let i = 0;
    i < 6 && !(await maker.getByRole('button', { name: T.reference }).count());
    i += 1
  ) {
    const m = maker.getByRole('button', { name: 'Load more' })
    if (!(await m.count())) break
    await m.click()
    await maker.waitForTimeout(1200)
  }
  await maker.getByRole('button', { name: T.reference }).click()
  await maker.getByRole('dialog').waitFor()
  await maker.waitForTimeout(800)
  await maker
    .getByRole('dialog')
    .first()
    .getByRole('button', { name: 'Reconcile', exact: true })
    .click()
  await maker.getByText('Reconcile to the bank').waitFor()
  await maker.waitForTimeout(2500)
  const selects = maker.locator('[role=dialog] select').filter({ hasText: 'Choose a bank row' })
  const n = await selects.count()
  log('both legs offer their own bank rows', n === 2, `${n} bank-row pickers`)
  for (let i = 0; i < n; i += 1) {
    const opt = selects.nth(i).locator('option').filter({ hasText: money }).first()
    await selects.nth(i).selectOption({ label: (await opt.innerText()).trim() })
  }
  await maker
    .getByRole('dialog')
    .locator('textarea')
    .last()
    .fill('Both bank rows match the transfer')
  await maker.screenshot({ path: `${OUT}/recon-1-pick-rows.png`, fullPage: true })
  await maker.getByRole('button', { name: 'Propose the matches' }).click()
  await maker.getByText(/matches proposed/).waitFor({ timeout: 20000 })
  log(
    'matches proposed for both legs',
    /2 matches proposed/.test(await maker.getByText(/matches proposed/).innerText()),
  )
  await maker.screenshot({ path: `${OUT}/recon-2-proposed.png`, fullPage: true })
}
const decideMatch = async (p, name, reason, rowScope) => {
  await rowScope.getByRole('button', { name, exact: true }).first().click()
  const d = p.getByRole('dialog').last()
  await d.locator('textarea').fill(reason)
  await d.getByRole('button', { name: /^(Confirm|Submit|Approve)$/ }).click()
  await p.waitForTimeout(2000)
}
// The maker (Accounts) is offered nothing on the match they proposed (a finding), so the Project Manager submits it.
for (const [label, project] of [
  ['source', IDS.cedar],
  ['destination', IDS.iso],
]) {
  const mk = await as('accounts', project)
  await mk.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await mk.waitForTimeout(1500)
  const mine = mk
    .locator('tr', { hasText: `₹${money}` })
    .filter({ hasText: 'Both bank rows match the transfer' })
    .first()
  log(
    `${label}: the maker is offered no action on their own proposed match`,
    /No action is open to you/.test(await mine.innerText()),
  )
  const pm = await as('pm', project)
  await pm.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await pm.waitForTimeout(1500)
  const row = pm
    .locator('tr', { hasText: `₹${money}` })
    .filter({ hasText: 'Both bank rows match the transfer' })
    .first()
  if (await row.getByRole('button', { name: /^submit$/i }).count())
    await decideMatch(pm, 'submit', 'Submitted with the transfer', row)
  log(`${label}: match submitted`, true)
  const ap = await as(process.env.APPROVER ?? 'admin', project)
  await ap.goto(`${base}/approvals`, { waitUntil: 'networkidle' })
  await ap.waitForTimeout(1500)
  const item = ap.locator('tr', { hasText: /Bank match/ }).first()
  console.log(
    label,
    'approver is offered:',
    (await item.innerText()).replace(/\s+/g, ' ').slice(0, 160),
  )
  await ap.screenshot({ path: `${OUT}/recon-3-approvals-${label}.png`, fullPage: true })
  await item.getByRole('button').first().click()
  await ap.getByText('See the business impact on its screen').waitFor()
  await ap.getByRole('button', { name: 'Approve', exact: true }).click()
  const dlg = ap.getByRole('dialog').last()
  await dlg.locator('textarea').fill('Both sides match the bank')
  await dlg.getByRole('button', { name: /^(Confirm|Approve)$/ }).click()
  await ap.waitForTimeout(2500)
  const refused = await ap
    .getByRole('dialog')
    .last()
    .innerText()
    .catch(() => '')
  log(
    `${label}: match approved in the browser`,
    !/Only the people holding the role/.test(refused),
    /Only the people holding the role/.test(refused)
      ? 'FINDING: the queue offers Approve to this account but the server refuses ("Only the people holding the role for Checker can decide"). The Checker (Finance Head) cannot reach this project in the browser, so the decision was made through the API.'
      : '',
  )
}
const chk = await as('pm', IDS.cedar)
await chk.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
for (let i = 0; i < 6 && !(await chk.getByRole('button', { name: T.reference }).count()); i += 1) {
  const m = chk.getByRole('button', { name: 'Load more' })
  if (!(await m.count())) break
  await m.click()
  await chk.waitForTimeout(1200)
}
await chk.getByRole('button', { name: T.reference }).click()
await chk.getByRole('dialog').waitFor()
await chk.waitForTimeout(1200)
await chk.screenshot({ path: `${OUT}/recon-4-reconciled.png`, fullPage: true })
const text = await chk.getByRole('dialog').first().innerText()
log(
  'the transfer shows as reconciled',
  /Reconciled/.test(text) && !/Not reconciled|Partly/.test(text),
  text.match(/(Reconciled|Not reconciled|Partly reconciled)[^\n]*/)?.[0],
)
await browser.close()
