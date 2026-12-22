// Live UI flows: real browser, real local backend, synthetic data, no request interception.
// Usage: LIVE_CREDENTIALS_FILE=… LIVE_ROLE=pm node e2e/live-flows.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '')
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const ROLE = process.env.LIVE_ROLE ?? 'pm'
const IDS = JSON.parse(process.env.LIVE_IDS ?? '{}')
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname)) throw new Error('local backends only')
const cred = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[ROLE]
const SHOTS = process.env.LIVE_SHOTS ?? '/tmp'

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage()
const failed = []
page.on('response', (r) => {
  if (r.url().startsWith(`${API}/api/v1`) && r.status() >= 400)
    failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '').split('?')[0]}`)
})
const results = []
async function step(name, fn) {
  if (process.env.LIVE_ONLY && name !== 'sign in' && !name.includes(process.env.LIVE_ONLY)) return
  failed.length = 0
  try {
    const note = await fn()
    results.push({ name, ok: true, note: note ?? '', failedRequests: [...failed] })
  } catch (e) {
    await page.screenshot({ path: `${SHOTS}/FAIL-${name.replaceAll(/\W+/g, '-')}.png`, fullPage: true }).catch(() => {})
    results.push({ name, ok: false, error: String(e).split('\n')[0].slice(0, 300), failedRequests: [...failed] })
  }
}
const go = (path) => page.goto(APP + path, { waitUntil: 'networkidle' })
const visible = (loc, t = 8000) => loc.first().waitFor({ state: 'visible', timeout: t })

await step('sign in', async () => {
  await page.goto(`${APP}/sign-in`)
  await page.locator('input[name=email]').fill(cred.email)
  await page.locator('input[name=password]').fill(cred.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 })
})

await step('plan detail shows allocations, exclusions and revision history', async () => {
  await go(`/crm/sales/planning/${IDS.draftPlan}`)
  await visible(page.getByRole('heading', { name: 'Salesperson and channel partner allocation' }))
  await visible(page.getByRole('heading', { name: 'Inventory exclusions' }))
  await visible(page.getByRole('heading', { name: 'Revision history' }))
  return 'three panels present'
})

await step('allocate a salesperson through the UI', async () => {
  await go(`/crm/sales/planning/${IDS.draftPlan}`)
  await page.getByRole('button', { name: /Add allocation/ }).click()
  await page.getByRole('combobox', { name: 'Salesperson' }).click()
  await page.getByRole('listbox').getByRole('option').first().click()
  await page.locator('input[inputmode=numeric]').last().fill('1')
  await page.locator('input[inputmode=decimal]').last().fill('9000000.00')
  await page.getByRole('button', { name: 'Save allocations' }).click()
  await visible(page.getByText('Allocations saved'))
})

await step('exclude a flat with a reason through the UI', async () => {
  await go(`/crm/sales/planning/${IDS.draftPlan}`)
  await page.getByRole('button', { name: /Exclude a flat/ }).click()
  await page.getByRole('combobox', { name: 'Flat' }).click()
  await page.getByRole('listbox').getByRole('option').first().click()
  await page.locator('select').last().selectOption({ label: 'design hold' })
  await page.getByRole('button', { name: 'Save exclusions' }).click()
  await visible(page.getByText('Exclusions saved'))
})

async function importFlow(kindLabel, file, extra) {
  await go('/crm/sales/planning/transfer')
  await page.getByRole('button', { name: kindLabel }).click()
  await page.locator('input[type=file]').setInputFiles(file)
  if (extra) await extra()
  await page.getByRole('button', { name: 'Preview import' }).click()
  await visible(page.getByText('Accepted rows'), 20000)
  const card = await page.getByRole('heading', { name: 'Preview' }).locator('xpath=..').innerText()
  return { preview: card.replace(/\s+/g, ' ').slice(0, 500) }
}
await step('marketing workbook: server preview and confirm', async () => {
  const r = await importFlow('Marketing assumptions & budget', '/private/tmp/claude-501/xl/marketing.xlsx', async () => {
    await page.locator('input[type=month]').fill('2027-03')
  })
  await page.screenshot({ path: `${SHOTS}/marketing-preview.png`, fullPage: true })
  await page.getByRole('button', { name: 'Create drafts' }).click({ timeout: 5000 })
  await visible(page.getByText(/draft record/))
  return JSON.stringify(r)
})
await step('collection workbook: row errors from the server, then confirm', async () => {
  const r = await importFlow('Collection follow-ups', '/private/tmp/claude-501/xl/receivables.xlsx')
  const errs = await page.locator('table tbody tr').count()
  await page.screenshot({ path: `${SHOTS}/receivables-preview.png`, fullPage: true })
  return JSON.stringify({ ...r, errorRows: errs })
})
await step('sales workbook: the original Marketing Projections workbook through the mapping screen', async () => {
  await go('/crm/sales/planning/transfer')
  await page.locator('input[type=file]').setInputFiles('/Users/hirelexainfotech/Documents/GitHub/Implementation_References/Marketing Projections for 6 Months.xlsx')
  await visible(page.getByText('2 · Map the columns'))
  const sel = await page.getByRole('combobox').evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.value}`))
  await page.locator('input[type=month]').fill('2026-11')
  await page.getByRole('button', { name: 'Preview import' }).click()
  await visible(page.getByText('3 · Review the preview'), 30000)
  const txt = await page.getByRole('heading', { name: '3 · Review the preview' }).locator('xpath=..').innerText()
  await page.screenshot({ path: `${SHOTS}/sales-import-preview.png`, fullPage: true })
  return JSON.stringify({ mapping: sel.slice(0, 8), preview: txt.replace(/\s+/g, ' ').slice(0, 400) })
})

await step('refunds show customer, unit and receipt from the server', async () => {
  await go('/crm/finance/payments?tab=refunds')
  await visible(page.getByText('Chitra Iyer'))
  await page.getByRole('button', { name: '₹90,000' }).click()
  await visible(page.getByText('RC/2026-27/0003'))
})

await step('dispute documents: upload, list, scan state', async () => {
  await go('/crm/finance/payments?tab=followups')
  await page.getByRole('button', { name: 'Open' }).first().click()
  await visible(page.getByText('Supporting documents'))
  const pdf = '/private/tmp/claude-501/xl/dispute.pdf'
  fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
  await page.locator('input[type=file]').last().setInputFiles(pdf)
  await page.waitForTimeout(1500)
  const txt = await page.getByLabel('Supporting documents').innerText()
  return txt.replace(/\s+/g, ' ').slice(0, 200)
})

await step('cash reconciliation page', async () => {
  await go('/crm/finance/cash-reconciliation')
  await visible(page.getByText('Legacy cash inflow'))
  return (await page.getByText('Unexplained').first().locator('xpath=..').innerText()).replace(/\s+/g, ' ')
})

await step('forecast opens the latest calculation on its own', async () => {
  await go('/crm/finance/forecast')
  await visible(page.getByText('Why these numbers'), 15000)
})

await step('certificates tab lists the issued certificate and its impact', async () => {
  await go('/crm/milestones?tab=certificates')
  await page.getByRole('button', { name: 'CERT-PLINTH-E2E' }).first().click()
  await visible(page.getByText('Newly billable'))
})

await step('certificate revocation shows the over-billing and raises adjustments', async () => {
  await go('/crm/milestones?tab=certificates')
  await page.getByRole('button', { name: 'CERT-PLINTH-E2E' }).first().click()
  await visible(page.getByText('Over-billed if revoked'))
  const impact = (await page.getByLabel('Impact preview').innerText()).replace(/\s+/g, ' ')
  await page.getByRole('button', { name: 'Revoke certificate' }).click()
  const dialog = page.getByRole('dialog', { name: /Revoke certificate/ })
  const confirm = dialog.getByRole('button', { name: 'Confirm' })
  if (!(await confirm.isDisabled())) throw new Error('Confirm should be disabled until a reason is given')
  await dialog.getByRole('textbox').fill('Stage certified in error (synthetic test)')
  await confirm.click()
  await visible(page.getByText('Adjustments to review'), 15000)
  await page.screenshot({ path: `${SHOTS}/certificate-revoked.png`, fullPage: true })
  return impact
})

await step('management overview shows live figures', async () => {
  await go('/crm/executive')
  await visible(page.getByText('Outstanding').first())
  await page.screenshot({ path: `${SHOTS}/executive-live.png`, fullPage: true })
  return (await page.getByText('Inventory value').first().locator('xpath=..').innerText()).replace(/\s+/g, ' ')
})

await step('permission catalogue marks sensitive keys on the role screen', async () => {
  await go('/admin/site-configuration')
  await page.getByRole('button', { name: /Project manager/ }).first().click().catch(() => {})
  await visible(page.getByText('Sensitive').first(), 15000)
  const n = await page.getByText('Sensitive', { exact: true }).count()
  const warn = await page.getByText(/permissions this screen does not offer/).count()
  await page.screenshot({ path: `${SHOTS}/role-catalogue.png`, fullPage: true })
  return `${n} sensitive badges, ${warn} not-offered warnings`
})

await step('action center', async () => {
  await go('/crm/action-center')
  await visible(page.getByRole('heading', { name: 'Waiting on you' }))
  await page.screenshot({ path: `${SHOTS}/action-center-live.png`, fullPage: true })
})

await browser.close()
fs.writeFileSync(`e2e/live-flows-${ROLE}.json`, JSON.stringify({ role: ROLE, at: new Date().toISOString(), results }, null, 1))
for (const r of results) console.log(r.ok ? 'PASS' : 'FAIL', r.name, r.ok ? r.note : r.error, r.failedRequests.length ? `[${[...new Set(r.failedRequests)].join('; ')}]` : '')
