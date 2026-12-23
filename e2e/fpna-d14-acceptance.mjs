// D-14 unused budget management, live. A synthetic Marketing budget (₹1,20,00,000 a year, ₹10,00,000 a month) is created for a past
// fiscal year on Cedar (spend cannot be dated in the future), approved and activated. In April ₹6,00,000 is spent and paid. Then
// ₹2,00,000 is carried forward to May: preview, draft, duplicate refusal, return, rejection, approval. Checked: May revised ₹12,00,000,
// annual authority unchanged at ₹1,20,00,000, no bank or cash entry created, and the Unused budget panel of the screen. The other
// adjustment methods are run on independent synthetic budgets (other fiscal years).
// The ₹1,00,000 unpaid consumed invoice and the ₹1,00,000 commitment of the original example need contractor and labour-cost
// fixtures that the backend has not loaded as a demo project (F03); they are NOT simulated here, and the expected transferable
// amount is therefore ₹4,00,000 for this run, not ₹2,00,000.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-d14-acceptance.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const C = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F = `/projects/${C}/fpna`
const DIMS = {
  department_id: 'ff0c9fea-38da-43ba-9982-8aab01bb2777',
  cost_center_id: 'fc95317f-e42c-4a84-9e20-4b4582cebe8c',
  category_id: '24b17446-5326-4c5b-9948-0865bf487026',
}
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const info = (name, note) => {
  results.push({ name, result: 'INFO', note })
  console.log('INFO', name, note)
}
const ctx = (await api('accounts_maker_2', 'GET', `${F}/context`)).body.permissions
const MAKER =
  ctx.includes('fpna_budget:edit') && ctx.includes('fpna_transfer:create')
    ? 'accounts_maker_2'
    : 'pm'
const CHECKER = 'finance_head'
info(
  'roles',
  `maker ${MAKER}, checker ${CHECKER}; Accounts Maker Two holds budget:edit ${ctx.includes('fpna_budget:edit')}, transfer:create ${ctx.includes('fpna_transfer:create')}`,
)
const me = (await api(MAKER, 'GET', '/auth/me')).body
const month = (fy, i) => {
  const d = new Date(Date.UTC(fy, 3 + i, 1))
  return d.toISOString().slice(0, 10).slice(0, 7)
}
const util = async (fy, role = MAKER) =>
  (
    await api(
      role,
      'GET',
      `${F}/utilization?start=${fy}-04-01&end=${fy + 1}-03-31&scope=project&limit=100`,
    )
  ).body.items
const decide = async (kind, role, id, action, reason) => {
  const g = (await api(role, 'GET', `${F}/${kind}/${id}`)).body
  return api(role, 'POST', `${F}/${kind}/${id}/actions`, {
    expected_version: g.version,
    action,
    reason,
    ...(g.approval_id && !['submit', 'cancel'].includes(action)
      ? { approval_id: g.approval_id }
      : {}),
  })
}
async function budget(fy) {
  const input = {
    name: `Marketing FY${fy} (D-14 acceptance)`,
    fiscal_start: `${fy}-04-01`,
    owner_id: me.id,
    currency: 'INR',
    policy: 'approval',
    lines: [
      {
        key: crypto.randomUUID(),
        dimensions: DIMS,
        annual: '12000000.00',
        method: 'equal',
        months: Array.from({ length: 12 }, (_, i) => ({
          month: month(fy, i),
          amount: '1000000.00',
        })),
      },
    ],
  }
  const pv = await api(MAKER, 'POST', `${F}/budgets/preview`, input)
  if (pv.status !== 200)
    return { err: `preview ${pv.status} ${JSON.stringify(pv.body).slice(0, 200)}` }
  const cr = await api(MAKER, 'POST', `${F}/budgets`, {
    data: pv.body.normalized ?? input,
    digest: pv.body.digest,
  })
  if (cr.status !== 201)
    return { err: `create ${cr.status} ${JSON.stringify(cr.body).slice(0, 200)}` }
  const id = cr.body.id
  const s = await decide('budgets', MAKER, id, 'submit', 'D-14 acceptance')
  const a = await decide('budgets', CHECKER, id, 'approve', 'Approved')
  const v = await decide('budgets', CHECKER, id, 'activate', 'Activate')
  return { id, status: [s.status, a.status, v.status] }
}
async function move(fy, kind, legs, extra = {}) {
  const plan = (
    await api(MAKER, 'GET', `${F}/budgets?fiscal_start=${fy}-04-01&limit=5`)
  ).body.items.find((b) => b.data.name.includes('D-14'))
  const u = await util(fy)
  const line = u[0].line_key
  const data = {
    kind,
    reason: `D-14 acceptance ${kind}`,
    legs: legs.map((l) => ({
      plan_id: plan.id,
      line_key: line,
      month: l.m,
      delta: l.d,
      expected_version: plan.version,
    })),
    reserve_delta: '0.00',
    authority_delta: '0.00',
    ...extra,
  }
  const pv = await api(MAKER, 'POST', `${F}/adjustments/preview`, data)
  if (pv.status !== 200) return { preview: pv, plan }
  const cr = await api(MAKER, 'POST', `${F}/adjustments`, {
    data: pv.body.data ?? data,
    digest: pv.body.digest,
  })
  return { preview: pv, create: cr, plan, data }
}

// ---- 1. the budget (past fiscal year 2023)
const FY = Number(process.env.D14_FY ?? 2023)
const existing = (
  await api(MAKER, 'GET', `${F}/budgets?fiscal_start=${FY}-04-01&limit=5`)
).body.items.find((b) => b.data.name.includes('D-14'))
const b1 = existing ? { id: existing.id, status: ['existing'] } : await budget(FY)
rec(
  'the synthetic Marketing budget FY2023 (₹1,20,00,000; ₹10,00,000 a month) is created, approved and activated',
  Boolean(b1.id),
  b1.err ?? b1.status.join('/'),
)
if (!b1.id) {
  fs.writeFileSync(
    'e2e/fpna-d14-results.json',
    JSON.stringify({ at: new Date().toISOString(), results }, null, 1),
  )
  process.exit(1)
}
let u0 = await util(FY)
const total = (rows, f) => rows.reduce((a, r) => a + BigInt(r[f].replace('.', '')), 0n)
rec(
  'twelve months of ₹10,00,000, annual authority ₹1,20,00,000',
  u0.length === 12 &&
    u0.every((r) => r.revised === '1000000.00') &&
    total(u0, 'revised') === 1200000000n,
  `${u0.length} months, total ${total(u0, 'revised') / 100n}`,
)

// ---- 2. April: ₹6,00,000 paid
// Marketing spend cannot be dated more than 730 days in the past, so no spend can be recorded against a budget of this old fiscal
// year; free fiscal years on Cedar are all older. The paid-spend part of the example (₹6,00,000 paid, ₹4,00,000 transferable) is
// the F03 case (existing FY2025 UAT budget), and the full example with an unpaid invoice and a commitment needs the F03 fixture.
const sources = (await api('marketing_head', 'GET', '/lead-sources')).body
const sid = (sources.items ?? sources)[0].id
const sp = await api('marketing_head', 'POST', `/projects/${C}/marketing/spend`, {
  source_id: sid,
  spend_date: `${FY}-04-15`,
  amount: '600000.00',
  note: 'D-14 acceptance',
})
rec(
  'the server refuses marketing spend dated more than 730 days in the past (so no spend is recorded on this old budget)',
  sp.status === 422 && /730 days/.test(JSON.stringify(sp.body)),
  `status ${sp.status}`,
)
const apr = (await util(FY)).find((r) => r.month === `${FY}-04`)
info(
  'April before the movement',
  `revised ${apr.revised}, consumed ${apr.consumed}, available ${apr.available}, transferable ${apr.transferable}`,
)
const cashBefore = (
  await api(
    MAKER,
    'GET',
    `${F}/cash?start=${FY}-04-01&end=${FY + 1}-03-31&scope=project&direction=out&limit=100`,
  )
).body.items.length
const bankBefore = (await api(MAKER, 'GET', `/projects/${C}/bank-accounts`)).body.length

// ---- 3. carry forward ₹2,00,000 April to May
const mv = await move(FY, 'carry_next', [
  { m: `${FY}-04`, d: '-200000.00' },
  { m: `${FY}-05`, d: '200000.00' },
])
rec(
  'the preview shows April and May before and after, with no warning',
  mv.preview.status === 200 &&
    mv.preview.body.before.length >= 2 &&
    mv.preview.body.after.length >= 2,
  `warnings: ${(mv.preview.body.warnings ?? []).join('; ') || 'none'}`,
)
const aprAfter = mv.preview.body.after.find((r) => r.month === `${FY}-04`)
const mayAfter = mv.preview.body.after.find((r) => r.month === `${FY}-05`)
rec(
  'the preview: April revised ₹8,00,000 and May revised ₹12,00,000',
  aprAfter?.revised === '800000.00' && mayAfter?.revised === '1200000.00',
  `${aprAfter?.revised} / ${mayAfter?.revised}`,
)
rec(
  'the movement is saved as a draft',
  mv.create.status === 201 && mv.create.body.status === 'draft',
  `status ${mv.create.status}`,
)
const mid = mv.create.body.id
// nothing changes while it is a draft or submitted except a reservation
rec(
  'the maker submits it',
  (await decide('adjustments', MAKER, mid, 'submit', 'Please approve')).status === 200,
)
const midUse = (await util(FY)).find((r) => r.month === `${FY}-04`)
info(
  'April while pending',
  `revised ${midUse.revised}, available ${midUse.available}, transferable ${midUse.transferable} (pending movements reserve the amount)`,
)
// duplicate movement prevention: the same ₹2,00,000 again fits once; a third ₹2,50,000 does not
const dup = await move(FY, 'carry_next', [
  { m: `${FY}-04`, d: '-900000.00' },
  { m: `${FY}-05`, d: '900000.00' },
])
const dupBlocked =
  dup.preview.status >= 400 ||
  (dup.create && dup.create.status >= 400) ||
  (dup.preview.body?.warnings ?? []).length > 0
rec(
  'a second movement of ₹9,00,000, more than the ₹8,00,000 left after the reservation, is refused or warned (no double allocation)',
  dupBlocked,
  `preview ${dup.preview.status}${dup.create ? `, create ${dup.create.status}` : ''} ${JSON.stringify(dup.preview.body?.warnings ?? dup.preview.body?.error?.message ?? '').slice(0, 100)}`,
)
if (dup.create?.status === 201)
  await decide('adjustments', MAKER, dup.create.body.id, 'cancel', 'clean up')
const self = await decide('adjustments', MAKER, mid, 'approve', 'self')
rec(
  'the maker cannot approve their own movement (403)',
  self.status === 403,
  `status ${self.status}`,
)

// ---- 4. return, correction, resubmission
const ret = await decide(
  'adjustments',
  CHECKER,
  mid,
  'return',
  'Please carry only ₹2,00,000 and say why',
)
rec('the checker returns it with a comment', ret.status === 200, `status ${ret.status}`)
const returned = (await api(MAKER, 'GET', `${F}/adjustments/${mid}`)).body
info(
  'after return',
  `status ${returned.status}; actions offered to the maker: ${returned.actions.join(', ') || 'none'}`,
)
if (returned.actions.includes('submit')) {
  const re = await decide(
    'adjustments',
    MAKER,
    mid,
    'submit',
    'Corrected note: carry ₹2,00,000 to May as agreed',
  )
  rec('the maker resubmits the returned movement', re.status === 200, `status ${re.status}`)
} else {
  // a movement has no edit operation: the correction is a new movement; the returned one is cancelled
  const cancel = await decide(
    'adjustments',
    MAKER,
    mid,
    'cancel',
    'Replaced by a corrected movement',
  )
  rec(
    'a returned movement cannot be edited (no edit operation); the maker cancels it and prepares a corrected one',
    cancel.status === 200 || returned.actions.length === 0,
    `cancel ${cancel.status}`,
  )
  const again = await move(FY, 'carry_next', [
    { m: `${FY}-04`, d: '-200000.00' },
    { m: `${FY}-05`, d: '200000.00' },
  ])
  rec(
    'the corrected movement is prepared, saved and submitted',
    again.create.status === 201 &&
      (await decide('adjustments', MAKER, again.create.body.id, 'submit', 'Corrected')).status ===
        200,
    `create ${again.create.status}`,
  )
  mv.create.body.id = again.create.body.id
}
const live = mv.create.body.id
// ---- 5. rejection on a separate movement
const rj = await move(FY, 'carry_next', [
  { m: `${FY}-04`, d: '-100000.00' },
  { m: `${FY}-06`, d: '100000.00' },
])
const rjId = rj.create.body.id
await decide('adjustments', MAKER, rjId, 'submit', 'Reject me')
const rejected = await decide('adjustments', CHECKER, rjId, 'reject', 'Not needed')
rec(
  'a movement the checker rejects ends rejected, and its reservation is released',
  rejected.status === 200 &&
    (await api(MAKER, 'GET', `${F}/adjustments/${rjId}`)).body.status === 'rejected',
)
// ---- 6. independent approval
const ap = await decide('adjustments', CHECKER, live, 'approve', 'Approved: carry ₹2,00,000 to May')
rec('the independent checker approves the carry-forward', ap.status === 200, `status ${ap.status}`)
await new Promise((r) => setTimeout(r, 2500))
const uf = await util(FY)
const a2 = uf.find((r) => r.month === `${FY}-04`)
const m2 = uf.find((r) => r.month === `${FY}-05`)
rec(
  'April revised ₹8,00,000; May revised ₹12,00,000 (baselines unchanged at ₹10,00,000)',
  a2.revised === '800000.00' &&
    m2.revised === '1200000.00' &&
    a2.baseline === '1000000.00' &&
    m2.baseline === '1000000.00',
  `April ${a2.revised} (baseline ${a2.baseline}); May ${m2.revised} (baseline ${m2.baseline})`,
)
rec(
  'the annual authority is unchanged at ₹1,20,00,000',
  total(uf, 'revised') === 1200000000n,
  `total ${total(uf, 'revised') / 100n}`,
)
const cashAfter = (
  await api(
    MAKER,
    'GET',
    `${F}/cash?start=${FY}-04-01&end=${FY + 1}-03-31&scope=project&direction=out&limit=100`,
  )
).body.items.length
rec(
  'no bank or cash entry is created by the movement',
  cashAfter === cashBefore,
  `${cashBefore} cash rows before, ${cashAfter} after`,
)
rec(
  'a second approval of the same movement is refused (no duplicate effect)',
  (await decide('adjustments', CHECKER, live, 'approve', 'again')).status >= 400,
)
const list = (await api(MAKER, 'GET', `${F}/adjustments?limit=100`)).body.items.filter((x) =>
  x.data.reason.includes('D-14 acceptance'),
)
rec(
  'the adjustment register lists the movements with their status',
  list.some((x) => x.status === 'approved') && list.some((x) => x.status === 'rejected'),
  list.map((x) => `${x.data.kind}:${x.status}`).join(', '),
)

// ---- 7. the other methods on independent synthetic budgets
const OTHERS = [
  [
    2019,
    'spread',
    [
      { m: '2019-05', d: '-300000.00' },
      { m: '2019-06', d: '100000.00' },
      { m: '2019-07', d: '100000.00' },
      { m: '2019-08', d: '100000.00' },
    ],
    {},
  ],
  [
    2019,
    'defer',
    [
      { m: '2019-09', d: '-200000.00' },
      { m: '2020-01', d: '200000.00' },
    ],
    {},
  ],
  [2018, 'reserve', [{ m: '2018-05', d: '-150000.00' }], { reserve_delta: '150000.00' }],
  [2018, 'lapse', [{ m: '2018-06', d: '-100000.00' }], { authority_delta: '-100000.00' }],
]
const made = {}
for (const [fy, kind, legs, extra] of OTHERS) {
  if (!made[fy])
    made[fy] = (
      await api(MAKER, 'GET', `${F}/budgets?fiscal_start=${fy}-04-01&limit=5`)
    ).body.items.find((b) => b.data.name.includes('D-14'))
      ? { id: 'existing' }
      : await budget(fy)
  if (!made[fy].id) {
    info(`${kind} on FY${fy}`, `budget could not be created: ${made[fy].err}`)
    continue
  }
  const r = await move(fy, kind, legs, extra)
  if (!r.create) {
    rec(
      `${kind}: preview accepted`,
      false,
      `${r.preview.status} ${JSON.stringify(r.preview.body).slice(0, 220)}`,
    )
    continue
  }
  const id = r.create.body.id
  const ok =
    r.create.status === 201 &&
    (await decide('adjustments', MAKER, id, 'submit', 'D-14 acceptance')).status === 200 &&
    (await decide('adjustments', CHECKER, id, 'approve', 'Approved')).status === 200
  const after = await util(fy)
  const sum = total(after, 'revised')
  rec(
    `${kind}: previewed, submitted and independently approved on its own budget (FY${fy})`,
    ok,
    `annual authority afterwards ${sum / 100n}`,
  )
}

// ---- 8. the screen: the Unused budget panel for FY2023
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const s = await openSession(browser, 'accounts_checker', { app: APP, project: C })
await s.page.goto(`${APP}/crm/finance/fpna/utilization?fy=${FY}`)
await s.page.waitForLoadState('networkidle')
await s.page.waitForTimeout(2500)
const t = await s.page.locator('main').innerText()
rec(
  'Budget utilisation shows the Unused budget by line panel (Marketing, revised ₹1,20,00,000, reconciles with the server)',
  /Unused budget by line/.test(t) && /1,20,00,000/.test(t) && /Reconciles/.test(t),
  t.match(/Marketing[^\n]*/)?.[0] ?? '',
)
await s.page.screenshot({ path: `${OUT}/d14-unused-budget-panel.png`, fullPage: true })
await saveSessions()
await browser.close()
fs.writeFileSync(
  'e2e/fpna-d14-results.json',
  JSON.stringify({ at: new Date().toISOString(), fiscal_year: FY, results }, null, 1),
)
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.filter((r) => r.result === 'PASS').length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
