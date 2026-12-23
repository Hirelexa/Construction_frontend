// Responsive sweep of the screens changed for RC4.3.1 at six widths: the "no department assigned" state, a department-limited
// person, Department access with an effective-access panel, Bank reconciliation with the Held by column and the history
// drawer, and Forecast history with the month-by-month comparison. Flags page-level horizontal overflow, raw identifiers,
// "undefined"/"NaN" text, unnamed controls and script errors. Screenshots at 375, 768 and 1440.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-responsive-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const WIDTHS = (process.env.WIDTHS ?? '320,375,768,1024,1440,1920').split(',').map(Number)
const SHOT_AT = [375, 768, 1440]
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/
const findings = []
const checked = []
const base = `${APP}/crm/finance/fpna`
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
async function inspect(page, w, name) {
  await page.waitForTimeout(600)
  const m = await page.evaluate(() => {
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
      .map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}`)
    const unnamed = [
      ...document.querySelectorAll('main button,main input,main select,main textarea,main a[href]'),
    ]
      .filter((e) => {
        if (e.type === 'hidden' || e.getBoundingClientRect().width === 0) return false
        return !(
          e.getAttribute('aria-label') ||
          e.getAttribute('aria-labelledby') ||
          e.innerText?.trim() ||
          e.getAttribute('title') ||
          e.labels?.length ||
          e.getAttribute('placeholder')
        )
      })
      .slice(0, 3)
      .map((e) => e.outerHTML.slice(0, 90))
    return {
      sw: document.documentElement.scrollWidth,
      cw: innerWidth,
      over,
      unnamed,
      text: document.querySelector('main')?.innerText ?? '',
    }
  })
  const issues = []
  if (m.sw > m.cw + 1) issues.push(`horizontal overflow ${m.sw}>${m.cw} ${m.over}`)
  if (UUID.test(m.text)) issues.push(`raw identifier: ${UUID.exec(m.text)[0]}`)
  if (/undefined|\[object|NaN\b/.test(m.text))
    issues.push(`bad text: ${/undefined|\[object|NaN\b/.exec(m.text)[0]}`)
  if (m.unnamed.length) issues.push(`unnamed control: ${m.unnamed[0]}`)
  if (page.errors.length) issues.push(`script error: ${page.errors.splice(0)[0]}`)
  checked.push(`${w} ${name}`)
  if (issues.length) findings.push({ w, name, issues })
  console.log(issues.length ? 'ISSUE' : 'ok   ', w, name, issues.join(' | '))
  if (SHOT_AT.includes(w))
    await page.screenshot({ path: `${OUT}/rc431-ui-${w}-${name}.png`, fullPage: true })
}
async function sweep(role, project, views) {
  const s = await openSession(browser, role, { app: APP, project })
  s.page.errors = []
  s.page.on('pageerror', (e) => s.page.errors.push(e.message))
  for (const [name, go] of views) {
    for (const w of WIDTHS) {
      await s.page.setViewportSize({ width: w, height: 900 })
      await go(s.page, w)
      await inspect(s.page, w, name)
    }
  }
  return s
}
const settle = (p, ms = 1500) => p.waitForLoadState('networkidle').then(() => p.waitForTimeout(ms))
const open = (path) => async (p) => {
  await p.goto(`${base}/${path}`)
  await settle(p)
}

// A person with nothing assigned (the Viewer, after the access run removed its assignments)
const v = (await api('viewer', 'GET', `/projects/${CEDAR}/fpna/department-scopes/me`)).body
if (v.limited && v.departments.length === 0)
  await sweep('viewer', CEDAR, [['none-assigned', open('budgets')]])
else console.log('SKIP none-assigned: the Viewer has a department assigned right now')

// The manager: Department access with an effective-access panel on a person in the register
const mgr = await sweep('accounts_checker', CEDAR, [
  [
    'department-access',
    async (p) => {
      await p.goto(`${base}/department-access`)
      await settle(p)
      const b = p.getByRole('button', { name: 'Effective access' }).first()
      if (await b.count()) {
        await b.click()
        await p.waitForTimeout(1200)
      }
    },
  ],
])

// Screens changed for RC4.3.2: their new parts say they are waiting for the server until the backend serves the operations
await sweep('accounts_checker', CEDAR, [
  ['rc432-cash-inflows', open('inflows')],
  ['rc432-reports', open('reports')],
  ['rc432-insights', open('insights')],
  ['rc432-carry-forward', open('carry')],
  ['rc432-utilisation-unused', open('utilization')],
])
// The maker: matches with the Held by column and the history drawer
const maker = await sweep('accounts', CEDAR, [
  [
    'forecast-history-compare',
    async (p, w) => {
      await p.goto(`${base}/forecast-history`)
      await settle(p)
      const boxes = p.getByRole('checkbox')
      if ((await boxes.count()) >= 2) {
        await boxes.nth(0).check()
        await boxes.nth(1).check()
        await p.getByRole('button', { name: 'Compare the two selected' }).click()
        await p.waitForTimeout(2500)
      }
    },
  ],
])
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const bank = await sweep('accounts', BIRCH, [
  ['bank-matches', open('matching')],
  [
    'match-history-drawer',
    async (p) => {
      await p.goto(`${base}/matching`)
      await settle(p)
      const h = p.getByRole('button', { name: 'History' }).first()
      if (await h.count()) {
        await h.click()
        await p.waitForTimeout(1200)
      }
    },
  ],
])
// A department-limited person
const mh = await sweep('marketing_head', BIRCH, [
  ['limited-banner', open('budgets')],
  ['closed-screen', open('forecast')],
])
await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-responsive-results.json',
  JSON.stringify(
    { at: new Date().toISOString(), widths: WIDTHS, views: checked.length, flagged: findings },
    null,
    1,
  ),
)
await browser.close()
console.log(`\nviews checked: ${checked.length}, flagged: ${findings.length}`)
process.exit(findings.length ? 1 : 0)
