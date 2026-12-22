// Live FP&A sweep: real browser, real local backend, synthetic data. No request interception.
// Visits the 22 screens at the six widths and records errors, failed requests and horizontal overflow.
import { chromium } from 'playwright-core'
import fs from 'node:fs'

const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '')
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const ROLE = process.env.LIVE_ROLE ?? 'admin'
const WIDTHS = (process.env.WIDTHS ?? '375,390,768,1024,1440,1920').split(',').map(Number)
const SHOTS = process.env.LIVE_SHOTS
const c = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))[ROLE]
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname))
  throw new Error('local backends only')
const SCREENS = [
  'overview',
  'budgets',
  'departments',
  'projects',
  'monthly',
  'utilization',
  'carry',
  'transfers',
  'revisions',
  'revenue',
  'inflows',
  'outflows',
  'facilities',
  'schedules',
  'matching',
  'reconciliation',
  'forecast',
  'scenarios',
  'insights',
  'approvals',
  'close',
  'reports',
  'consolidated',
  'lenders',
  'sources',
]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
const failed = []
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text().slice(0, 160)))
page.on('response', (r) => {
  if (r.url().startsWith(`${API}/api/v1`) && r.status() >= 400)
    failed.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '').slice(0, 140)}`)
})
await page.goto(`${APP}/sign-in`)
await page.locator('input[name=email]').fill(c.email)
await page.locator('input[name=password]').fill(c.password)
await page.getByRole('button', { name: 'Sign in' }).click()
await page.waitForURL((u) => !u.pathname.includes('sign-in'), { timeout: 15000 })
const out = []
for (const w of WIDTHS) {
  await page.setViewportSize({ width: w, height: 900 })
  for (const id of SCREENS) {
    failed.length = 0
    errors.length = 0
    await page.goto(`${APP}/crm/finance/fpna/${id}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(400)
    const m = await page.evaluate(() => {
      const main = document.querySelector('main') ?? document.body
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
        .map((e) => e.tagName + '.' + String(e.className).slice(0, 50))
      const t = main.innerText
      return {
        sw: document.documentElement.scrollWidth,
        cw: innerWidth,
        over,
        h: document.querySelector('h1,h2')?.textContent?.slice(0, 50),
        bad:
          /Could not load|Cannot reach|waiting for the server|do not have access/.exec(t)?.[0] ??
          null,
      }
    })
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${ROLE}-${w}-${id}.png`, fullPage: true })
    out.push({ w, id, ...m, overflow: m.sw > m.cw + 1, failed: [...failed], errors: [...errors] })
  }
}
await browser.close()
fs.writeFileSync(
  `e2e/fpna-results-${ROLE}.json`,
  JSON.stringify({ role: ROLE, at: new Date().toISOString(), out }, null, 1),
)
const bad = out.filter((r) => r.overflow || r.bad || r.failed.length || r.errors.length)
console.log(`checked ${out.length}, flagged ${bad.length}`)
for (const r of bad.slice(0, 60))
  console.log(
    r.w,
    r.id,
    r.overflow ? `OVERFLOW ${r.sw}>${r.cw} ${r.over}` : '',
    r.bad ?? '',
    r.failed.slice(0, 2).join(' | '),
    r.errors.slice(0, 1).join(' | '),
  )
