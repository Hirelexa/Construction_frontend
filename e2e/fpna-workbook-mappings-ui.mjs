// STATUS: blocked at the milestone step. The rule form can set the plan line, trigger, percent, offset and (now) a tower, but
// its milestone picker lists tower milestones, while the rules the workbook needs point at the unit milestones that a
// milestone template creates. Those cannot be chosen in the application today (see BACKEND_DEFECT_HANDOFF.md, question Q1).
// F24 setup through the application: the payment-milestone rules of the workbook project, created on Billing & payment
// rules (tower by tower), instead of by the setup script. Run after `SKIP_MAPPINGS=1 python3 e2e/fpna-workbook-setup.py`.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const S = JSON.parse(fs.readFileSync(process.env.WB_IDS, 'utf8'))
const RULES = [
  ['A', 3, '25'],
  ['B', 3, '25'],
  ['C', 3, '25'],
  ['C', 4, '10'],
  ['C', 5, '10'],
  ['C', 6, '10'],
]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1500 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, S.project_id)
const p = await ctx.newPage()
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds.admin.email)
await p.locator('input[name=password]').fill(creds.admin.password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
let made = 0
for (const [tower, seq, pct] of RULES) {
  await p.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
  await p
    .locator('select')
    .first()
    .selectOption({ label: `WB Plan ${tower}` })
  await p.getByRole('button', { name: 'Save rule' }).waitFor()
  await p.waitForTimeout(800)
  const existing = await p
    .locator('main table tbody tr')
    .filter({ hasText: `Tower ${tower}` })
    .filter({ hasText: `${pct}%` })
    .allInnerTexts()
  if (existing.some((r) => r.trim().startsWith(String(seq)))) {
    console.log('exists', tower, seq)
    continue
  }
  await p.getByLabel('Plan line (sequence)').fill(String(seq))
  await p.getByLabel('Percent').fill(pct)
  await p.getByLabel('Due after (days)').fill('7')
  await p.getByLabel('Applies to').selectOption('One tower')
  await p.getByPlaceholder('Search towers').click()
  await p
    .locator('[role=listbox] [role=option]', { hasText: new RegExp(`^${tower}$`) })
    .first()
    .click()
  await p.getByPlaceholder('Search milestones').click()
  await p.waitForTimeout(1200)
  const opts = await p.locator('[role=listbox] [role=option]').allInnerTexts()
  const want = p
    .locator('[role=listbox] [role=option]')
    .filter({ hasText: new RegExp(`S0${seq}\\b|Stage ${seq}\\b`) })
    .first()
  if (!(await want.count()))
    throw new Error(
      `no milestone for stage ${seq} on tower ${tower}; offered: ${opts.slice(0, 6).join(' / ')}`,
    )
  await want.click()
  await p.getByRole('button', { name: 'Save rule' }).click()
  await p.getByText('Rule saved').waitFor({ timeout: 15000 })
  made += 1
  console.log('PASS rule created in the UI: tower', tower, 'line', seq, pct + '%')
}
await p.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
await p.screenshot({
  path: 'construction_docs/fpna/screenshots/live/payment-rules-tower-scope.png',
  fullPage: true,
})
console.log('created', made, 'of', RULES.length)
await browser.close()
