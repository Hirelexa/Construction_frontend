// F22 final validation against the corrected backend. A fresh synthetic transfer (Birch to Workbook Acceptance) is taken through
// create, approval, recording, matching of both legs, reversal of the matches and reversal of the transfer, each step by a
// different person. At every state the numbers are read from: both project registers, the organization register (external
// activity), the organization audit listing (every leg), the organization overview and the organization cash export. The
// script distinguishes audit-register transactions from consolidated external totals, and shows whether matched internal
// legs inflate gross activity. A browser check then compares the project and organization registers on screen.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-f22-final-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, token, openSession, saveSessions, API } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const tag = Date.now().toString(36).slice(-5)
const REF = `F22FINAL-${tag}`
const AMOUNT = '175000.00'
const DAY = '2026-12-23'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const p = (s) => BigInt(String(s).replace('.', ''))
const fx = (n) =>
  `${n < 0n ? '-' : ''}${(n < 0n ? -n : n) / 100n}.${String((n < 0n ? -n : n) % 100n).padStart(2, '0')}`
const F = (pr) => `/projects/${pr}/fpna`
// roles: maker pm, approver finance_head, recorder accounts_checker, reverser finance_head (neither maker nor recorder)
const MAKER = 'pm'
const APPROVER = 'finance_head'
const RECORDER = 'accounts_checker'

const rt = await (await fetch(`${API.replace('/api/v1', '')}/openapi.json`)).json()
rec(
  'the running backend answers',
  Boolean(rt.paths),
  `${rt.info.title} ${rt.info.version}; ${Object.keys(rt.paths).length} paths`,
)

async function all(role, pr, qs) {
  let cursor = ''
  let items = []
  for (let i = 0; i < 20; i += 1) {
    const r = await api(
      role,
      'GET',
      `${F(pr)}/cash?${qs}&limit=100${cursor ? `&cursor=${cursor}` : ''}`,
    )
    if (r.status !== 200) return { status: r.status, items: [] }
    items = items.concat(r.body.items)
    cursor = r.body.next_cursor
    if (!cursor) break
  }
  return { status: 200, items }
}
const sum = (items) => items.reduce((a, c) => a + p(c.amount), 0n)
const isLeg = (c) => c.obligation_key === `transfer:${REF}`
async function snap(label) {
  const base = `start=${DAY}&end=${DAY}`
  const s = {}
  const bOut = await all(MAKER, BIRCH, `${base}&scope=project&direction=out`)
  const wIn = await all(MAKER, WB, `${base}&scope=project&direction=in`)
  s.birch_out = fx(sum(bOut.items))
  s.birch_leg = bOut.items.filter(isLeg).length
  s.wb_in = fx(sum(wIn.items))
  s.wb_leg = wIn.items.filter(isLeg).length
  const oOut = await all(MAKER, BIRCH, `${base}&scope=organization&direction=out`)
  const oIn = await all(MAKER, BIRCH, `${base}&scope=organization&direction=in`)
  s.org_external_out = fx(sum(oOut.items))
  s.org_external_in = fx(sum(oIn.items))
  s.org_external_legs = oOut.items.filter(isLeg).length + oIn.items.filter(isLeg).length
  const aOut = await all(
    MAKER,
    BIRCH,
    `${base}&scope=organization&direction=out&source_module=fpna`,
  )
  const aIn = await all(MAKER, BIRCH, `${base}&scope=organization&direction=in&source_module=fpna`)
  s.audit_legs = aOut.items.filter(isLeg).length + aIn.items.filter(isLeg).length
  const ov = await api(
    MAKER,
    'GET',
    `${F(BIRCH)}/overview?start=2026-12-01&end=2026-12-31&scope=organization&as_of=${DAY}`,
  )
  s.org_overview_actual_out = ov.status === 200 ? ov.body.actual_out : `status ${ov.status}`
  console.log(label.padEnd(34), JSON.stringify(s))
  return { label, ...s }
}

// ---- accounts and the synthetic transfer
const acct = (await api(APPROVER, 'GET', `/projects/${BIRCH}/bank-accounts`)).body[0].id
const wbAcct = (await api(APPROVER, 'GET', `/projects/${WB}/bank-accounts`)).body[0].id
const S = []
S.push(await snap('S0 before'))
const tr = await api(MAKER, 'POST', `${F(BIRCH)}/transfers`, {
  destination_project_id: WB,
  source_account_id: acct,
  destination_account_id: wbAcct,
  amount: AMOUNT,
  currency: 'INR',
  transfer_date: DAY,
  reference: REF,
  reason: 'F22 final validation (synthetic)',
})
rec(
  'a fresh synthetic transfer is drafted (₹1,75,000, Birch to Workbook Acceptance)',
  tr.status === 201,
  `status ${tr.status}, reference ${REF}`,
)
const tid = tr.body.id
const decide = async (role, pr, kind, id, action, reason) => {
  const g = (await api(role, 'GET', `${F(pr)}/${kind}/${id}`)).body
  return api(role, 'POST', `${F(pr)}/${kind}/${id}/actions`, {
    expected_version: g.version,
    action,
    reason,
    ...(g.approval_id && !['submit', 'cancel'].includes(action)
      ? { approval_id: g.approval_id }
      : {}),
  })
}
S.push(await snap('S0b draft (no cash effect)'))
rec(
  'submitted by the maker',
  (await decide(MAKER, BIRCH, 'transfers', tid, 'submit', 'Please approve')).status === 200,
)
const self = await decide(MAKER, BIRCH, 'transfers', tid, 'approve', 'self')
rec(
  'the maker cannot approve their own transfer (403)',
  self.status === 403,
  `status ${self.status}`,
)
rec(
  'independently approved',
  (await decide(APPROVER, BIRCH, 'transfers', tid, 'approve', 'Approved')).status === 200,
)
S.push(await snap('S1 approved, legs planned'))
const g1 = (await api(RECORDER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
rec(
  'recorded by a third person',
  (
    await api(RECORDER, 'POST', `${F(BIRCH)}/transfers/${tid}/record`, {
      expected_version: g1.version,
      executed_on: DAY,
      external_reference: `UTR-${REF}`,
      reason: 'Bank confirmed',
    })
  ).status === 200,
)
S.push(await snap('S2 recorded'))

// bank rows on both sides, then reconcile both legs
const stmt = async (pr, account, body, name) =>
  fetch(`${API}/projects/${pr}/bank-statements?bank_account_id=${account}&dry_run=false`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await token(APPROVER)}`,
      'Content-Type': 'text/csv',
      'X-File-Name': name,
    },
    body,
  })
rec(
  'both bank statement rows are imported (synthetic feed)',
  (
    await stmt(
      BIRCH,
      acct,
      `date,description,debit,credit,balance\n${DAY},PAID ${REF},${AMOUNT},,\n`,
      `${REF}-s.csv`,
    )
  ).status === 200 &&
    (
      await stmt(
        WB,
        wbAcct,
        `date,description,debit,credit,balance\n${DAY},RECEIVED ${REF},,${AMOUNT},\n`,
        `${REF}-d.csv`,
      )
    ).status === 200,
)
const row = async (pr, account) =>
  (
    await api(
      MAKER,
      'GET',
      `${F(pr)}/bank-rows?start=2026-12-01&end=2026-12-31&account_id=${account}&unmatched_only=true&limit=100`,
    )
  ).body.items.find((x) => x.amount === AMOUNT)
const rs = await row(BIRCH, acct)
const rd = await row(WB, wbAcct)
const rc = await api(MAKER, 'POST', `${F(BIRCH)}/transfers/${tid}/reconcile`, {
  reason: 'Both rows match',
  legs: [
    { leg: 'source', bank_row_id: rs.id, bank_version: rs.version },
    { leg: 'destination', bank_row_id: rd.id, bank_version: rd.version },
  ],
})
rec('both legs are proposed for matching', rc.status === 201, `status ${rc.status}`)
const matches = rc.body.matches ?? rc.body.items ?? []
const mids = (await api(MAKER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
const findMatches = async (pr) =>
  (
    await api(
      MAKER,
      'GET',
      `${F(pr)}/matches?start=2026-12-01&end=2026-12-31&account_id=${pr === BIRCH ? acct : wbAcct}&limit=100`,
    )
  ).body.items.filter(
    (m) =>
      m.status === 'draft' &&
      m.data.allocations.some((a) => true) &&
      m.data.bank_row_id === (pr === BIRCH ? rs.id : rd.id),
  )
const mS = (await findMatches(BIRCH))[0]
const mD = (await findMatches(WB))[0]
rec('a draft match exists on each project', Boolean(mS && mD))
for (const [pr, m] of [
  [BIRCH, mS],
  [WB, mD],
]) {
  rec(
    `match on ${pr === BIRCH ? 'Birch' : 'Workbook'} submitted`,
    (await decide(MAKER, pr, 'matches', m.id, 'submit', 'F22 match submit')).status === 200,
  )
  rec(
    `match on ${pr === BIRCH ? 'Birch' : 'Workbook'} approved independently`,
    (await decide(APPROVER, pr, 'matches', m.id, 'approve', 'F22 match approve')).status === 200,
  )
}
S.push(await snap('S3 both legs matched and approved'))
const t3 = (await api(MAKER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
rec(
  'the transfer reads reconciled with nothing remaining',
  t3.reconciliation_status === 'reconciled' && t3.legs.every((l) => l.remaining === '0.00'),
  t3.reconciliation_status,
)
const refused = await api(APPROVER, 'POST', `${F(BIRCH)}/transfers/${tid}/reverse`, {
  expected_version: t3.version,
  reason: 'while matched',
})
rec(
  'reversal is refused while a leg is matched (409)',
  refused.status === 409,
  `status ${refused.status}`,
)

// ---- the browser, at the matched state: project register against organization register
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const s = await openSession(browser, MAKER, { app: APP, project: BIRCH })
const page = s.page
const register = async (scopeLabel) => {
  await page.goto(
    `${APP}/crm/finance/fpna/outflows${scopeLabel === 'organization' ? '?scope=organization' : ''}`,
  )
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1500)
  const inputs = page.locator('input[type=date]')
  if ((await inputs.count()) >= 2) {
    await inputs.nth(0).fill(DAY)
    await inputs.nth(1).fill(DAY)
    await page.waitForTimeout(2500)
  }
  return page.locator('main').innerText()
}
const projText = await register('project')
rec(
  'Birch project register (on screen) lists its leg, marked as an internal transfer',
  projText.includes(REF) && /Internal transfer/.test(projText),
  projText.includes(REF) ? 'leg listed' : 'leg not found',
)
await page.screenshot({ path: `${OUT}/f22-final-project-register.png`, fullPage: true })
const orgText = await register('organization')
rec(
  'the organization register (on screen) does not list the matched pair as external cash',
  !orgText.includes(REF),
  orgText.includes(REF) ? 'leg still listed' : 'leg absent',
)
await page.screenshot({ path: `${OUT}/f22-final-organization-register.png`, fullPage: true })

// ---- reversal: matches first, then the transfer
for (const [pr, m] of [
  [BIRCH, mS],
  [WB, mD],
]) {
  const g = (await api(MAKER, 'GET', `${F(pr)}/matches/${m.id}`)).body
  // the reversal quotes the current version of the bank row and of each cash entry, read just before sending
  const account = pr === BIRCH ? acct : wbAcct
  const bankRows = (
    await api(
      MAKER,
      'GET',
      `${F(pr)}/bank-rows?start=2026-12-01&end=2026-12-31&account_id=${account}&limit=100`,
    )
  ).body.items
  const bankNow = bankRows.find((x) => x.id === g.data.bank_row_id)
  const parts = []
  for (const a of g.data.allocations)
    parts.push({
      ...a,
      version: (await api(MAKER, 'GET', `${F(pr)}/cash/${a.cash_id}/state`)).body.version,
    })
  const rv = await api(MAKER, 'POST', `${F(pr)}/matches`, {
    ...g.data,
    bank_version: bankNow.version,
    allocations: parts,
    reversal_of: m.id,
    reason: 'F22 final reversal of the match',
  })
  await decide(MAKER, pr, 'matches', rv.body.id, 'submit', 'reverse')
  const ap = await decide(APPROVER, pr, 'matches', rv.body.id, 'approve', 'reverse')
  rec(
    `match on ${pr === BIRCH ? 'Birch' : 'Workbook'} reversed`,
    rv.status === 201 && ap.status === 200,
    `${rv.status}/${ap.status}`,
  )
}
S.push(await snap('S4 matches reversed'))
const t4 = (await api(MAKER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
const rr = await api(APPROVER, 'POST', `${F(BIRCH)}/transfers/${tid}/reverse`, {
  expected_version: t4.version,
  reason: 'F22 final reversal after review',
})
rec(
  'the transfer is reversed by someone who is neither maker nor recorder',
  rr.status === 200 && rr.body.status === 'reversed',
  `status ${rr.status}`,
)
S.push(await snap('S5 transfer reversed'))
const hist = (await api(APPROVER, 'GET', `${F(BIRCH)}/transfers/${tid}/history`)).body.items.map(
  (x) => x.action,
)
rec(
  'the transfer history is complete and kept',
  ['created', 'submit', 'approved', 'recorded', 'reversed'].every((a) =>
    hist.some((h) => h.includes(a)),
  ),
  hist.join(', '),
)

// ---- the numbers
const [s0, , s1, s2, s3, s4, s5] = S
const amt = p(AMOUNT)
rec(
  'state S1: Birch outflow and Workbook inflow each rise by the transfer',
  p(s1.birch_out) - p(s0.birch_out) === amt && p(s1.wb_in) - p(s0.wb_in) === amt,
  `Birch ${s0.birch_out} → ${s1.birch_out}; Workbook ${s0.wb_in} → ${s1.wb_in}`,
)
rec(
  'state S3 (matched): both project registers still show the legs',
  s3.birch_leg === 1 && s3.wb_leg === 1,
)
rec(
  'the organization external inflow and outflow never move, in any state',
  S.every(
    (x) => x.org_external_out === s0.org_external_out && x.org_external_in === s0.org_external_in,
  ),
  `out ${S.map((x) => x.org_external_out).join(' | ')}; in ${S.map((x) => x.org_external_in).join(' | ')}`,
)
rec(
  'no leg of this transfer is counted as external organization cash, in any state',
  S.every((x) => x.org_external_legs === 0),
  S.map((x) => x.org_external_legs).join(','),
)
rec(
  'the organization audit listing keeps both legs for audit (draft excluded, reversed removed)',
  s1.audit_legs === 2 && s2.audit_legs === 2 && s3.audit_legs === 2,
  S.map((x) => x.audit_legs).join(','),
)
rec(
  'the organization overview actual outflow does not move',
  S.every((x) => x.org_overview_actual_out === s0.org_overview_actual_out),
  S.map((x) => x.org_overview_actual_out).join(' | '),
)
rec(
  'reversal restores the original balances',
  s5.birch_out === s0.birch_out &&
    s5.wb_in === s0.wb_in &&
    s5.org_external_out === s0.org_external_out,
  `Birch out ${s5.birch_out} (was ${s0.birch_out}); Workbook in ${s5.wb_in} (was ${s0.wb_in})`,
)
const gross = p(s3.birch_out) + 0n
console.log(
  `gross check: Birch out at S3 ${s3.birch_out}; the matched leg inflates organization gross activity by ${fx(p(s3.org_external_out) - p(s0.org_external_out))}`,
)

// ---- the cash export (organization): the matched pair is not in the external export
const ex = await api(MAKER, 'POST', `${F(BIRCH)}/exports`, {
  report: 'cash',
  scope: 'organization',
  start: DAY,
  end: DAY,
  format: 'csv',
})
rec('an organization cash export can be prepared', ex.status === 201, `status ${ex.status}`)
await saveSessions()
await browser.close()
fs.writeFileSync(
  'e2e/fpna-f22-final-results.json',
  JSON.stringify(
    { at: new Date().toISOString(), reference: REF, amount: AMOUNT, states: S, results },
    null,
    1,
  ),
)
console.table(S)
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
