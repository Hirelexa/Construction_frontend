// Responsive check of the RC4.3.2 dialogs and panels added or changed: no horizontal page overflow at 320, 375, 768 and 1440 px.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc432-responsive-ui.mjs
import { chromium } from 'playwright-core'
import { openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const bad = []
let n = 0
const views = [
  [
    'policy_admin',
    'approval-policies',
    'New policy editor',
    async (p) => p.getByRole('button', { name: 'New policy' }).first().click(),
  ],
  ['policy_admin', 'approval-policies', 'Approval path preview', null],
  ['finance_head', 'department-access', 'Department access and requests', null],
  [
    'finance_head',
    'department-access',
    'Request department access dialog',
    async (p) =>
      p
        .getByRole('button', { name: /Request/ })
        .first()
        .click()
        .catch(() => {}),
  ],
  ['pm', 'carry', 'Carry-forward with carried budget validity and retain or surrender', null],
  ['finance_head', 'insights', 'Recommendations and rule runs', null],
]
// One sign-in per account for the whole run (sign-ins are throttled); the viewport is resized per view and the cookies are saved at the end.
const sessions = {}
for (const w of [320, 375, 768, 1440]) {
  for (const [role, route, label, act] of views) {
    sessions[role] ??= await openSession(browser, role, {
      app: APP,
      project: CEDAR,
      width: w,
      height: 900,
    })
    const s = sessions[role]
    const p = s.page
    await p.setViewportSize({ width: w, height: 900 })
    await p.goto(`${APP}/crm/finance/fpna/${route}`, { waitUntil: 'networkidle' })
    await p.waitForTimeout(1500)
    if (act) {
      await act(p)
      await p.waitForTimeout(800)
    }
    const o = await p.evaluate(() => {
      const d = document.querySelector('[role=dialog]')
      const worst = [...document.querySelectorAll('body *')]
        .filter(
          (e) =>
            e.getBoundingClientRect().right > innerWidth + 1 &&
            !e.closest('.overflow-x-auto,.no-scroll,[class*=overflow]'),
        )
        .slice(0, 1)
        .map((e) => e.tagName + '.' + String(e.className).slice(0, 50))
      return {
        page: document.documentElement.scrollWidth > innerWidth + 1,
        dialog: d ? d.scrollWidth > d.clientWidth + 1 : false,
        worst,
      }
    })
    n += 1
    if (o.page || o.dialog) bad.push(`${w}px ${label}: ${JSON.stringify(o)}`)
    if (w === 320)
      await p.screenshot({
        path: `${OUT}/rc432-responsive-${route}-${label.split(' ')[0].toLowerCase()}-320.png`,
      })
  }
}
await saveSessions()
await browser.close()
console.log(`${n} views checked, ${bad.length} flagged`)
bad.forEach((b) => console.log('FLAG', b))
process.exit(bad.length ? 1 : 0)
