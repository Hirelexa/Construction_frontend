// Agent 4: restricted-role direct routes and navigation on Cedar (read only). One browser session per role, no mutations.
import { chromium } from 'playwright-core'
import { openSession, saveSessions } from './lib-live.mjs'
const APP = 'http://127.0.0.1:5173'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const routes = [
  'overview',
  'budgets',
  'utilization',
  'forecast',
  'inflows',
  'insights',
  'approvals',
  'approval-policies',
  'department-access',
  'reports',
  'matching',
  'fund-transfers',
  'facilities',
  'lenders',
  'consolidated',
  'close',
  'sources',
  'revenue',
]
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const out = {}
for (const role of ['sales', 'viewer', 'marketing_head']) {
  const s = await openSession(browser, role, { app: APP, project: CEDAR })
  const p = s.page
  const bad = []
  p.on('response', (r) => {
    if (r.url().includes('/fpna/') && r.status() >= 400) bad.push(r.status())
  })
  out[role] = {}
  for (const r of routes) {
    bad.length = 0
    await p.goto(`${APP}/crm/finance/fpna/${r}`, { waitUntil: 'networkidle' }).catch(() => {})
    await p.waitForTimeout(900)
    const txt = (await p.locator('body').innerText()).replace(/\s+/g, ' ')
    out[role][r] = {
      url: new URL(p.url()).pathname.replace('/crm/finance/', ''),
      denied: /not allowed|permission|access|forbidden|not available/i.test(txt),
      http: [...new Set(bad)].join(','),
      len: txt.length,
      snip: txt.slice(0, 90),
    }
  }
  await p.goto(`${APP}/crm/finance/fpna/overview`, { waitUntil: 'networkidle' }).catch(() => {})
  out[role].__nav = await p
    .locator('nav a[href*="/fpna"]')
    .evaluateAll((a) => a.map((x) => x.getAttribute('href').split('/fpna')[1] || '/'))
}
await saveSessions()
await browser.close()
console.log(JSON.stringify(out, null, 1))
