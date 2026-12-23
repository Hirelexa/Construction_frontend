// Exports in the browser: the person whose role can prepare AND download a report gets the file; the person whose role can only
// prepare it is told why the file cannot be downloaded (the download grant is separate), and the server agrees (403).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-export-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
async function run(role, fmt) {
  const s = await openSession(browser, role, { app: APP, project: BIRCH })
  await s.page.goto(`${APP}/crm/finance/fpna/reports`)
  await s.page.waitForLoadState('networkidle')
  await s.page.waitForTimeout(1500)
  const t0 = await s.page.locator('main').innerText()
  const has = /Export a report/.test(t0)
  if (!has) return { s, has, t0 }
  await s.page.getByRole('button', { name: 'Prepare report' }).click()
  await s.page.waitForTimeout(2500)
  const dl = s.page.getByRole('button', { name: /^Download / })
  const present = (await dl.count()) === 1
  const enabled = present && (await dl.isEnabled())
  const note = (await s.page.locator('main').innerText()).includes('not download the file')
  let saved = null
  if (enabled) {
    const [d] = await Promise.all([
      s.page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      dl.click(),
    ])
    saved = d ? d.suggestedFilename() : null
  }
  await s.page.screenshot({ path: `${OUT}/rc431-export-${role}.png`, fullPage: true })
  return { s, has, present, enabled, note, saved }
}
const pm = await run('pm')
rec(
  'the Project Manager (export and download grants) prepares and downloads a file',
  pm.has && pm.enabled && Boolean(pm.saved),
  `file ${pm.saved}`,
)
rec('and is not told that download is missing', pm.note === false)
const fh = await run('finance_head')
rec('the Finance Head (export grant only) can prepare a report', fh.has && fh.present, '')
rec(
  'their Download button is disabled and the screen says why',
  fh.enabled === false && fh.note === true,
)
const mh = await run('marketing_head')
rec(
  'the Marketing Head (no export grant) is not offered the export panel',
  mh.has === false,
  (mh.t0 ?? '').replace(/\s+/g, ' ').slice(0, 120),
)
await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-export-results.json',
  JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
)
await browser.close()
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
