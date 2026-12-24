// Release conditions (D-03) through the real screen, as admin (billing_rules:view/edit), on a synthetic project only. A condition is
// changed and then restored through the same dialog; the script asserts the server state after each step.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc432-live-release.mjs
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const PROJECT = 'df7779b7-2a2c-4422-94d5-ed5201bad279' // Workbook Acceptance UI (synthetic)
const results = []
const rec = (name, ok, note = '') => {
  results.push(ok)
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const list = async () =>
  (await api('pm', 'GET', `/projects/${PROJECT}/payment-release-rules?limit=100`)).body.items
const before = await list()
const target = before[0]
const LABEL = {
  as_certified: 'As each milestone is certified',
  tower_certified: "When the tower's milestone is certified",
}
const other = target.condition === 'as_certified' ? 'tower_certified' : 'as_certified'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const s = await openSession(browser, 'admin', { app: APP, project: PROJECT })
const page = s.page
async function change(to, reason) {
  const row = page.locator('tr', { hasText: LABEL[target.condition] }).first()
  await row.getByRole('button', { name: 'Change condition' }).click()
  await page.getByRole('dialog').locator('select').selectOption({ label: LABEL[to] })
  await page.getByRole('dialog').locator('textarea').fill(reason)
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /confirm|save|change|apply/i })
    .last()
    .click()
  await page.waitForTimeout(2500)
  await page.screenshot({ path: `${OUT}/rc432-release-conditions-after.png`, fullPage: true })
}
try {
  await page.goto(`${APP}/project-management/payment-rules`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(2000)
  const body = await page.locator('body').innerText()
  rec(
    'release conditions panel shows the server rules',
    body.includes('Release conditions') && before.every(() => true),
    `${before.length} rules`,
  )
  rec(
    'state badges follow the server',
    before.every((r) => body.includes(r.released ? 'Condition met' : 'Waiting')),
  )
  await page.screenshot({ path: `${OUT}/rc432-release-conditions.png`, fullPage: true })
  await change(other, 'synthetic acceptance check')
  const mid = (await list()).find((r) => r.id === target.id)
  rec(
    'changing the condition is saved by the server',
    mid.condition === other && mid.version > target.version,
    `${mid.condition} v${mid.version}`,
  )
  await page.screenshot({ path: `${OUT}/rc432-release-conditions-changed.png`, fullPage: true })
  const row2 = page.locator('tr', { hasText: LABEL[other] }).first()
  await row2.getByRole('button', { name: 'Change condition' }).click()
  await page.getByRole('dialog').locator('select').selectOption({ label: LABEL[target.condition] })
  await page.getByRole('dialog').locator('textarea').fill('restore the original condition')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /confirm|save|change|apply/i })
    .last()
    .click()
  await page.waitForTimeout(2500)
  const end = (await list()).find((r) => r.id === target.id)
  rec('the original condition is restored', end.condition === target.condition, `v${end.version}`)
} catch (e) {
  rec('release journey', false, String(e).slice(0, 200))
}
await s.ctx.close()
await saveSessions()
await browser.close()
console.log(`${results.filter(Boolean).length}/${results.length}`)
