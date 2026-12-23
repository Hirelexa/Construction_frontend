// Six-width browser sweep of the RC4.2 screens against the live local backend (no mocks): the transfers register,
// the new-transfer panel, the transfer drawer with its approval dialog, reconciliation, the consolidated forecast
// elimination panel, the collection-basis panel, the freshness bar, and empty / no-access states.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const IDS = JSON.parse(fs.readFileSync(process.env.TRANSFERS_JSON, 'utf8'))
const SETUP = JSON.parse(fs.readFileSync('e2e/fpna-workbook-setup-ids.json', 'utf8'))
const WIDTHS = (process.env.WIDTHS ?? '375,390,768,1024,1440,1920').split(',').map(Number)
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const SHOT_AT = [375, 1440]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const findings = []
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
async function session(role, project) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e)))
  page.on(
    'console',
    (m) =>
      m.type() === 'error' &&
      !/Failed to load resource/.test(m.text()) &&
      page.errors.push(m.text().slice(0, 140)),
  )
  await page.goto(`${APP}/sign-in`)
  await page.locator('input[name=email]').fill(creds[role].email)
  await page.locator('input[name=password]').fill(creds[role].password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.waitForURL((u) => !u.pathname.includes('sign-in'))
  await page.evaluate((id) => localStorage.setItem('project:selected', id), project)
  return page
}
async function inspect(page, w, name, scope = 'body') {
  await page.waitForTimeout(500)
  const m = await page.evaluate((scope) => {
    const root = document.querySelector(scope) ?? document.body
    const over = [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return (
          r.width > 0 &&
          r.right > innerWidth + 1 &&
          !e.closest('[class*="overflow-x"],[class*="overflow-auto"],table,nav,aside')
        )
      })
      .slice(0, 3)
      .map((e) => e.tagName + '.' + String(e.className).slice(0, 40))
    const unnamed = [...root.querySelectorAll('button,input,select,textarea,a[href]')]
      .filter((e) => {
        if (e.type === 'hidden') return false
        const r = e.getBoundingClientRect()
        if (r.width === 0) return false
        const label =
          e.getAttribute('aria-label') ||
          e.getAttribute('aria-labelledby') ||
          e.innerText?.trim() ||
          e.getAttribute('title') ||
          (e.labels && e.labels.length) ||
          e.getAttribute('placeholder')
        return !label
      })
      .slice(0, 3)
      .map((e) => e.outerHTML.slice(0, 90))
    const small = [...root.querySelectorAll('button')].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width > 0 && r.height < 24
    }).length
    return {
      sw: document.documentElement.scrollWidth,
      cw: innerWidth,
      over,
      unnamed,
      small,
      text: root.innerText,
    }
  }, scope)
  const issues = []
  if (m.sw > m.cw + 1) issues.push(`horizontal overflow ${m.sw}>${m.cw} ${m.over}`)
  if (UUID.test(m.text)) issues.push(`raw identifier: ${UUID.exec(m.text)[0]}`)
  if (/undefined|\[object|NaN|null\b/.test(m.text))
    issues.push(`bad text: ${/undefined|\[object|NaN|null\b/.exec(m.text)[0]}`)
  if (m.unnamed.length) issues.push(`unnamed control: ${m.unnamed[0]}`)
  if (page.errors.length) issues.push(`script error: ${page.errors.splice(0)[0]}`)
  if (issues.length) findings.push({ w, name, issues })
  console.log(issues.length ? 'ISSUE' : 'ok   ', w, name, issues.join(' | '))
  if (SHOT_AT.includes(w))
    await page.screenshot({ path: `${OUT}/ui-${w}-${name}.png`, fullPage: true })
}
const base = `${APP}/crm/finance/fpna`
// --- Project Manager on the sending project
const ROLE = process.env.SWEEP_ROLE ?? 'pm'
const pm = await session(ROLE, IDS.cedar)
for (const w of WIDTHS) {
  await pm.setViewportSize({ width: w, height: 900 })
  await pm.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  await inspect(pm, w, 'transfers-register')
  await pm.getByRole('button', { name: /New transfer/ }).click()
  await pm.getByText('New transfer').first().waitFor()
  await inspect(pm, w, 'transfers-new')
  await pm
    .getByRole('button', { name: 'Cancel' })
    .first()
    .click()
    .catch(() => {})
  await pm.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  await pm.getByRole('button', { name: IDS.pending }).click()
  await pm.getByRole('dialog').waitFor()
  await pm.waitForTimeout(800)
  await inspect(pm, w, 'transfers-drawer', '[role=dialog]')
  await pm.getByRole('button', { name: 'Approve', exact: true }).click()
  await pm
    .getByRole('dialog')
    .last()
    .getByText(/Approve this transfer/)
    .waitFor()
  await inspect(pm, w, 'transfers-approve-dialog', '[role=dialog]:last-of-type')
  await pm.keyboard.press('Escape')
  await pm.keyboard.press('Escape')
  await pm.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  await pm.getByRole('button', { name: IDS.recorded }).click()
  await pm.getByRole('dialog').waitFor()
  await pm.waitForTimeout(800)
  const rec = pm.getByRole('button', { name: /Reconcile/ })
  if (await rec.count()) {
    await rec.first().click()
    await pm.waitForTimeout(1200)
  }
  await inspect(pm, w, 'transfers-reconcile', '[role=dialog]')
  await pm.goto(`${base}/forecast`, { waitUntil: 'networkidle' })
  await inspect(pm, w, 'forecast-freshness')
  await pm.goto(`${base}/inflows`, { waitUntil: 'networkidle' })
  await pm
    .getByText('How collections are calculated')
    .first()
    .waitFor()
    .catch(() => {})
  await inspect(pm, w, 'collection-basis')
  await pm.goto(`${base}/forecast?forecast=${IDS.pinned_forecast ?? ''}`, {
    waitUntil: 'networkidle',
  })
  await inspect(pm, w, 'forecast-pinned')
  await pm.goto(`${base}/sources`, { waitUntil: 'networkidle' })
  await inspect(pm, w, 'sources')
  if (ROLE === 'admin') {
    await pm.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
    await pm
      .locator('select')
      .first()
      .selectOption({ index: 1 })
      .catch(() => {})
    await pm.waitForTimeout(1200)
    await inspect(pm, w, 'payment-rules')
  }
  if (ROLE === 'admin') {
    await pm.goto(`${APP}/crm/finance/forecast?forecast=${IDS.legacy_forecast ?? ''}`, {
      waitUntil: 'networkidle',
    })
    await pm.waitForTimeout(2500)
    await inspect(pm, w, 'forecast-legacy-with-actual')
    await pm.goto(`${APP}/crm/finance/collections?forecast=${IDS.legacy_forecast ?? ''}`, {
      waitUntil: 'networkidle',
    })
    await pm.waitForTimeout(2000)
    await inspect(pm, w, 'collection-matrix-historical')
  }
  await pm.goto(`${base}/department-access`, { waitUntil: 'networkidle' })
  await inspect(pm, w, 'department-access')
  await pm.goto(`${base}/forecast-history`, { waitUntil: 'networkidle' })
  await pm.waitForTimeout(1500)
  await inspect(pm, w, 'forecast-history')
  await pm.goto(`${base}/matching`, { waitUntil: 'networkidle' })
  await pm.waitForTimeout(1500)
  await inspect(pm, w, 'bank-reconciliation')
  await pm.goto(`${base}/consolidated`, { waitUntil: 'networkidle' })
  const org = pm.getByRole('button', { name: 'Organization' })
  if (await org.count()) await org.click()
  await pm.waitForTimeout(1500)
  await inspect(pm, w, 'consolidated-elimination')
}
// --- Receiving project (incoming direction) and an empty register
const empty = await session(ROLE, SETUP.project_id)
for (const w of WIDTHS) {
  await empty.setViewportSize({ width: w, height: 900 })
  await empty.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
  await inspect(empty, w, 'transfers-empty')
}
// --- Roles without access and a read-only role
for (const [role, label] of [
  ['sales', 'no-access'],
  ['viewer', 'read-only'],
]) {
  const p = await session(role, IDS.cedar)
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 })
    await p.goto(`${base}/fund-transfers`, { waitUntil: 'networkidle' })
    await inspect(p, w, `transfers-${label}`)
  }
}
await browser.close()
fs.writeFileSync(
  'e2e/fpna-transfers-ui-results.json',
  JSON.stringify({ at: new Date().toISOString(), findings }, null, 1),
)
console.log('flagged', findings.length)
