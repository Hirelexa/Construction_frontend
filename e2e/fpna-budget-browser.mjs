// Budget actions in real browser sessions on the F03 fixture: the maker (accounts_maker_2) sees the live pool, ledger and carry
// balances, records a retain and saves a reserve through the screen, and asks for a later expiry; the Finance Head approves the
// extension in their own browser. Needs the synthetic carry balances made by fpna-budget-carry-live.mjs. It records one retain and
// one reserve draft per run (the draft is approved through the API by the independent approver): do not rerun blindly.
// Run: LIVE_CREDENTIALS_FILE=<file> node e2e/fpna-budget-browser.mjs
import fs from 'node:fs'
import { chromium } from 'playwright-core'
import { api, openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const fx = JSON.parse(
  fs.readFileSync(
    process.env.F03_FIXTURE ?? '../Implementation_References/RC4_runtime/f03-f11-synthetic.json',
    'utf8',
  ),
).f03
const F = `/projects/${fx.project_id}/fpna`
const route = `${APP}/crm/finance/fpna/carry`
const res = []
const rec = (n, ok, note = '') => {
  res.push(ok)
  console.log(ok ? 'PASS' : 'FAIL', n, note)
}
const settle = (p, ms = 1500) => p.waitForLoadState('networkidle').then(() => p.waitForTimeout(ms))
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const M = await openSession(browser, 'accounts_maker_2', { app: APP, project: fx.project_id })
const pg = M.page
const open = async (page) => {
  await page.goto(route, { waitUntil: 'networkidle' })
  await settle(page)
  await page.getByLabel('Active budget').selectOption({ index: 1 })
  await settle(page)
}
const panelOf = (page) =>
  page.getByRole('heading', { name: /Retain, reserve, surrender or lapse/ }).locator('xpath=../..')
const pickLine = (page, line) =>
  panelOf(page).getByLabel('Line and month').selectOption(`${line}:${fx.month}`)
const body = async (page) => (await page.locator('main').innerText()).replace(/\s+/g, ' ')
const poolBefore = (await api('finance_head', 'GET', `${F}/budget-pool?limit=100`)).body
await open(pg)
let t = await body(pg)
rec(
  'the pool balance and the ledger entries are on the screen',
  t.includes('Pool balance') && t.includes('Surrender to the pool') && t.includes('Lapse'),
)
rec(
  'carry balances show validity, remaining and the extension column',
  t.includes('Valid until') && t.includes('Remaining') && t.includes('Expiry extension'),
)
rec(
  'a balance whose last day has passed shows Expired and only Surrender is offered',
  t.includes('Expired: only surrender') && t.includes('Surrender only'),
)
rec(
  'expired amounts are described as authority, not cash or expenditure',
  /not cash paid and not expenditure/.test(t),
)
await pg.screenshot({ path: `${OUT}/rc432-budget-carry-screen.png`, fullPage: true })

// ---- retain through the screen
const lineRetain = fx.lines.redistribute
await pickLine(pg, lineRetain)
await panelOf(pg).getByLabel('Action').selectOption('retain')
await panelOf(pg)
  .getByLabel(/Amount/)
  .fill('10000.00')
await panelOf(pg).getByLabel('Reason').fill('Browser retain: keep for the next phase')
await panelOf(pg).getByRole('button', { name: 'Preview', exact: true }).click()
await pg.getByText(/Record only: no movement/).waitFor()
t = await body(pg)
rec(
  'retain preview: record only, cash effect none, before and after available',
  /Cash effect: none/.test(t) && /Available before/.test(t) && /Record only/.test(t),
)
await pg.screenshot({ path: `${OUT}/rc432-budget-retain-preview.png`, fullPage: true })
const retainsBefore = poolBefore.entries.filter((e) => e.entry === 'retain').length
await pg.getByRole('button', { name: 'Record the retain' }).click()
await pg.getByText(/Nothing was moved/).waitFor()
const poolAfterRetain = (await api('finance_head', 'GET', `${F}/budget-pool?limit=100`)).body
rec(
  'retain is on the authority ledger and the pool is unchanged',
  poolAfterRetain.entries.filter((e) => e.entry === 'retain').length === retainsBefore + 1 &&
    poolAfterRetain.balance === poolBefore.balance,
)
await pg.screenshot({ path: `${OUT}/rc432-budget-retain-recorded.png`, fullPage: true })

// ---- reserve through the screen (a draft, approved by an independent person)
await open(pg)
await pickLine(pg, fx.lines.retain)
await panelOf(pg).getByLabel('Action').selectOption('reserve')
await panelOf(pg)
  .getByLabel(/Amount/)
  .fill('10000.00')
await panelOf(pg).getByLabel('Reason').fill('Browser reserve: hold for a known cost')
await panelOf(pg).getByRole('button', { name: 'Preview', exact: true }).click()
await pg.getByText(/Reserve: annual budget authority unchanged/).waitFor()
t = await body(pg)
rec(
  'reserve preview: authority unchanged, held in reserve inside this budget, cash effect none',
  /held in reserve inside this budget/.test(t) && /Cash effect: none/.test(t),
)
await panelOf(pg).getByRole('button', { name: 'Save as draft' }).click()
await pg
  .getByText(/saved as a draft/i)
  .first()
  .waitFor()
await pg.screenshot({ path: `${OUT}/rc432-budget-reserve-draft.png`, fullPage: true })
await pg.close()

// ---- extension: the maker asks, cannot decide it, the Finance Head approves in their own browser
const bals = (await api('finance_head', 'GET', `${F}/carry-balances?limit=100`)).body.items
const live = bals.find((b) => b.expiry_date === '2026-12-31' && !(b.extensions ?? []).length)
rec('a carry balance that has not expired is available for the extension', Boolean(live))
if (live) {
  const p2 = await M.ctx.newPage()
  await open(p2)
  const rowOf = p2.locator('tr', { hasText: '2026-12-31' }).first()
  await rowOf.getByRole('button', { name: 'Ask for a later expiry' }).click()
  const d = p2.getByRole('dialog')
  await d.getByLabel('New expiry date').fill('2027-01-31')
  await d.getByLabel('Reason').fill('Browser: the phase slipped by a month')
  await p2.screenshot({ path: `${OUT}/rc432-budget-extension-request.png`, fullPage: true })
  await d.getByRole('button', { name: 'Send the request' }).click()
  await settle(p2)
  t = await body(p2)
  rec(
    'the request is pending and the requester sees no approve button',
    /pending/.test(t) &&
      (await p2.getByRole('button', { name: 'Approve extension' }).count()) === 0,
  )
  const after = (await api('finance_head', 'GET', `${F}/carry-balances?limit=100`)).body.items.find(
    (b) => b.id === live.id,
  )
  const ext = after.extensions[0]
  const self = await api('accounts_maker_2', 'POST', `${F}/carry-extensions/${ext.id}/actions`, {
    action: 'approve',
    reason: 'self approval',
  })
  rec(
    'the requester cannot decide their own extension (403)',
    self.status === 403,
    String(self.status),
  )
  rec(
    'nothing changed before approval: expiry still 2026-12-31',
    after.expiry_date === '2026-12-31',
  )
  await p2.screenshot({ path: `${OUT}/rc432-budget-extension-pending.png`, fullPage: true })
  const H = await openSession(browser, 'finance_head', { app: APP, project: fx.project_id })
  await open(H.page)
  const hrow = H.page.locator('tr', { hasText: '2026-12-31' }).first()
  await hrow.getByRole('button', { name: 'Approve extension' }).click()
  const hd = H.page.getByRole('dialog')
  await hd.getByLabel('Reason').fill('Approved: phase slip confirmed')
  await H.page.screenshot({ path: `${OUT}/rc432-budget-extension-decide.png`, fullPage: true })
  await hd.getByRole('button', { name: 'Confirm' }).click()
  await settle(H.page)
  t = await body(H.page)
  rec(
    'after approval the new expiry and the original date are both shown',
    t.includes('2027-01-31') && /originally 2026-12-31/.test(t),
  )
  await H.page.screenshot({ path: `${OUT}/rc432-budget-extension-approved.png`, fullPage: true })
  const fin = (await api('finance_head', 'GET', `${F}/carry-balances?limit=100`)).body.items.find(
    (b) => b.id === live.id,
  )
  rec(
    'the server keeps original_expiry_date and the extended expiry; remaining is unchanged',
    fin.original_expiry_date === '2026-12-31' &&
      fin.expiry_date === '2027-01-31' &&
      fin.remaining_carried_balance === live.remaining_carried_balance,
    `${fin.original_expiry_date} -> ${fin.expiry_date}`,
  )
}
await saveSessions()
await browser.close()
console.log(`${res.filter(Boolean).length}/${res.length}`)
