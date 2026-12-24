// READ-ONLY live check of two permission corrections, one browser session per account (saved cookies first, see lib-live.mjs):
//  1. Billing & Payment Rules for the Project manager (`pm`): the server lets billing_rules:view read the rules, the sidebar offers
//     the page on that key, so its address must open the page, not send the person to the Area page.
//  2. Unused-budget policies on S29 for the policy accounts and two accounts without fpna_policy:view: the list is refused without
//     fpna_budget:view, so it is explained in place; creating stays with fpna_policy:manage, as the server allows.
// Nothing is created, changed or approved: the create dialog is opened and closed without saving.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-permissions-live.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const CEDAR = process.env.PROJECT ?? 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const watch = (page, part) => {
  const seen = []
  page.on('response', (r) => {
    if (r.url().includes(part)) seen.push(`${r.request().method()} ${r.status()}`)
  })
  return seen
}

// ---- 1. Project manager on Billing & Payment Rules
{
  const api1 = await api('pm', 'GET', `/projects/${CEDAR}/payment-release-rules`)
  rec('pm: server lists payment release rules', api1.status === 200, `status ${api1.status}`)
  const { page } = await openSession(browser, 'pm', { app: APP, project: CEDAR })
  const rules = watch(page, '/payment-milestone-mappings')
  await page.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
  const path = new URL(page.url()).pathname
  rec(
    'pm: the address stays on Billing & Payment Rules',
    path === '/project-management/payment-rules',
    path,
  )
  const heading = await page.getByRole('heading', { name: 'Billing & payment rules' }).count()
  rec('pm: the page opens', heading > 0)
  const link = await page
    .getByRole('navigation', { name: 'Project setup navigation' })
    .getByRole('link', { name: 'Billing & Payment Rules' })
    .count()
  rec('pm: the sidebar offers it', link > 0)
  rec(
    'pm: no rule request is refused',
    rules.every((s) => !/ 40[13]$/.test(s)),
    rules.join(', ') || 'no plan chosen yet',
  )
}

// ---- 2. S29 for each account
const EXPECT = {
  policy_admin: { opens: true, create: true },
  policy_approver: { opens: true, create: true },
  policy_viewer: { opens: true, create: false },
  finance_head: { opens: false },
  viewer: { opens: false },
}
for (const [role, want] of Object.entries(EXPECT)) {
  const ctxRes = await api(role, 'GET', `/projects/${CEDAR}/fpna/context`)
  const perms = new Set(ctxRes.body?.permissions ?? [])
  const { page } = await openSession(browser, role, { app: APP, project: CEDAR })
  const listed = watch(page, '/fpna/budget-policies')
  await page.goto(`${APP}/crm/finance/fpna/approval-policies`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const panel = await page.getByRole('heading', { name: 'Unused-budget policies' }).count()
  if (!want.opens) {
    rec(
      `${role}: S29 is not offered without fpna_policy:view`,
      panel === 0,
      new URL(page.url()).pathname,
    )
    continue
  }
  const note = page.getByRole('note').filter({ hasText: 'list them' })
  const hasNote = (await note.count()) > 0
  const button = await page.getByRole('button', { name: 'New unused-budget policy' }).count()
  const canList = perms.has('fpna_budget:view')
  rec(
    `${role}: the list is explained in place when it cannot be read`,
    hasNote === !canList,
    `fpna_budget:view=${canList}`,
  )
  rec(
    `${role}: no refused list request is sent`,
    listed.every((s) => !s.includes(' 403')),
    listed.join(', ') || 'none',
  )
  rec(
    `${role}: New unused-budget policy follows fpna_policy:manage`,
    button > 0 === want.create,
    `button=${button > 0}`,
  )
  if (button > 0 && !canList) {
    await page.getByRole('button', { name: 'New unused-budget policy' }).click()
    const dialog = page.getByRole('dialog')
    const warned = await dialog.getByText(/will not appear on this page/).count()
    rec(`${role}: the create dialog says the draft will not be listed`, warned > 0)
    await page.keyboard.press('Escape')
  }
  const newPolicy = await page.getByRole('button', { name: 'New policy' }).count()
  rec(`${role}: New policy follows fpna_policy:manage`, newPolicy > 0 === want.create)
}
await saveSessions()
await browser.close()
const failed = results.filter((r) => r.result !== 'PASS').length
console.log(`${results.length - failed}/${results.length} PASS`)
process.exitCode = failed ? 1 : 0
