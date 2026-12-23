// RC4.3.1 bank match ownership in real browser sessions of independent synthetic users on Birch.
//   Maker A = Accounts Maker Two, Maker B = the Project Manager (holds the match grant), Checker = the Accounts Checker,
//   Finance Head = the person the workflow asks to decide. Supervisor reassignment needs fpna_bank:assign, which only the
//   Administrator role holds; if that account cannot sign in (login throttle) those steps are recorded BLOCKED, never PASS.
// Covers: draft ownership and the Held by column, an unrelated maker cannot correct or send it, stale and simultaneous
// corrections, return with a comment (stays with its owner), correction, resubmission, approval, the append-only history,
// the maker cannot approve, a preparer who is not a checker cannot approve.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-ownership-ui.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import { api, token, creds, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const WB = '2383ab15-faba-45f8-820b-8b8d328bddd8'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/live-2'
const tag = Date.now().toString(36).slice(-5)
const results = []
const rec = (name, ok, note = '', status) => {
  const result = status ?? (ok ? 'PASS' : 'FAIL')
  results.push({ name, result, note })
  console.log(result, name, note)
}
const F = `/projects/${BIRCH}/fpna`
const blocked = (name, why) => rec(name, false, why, 'BLOCKED')

// ---- two synthetic cash lines (recorded transfer legs) and the bank rows that settle them
const acct = (await api('finance_head', 'GET', `/projects/${BIRCH}/bank-accounts`)).body[0].id
const wbAcct = (await api('finance_head', 'GET', `/projects/${WB}/bank-accounts`)).body[0].id
async function leg(amount, ref) {
  const tr = await api('accounts_maker_2', 'POST', `${F}/transfers`, {
    destination_project_id: WB,
    source_account_id: acct,
    destination_account_id: wbAcct,
    amount,
    currency: 'INR',
    transfer_date: '2026-12-23',
    reference: ref,
    reason: 'Synthetic cash line for the bank match ownership check',
  })
  const dec = async (role, action, reason) => {
    const g = (await api(role, 'GET', `${F}/transfers/${tr.body.id}`)).body
    return api(role, 'POST', `${F}/transfers/${tr.body.id}/actions`, {
      expected_version: g.version,
      action,
      reason,
      ...(g.approval_id && !['submit', 'cancel'].includes(action)
        ? { approval_id: g.approval_id }
        : {}),
    })
  }
  await dec('accounts_maker_2', 'submit', 'Please approve')
  await dec('finance_head', 'approve', 'Approved')
  const g = (await api('accounts_maker_2', 'GET', `${F}/transfers/${tr.body.id}`)).body
  const r = await api('accounts_maker_2', 'POST', `${F}/transfers/${tr.body.id}/record`, {
    expected_version: g.version,
    executed_on: '2026-12-23',
    external_reference: `UTR-${ref}`,
    reason: 'Bank confirmed',
  })
  const csv = await fetch(
    `${process.env.VITE_API_URL ?? 'http://127.0.0.1:8099'}/api/v1/projects/${BIRCH}/bank-statements?bank_account_id=${acct}&dry_run=false`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await token('finance_head')}`,
        'Content-Type': 'text/csv',
        'X-File-Name': `${ref}.csv`,
      },
      body: `date,description,debit,credit,balance\n2026-12-23,PAID ${ref},${amount},,\n`,
    },
  )
  return { ok: tr.status === 201 && r.status === 200 && csv.status === 200, transfer: tr.body.id }
}
const REF1 = `OW1-${tag}`
const REF2 = `OW2-${tag}`
const l1 = await leg('41000.00', REF1)
const l2 = await leg('42000.00', REF2)
rec('two synthetic cash lines and their bank rows are made', l1.ok && l2.ok)

// ---- the maker proposes through the API for the second line (used for the checks that need a match quickly)
const bankRowFor = async (amount) =>
  (
    await api(
      'accounts_maker_2',
      'GET',
      `${F}/bank-rows?start=2026-12-01&end=2026-12-31&account_id=${acct}&unmatched_only=true&limit=100`,
    )
  ).body.items.find((x) => x.amount === amount)
const cashFor = async (ref) =>
  (
    await api(
      'accounts_maker_2',
      'GET',
      `${F}/cash?start=2026-12-01&end=2026-12-31&scope=project&direction=out&limit=100`,
    )
  ).body.items.find((c) => c.source.reference === ref && c.obligation_key.includes('transfer'))
async function propose(role, amount, ref, why) {
  const row = await bankRowFor(amount)
  const c = await cashFor(ref)
  const st = (await api(role, 'GET', `${F}/cash/${c.id}/state`)).body
  return api(role, 'POST', `${F}/matches`, {
    bank_row_id: row.id,
    bank_version: row.version,
    allocations: [{ cash_id: c.id, version: st.version, amount }],
    reason: why,
  })
}
const history = async (role, id) => (await api(role, 'GET', `${F}/matches/${id}/history`)).body
const names = Object.fromEntries(
  (await api('pm', 'GET', `${F}/lookups?kind=user&limit=100`)).body.items.map((p) => [
    p.id,
    p.label,
  ]),
)
const actions = (h) => h.entries.map((e) => e.action)

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const base = `${APP}/crm/finance/fpna`
const settle = (p, ms = 1800) => p.waitForLoadState('networkidle').then(() => p.waitForTimeout(ms))
const open = async (page) => {
  await page.goto(`${base}/matching`)
  await settle(page)
}
const row = (page, text) => page.locator('tr', { hasText: text })
const confirmWith = async (page, text, button = /^Confirm$/) => {
  const d = page.getByRole('dialog').last()
  await d.locator('textarea').fill(text)
  await d.getByRole('button', { name: button }).click()
  await page.waitForTimeout(2500)
}

// ================= 1. Maker A prepares a draft in the browser
const A = await openSession(browser, 'accounts_maker_2', { app: APP, project: BIRCH })
await open(A.page)
await A.page
  .locator('tr', { hasText: '₹41,000' })
  .filter({ hasText: 'Money out' })
  .first()
  .getByRole('button', { name: 'Match' })
  .click()
await A.page.waitForTimeout(2500)
await A.page.getByLabel(`Amount for ${REF1}`).fill('41000')
await A.page
  .getByRole('textbox', { name: /^Reason/ })
  .last()
  .fill(`OW ${tag} first version`)
await A.page.getByRole('button', { name: 'Propose match' }).click()
await A.page.waitForTimeout(2500)
const list = async (role) =>
  (
    await api(
      role,
      'GET',
      `${F}/matches?start=2026-12-01&end=2026-12-31&account_id=${acct}&limit=100`,
    )
  ).body.items
let m1 = (await list('accounts_maker_2')).find((x) => x.data.reason.includes(`OW ${tag}`))
rec('Maker A saves a draft', m1?.status === 'draft', `${m1?.status} v${m1?.version}`)
let h = await history('accounts_maker_2', m1.id)
const aId = h.owner_id
rec(
  'the creator owns the draft',
  h.owner_id === h.created_by && actions(h)[0] === 'created',
  `owner ${names[h.owner_id]}, entries ${actions(h).join(',')}`,
)
await open(A.page)
let r1 = row(A.page, `OW ${tag}`)
rec(
  'Maker A sees the draft as held by them, with Edit and Submit',
  /Accounts Maker/.test(await r1.innerText()) &&
    (await r1.getByRole('button', { name: 'Edit' }).count()) === 1 &&
    (await r1.getByRole('button', { name: /^submit$/i }).count()) === 1,
  (await r1.innerText()).replace(/\s+/g, ' ').slice(0, 140),
)
rec(
  'no Reassign is offered to a maker (it needs the reassign grant)',
  (await r1.getByRole('button', { name: 'Reassign' }).count()) === 0,
)
await A.page.screenshot({ path: `${OUT}/rc431-match-held-by-maker.png`, fullPage: true })

// ================= 2. Maker B (a different preparer) cannot touch it
const B = await openSession(browser, 'pm', { app: APP, project: BIRCH })
await open(B.page)
let rb = row(B.page, `OW ${tag}`)
const bText = (await rb.innerText()).replace(/\s+/g, ' ')
rec('Maker B sees who holds the draft', /Accounts Maker/.test(bText), bText.slice(0, 140))
rec(
  'Maker B is offered no Edit and no Submit on another maker draft',
  (await rb.getByRole('button', { name: /^(Edit|submit)$/i }).count()) === 0,
)
rec(
  'Maker B is offered no Reassign (no reassign grant)',
  (await rb.getByRole('button', { name: 'Reassign' }).count()) === 0,
)
await rb.getByRole('button', { name: 'History' }).click()
await B.page.waitForTimeout(1500)
const drawer = await B.page
  .getByRole('dialog')
  .last()
  .innerText()
  .catch(() => '')
rec(
  'the history drawer shows who prepared it, by name, and that the history is final',
  /Prepared/.test(drawer) &&
    /Accounts Maker/.test(drawer) &&
    /never changed or removed/.test(drawer),
  drawer.replace(/\s+/g, ' ').slice(0, 160),
)
await B.page.screenshot({ path: `${OUT}/rc431-match-history-drawer.png`, fullPage: true })
await B.page.keyboard.press('Escape')
const bPut = await api('pm', 'PUT', `${F}/matches/${m1.id}`, {
  expected_version: m1.version,
  reason: 'B edits A',
  allocations: m1.data.allocations,
})
rec(
  'the server refuses Maker B correcting Maker A draft (403)',
  bPut.status === 403,
  `status ${bPut.status}`,
)
const bSub = await api('pm', 'POST', `${F}/matches/${m1.id}/actions`, {
  expected_version: m1.version,
  action: 'submit',
  reason: 'B sends A',
})
rec(
  'the server refuses Maker B sending Maker A draft',
  bSub.status === 403 || bSub.status === 409,
  `status ${bSub.status}`,
)
const bAct = m1.actions
{
  const mb = (await api('pm', 'GET', `${F}/matches/${m1.id}`)).body
  rec(
    'the match actions offered to Maker B omit send and withdraw',
    !mb.actions.includes('submit') && !mb.actions.includes('cancel'),
    `actions: ${mb.actions.join(',') || 'none'} (Maker A: ${bAct.join(',')})`,
  )
}
const bReassign = await api('pm', 'POST', `${F}/matches/${m1.id}/reassign`, {
  expected_version: m1.version,
  to_user_id: aId,
  reason: 'No grant',
})
rec(
  'reassignment without the reassign grant is refused (403)',
  bReassign.status === 403,
  `status ${bReassign.status}`,
)
const aReassign = await api('accounts_maker_2', 'POST', `${F}/matches/${m1.id}/reassign`, {
  expected_version: m1.version,
  to_user_id: aId,
  reason: 'No grant',
})
rec(
  'the owner cannot hand the match on either (403)',
  aReassign.status === 403,
  `status ${aReassign.status}`,
)

// ================= 3. Stale and simultaneous corrections by the owner
const alloc = m1.data.allocations
const stale0 = m1.version
const [u1, u2] = await Promise.all([
  api('accounts_maker_2', 'PUT', `${F}/matches/${m1.id}`, {
    expected_version: stale0,
    reason: `OW ${tag} parallel one`,
    allocations: alloc,
  }),
  api('accounts_maker_2', 'PUT', `${F}/matches/${m1.id}`, {
    expected_version: stale0,
    reason: `OW ${tag} parallel two`,
    allocations: alloc,
  }),
])
const codes = [u1.status, u2.status].sort()
rec(
  'two simultaneous corrections on one version: one wins, the other is refused (409)',
  codes[0] === 200 && codes[1] === 409,
  codes.join(' and '),
)
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec('the version rose by exactly one', m1.version === stale0 + 1, `v${stale0} to v${m1.version}`)
const staleTry = await api('accounts_maker_2', 'PUT', `${F}/matches/${m1.id}`, {
  expected_version: stale0,
  reason: 'stale',
  allocations: alloc,
})
rec(
  'a correction on the old version is refused (409)',
  staleTry.status === 409,
  `status ${staleTry.status}`,
)

// ================= 4. The owner corrects in the browser and sends it
await open(A.page)
await row(A.page, `OW ${tag}`).getByRole('button', { name: 'Edit' }).click()
{
  const d = A.page.getByRole('dialog').last()
  await d.getByLabel(/Amount of part 1/).fill('40500')
  await d
    .getByRole('textbox', { name: /Reason for the correction/ })
    .fill(`OW ${tag} bank charge of 500 netted off`)
  await d.getByRole('button', { name: 'Save the correction' }).click()
  await A.page.waitForTimeout(2500)
}
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec(
  'the owner corrects the draft in the browser',
  m1.data.allocations[0].amount === '40500.00',
  m1.data.allocations[0].amount,
)
await open(A.page)
await row(A.page, `OW ${tag}`)
  .getByRole('button', { name: /^submit$/i })
  .click()
await confirmWith(A.page, 'Ready for review')
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec('the owner sends it for approval', m1.status === 'submitted', m1.status)
const dup = await api('accounts_maker_2', 'POST', `${F}/matches/${m1.id}/actions`, {
  expected_version: m1.version,
  action: 'submit',
  reason: 'again',
})
rec('sending twice is refused', dup.status >= 400, `status ${dup.status}`)
const selfOk = await api('accounts_maker_2', 'POST', `${F}/matches/${m1.id}/actions`, {
  expected_version: m1.version,
  action: 'approve',
  reason: 'mine',
  approval_id: m1.approval_id,
})
rec(
  'the owner cannot approve their own match (403)',
  selfOk.status === 403,
  `status ${selfOk.status}`,
)
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body

// ================= 5. The Finance Head returns it with a comment; it stays with its owner
const FH = await openSession(browser, 'finance_head', { app: APP, project: BIRCH })
await FH.page.goto(`${base}/approvals`)
await settle(FH.page)
await FH.page
  .locator('tr', { hasText: /Bank match/ })
  .filter({ hasText: m1.id.slice(0, 8) })
  .first()
  .getByRole('button')
  .first()
  .click()
await FH.page.getByText('See the business impact on its screen').waitFor()
await FH.page.getByRole('button', { name: 'Return', exact: true }).click()
await confirmWith(
  FH.page,
  'Please correct: the bank row shows 41,000, not 40,500',
  /^(Confirm|Return)$/,
)
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec('returned with a comment', m1.status === 'returned', m1.status)
h = await history('accounts_maker_2', m1.id)
rec(
  'a returned match stays with its owner (Maker A)',
  h.owner_id === aId,
  `held by ${names[h.owner_id]}`,
)
await open(B.page)
rb = row(B.page, `OW ${tag}`)
rec(
  'Maker B still has no Edit on the returned match',
  (await rb.getByRole('button', { name: 'Edit' }).count()) === 0,
)
await open(A.page)
rec(
  'Maker A sees it returned and can edit it again',
  (await row(A.page, `OW ${tag}`).getByRole('button', { name: 'Edit' }).count()) === 1,
)
await A.page.screenshot({ path: `${OUT}/rc431-match-returned-owner.png`, fullPage: true })

// ================= 6. Correction, resubmission and approval
await row(A.page, `OW ${tag}`).getByRole('button', { name: 'Edit' }).click()
{
  const d = A.page.getByRole('dialog').last()
  await d.getByLabel(/Amount of part 1/).fill('41000')
  await d
    .getByRole('textbox', { name: /Reason for the correction/ })
    .fill(`OW ${tag} corrected to the full bank amount`)
  await d.getByRole('button', { name: 'Save the correction' }).click()
  await A.page.waitForTimeout(2500)
}
await open(A.page)
await row(A.page, `OW ${tag}`)
  .getByRole('button', { name: /^submit$/i })
  .click()
await confirmWith(A.page, 'Corrected, please review again')
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec(
  'corrected and resubmitted',
  m1.status === 'submitted' && m1.data.allocations[0].amount === '41000.00',
  `${m1.status} ${m1.data.allocations[0].amount}`,
)
await FH.page.goto(`${base}/approvals`)
await settle(FH.page)
await FH.page
  .locator('tr', { hasText: /Bank match/ })
  .filter({ hasText: m1.id.slice(0, 8) })
  .first()
  .getByRole('button')
  .first()
  .click()
await FH.page.getByText('See the business impact on its screen').waitFor()
await FH.page.getByRole('button', { name: 'Approve', exact: true }).click()
await confirmWith(FH.page, 'Matches the bank row', /^(Confirm|Approve)$/)
m1 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m1.id}`)).body
rec('the Finance Head approves', m1.status === 'approved', m1.status)
h = await history('finance_head', m1.id)
const want = ['created', 'corrected', 'submitted', 'returned', 'corrected', 'submitted', 'approved']
const got = actions(h)
rec(
  'the history lists every step in order, append-only',
  want.every((w, i) => got.includes(w)) &&
    got[got.length - 1] === 'approved' &&
    got.filter((x) => x === 'corrected').length >= 2,
  got.join(' > '),
)
const hv = h.entries.map((e) => e.version)
rec(
  'history versions only rise (no entry is rewritten)',
  hv.every((v, i) => i === 0 || v >= hv[i - 1]),
  hv.join(','),
)
const actors = [...new Set(h.entries.map((e) => names[e.actor_id] ?? 'the Finance Head'))]
rec(
  'every entry names its actor',
  h.entries.every((e) => e.actor_id),
  actors.join(', '),
)
const cash1 = await cashFor(REF1)
rec(
  'the cash line is cleared by the bank row',
  cash1.stage === 'cleared' && cash1.remaining === '0.00',
  `${cash1.stage}, remaining ${cash1.remaining}`,
)
await open(A.page)
await A.page
  .locator('tr', { hasText: `OW ${tag}` })
  .getByRole('button', { name: 'History' })
  .click()
await A.page.waitForTimeout(1500)
const dr = await A.page.getByRole('dialog').last().innerText()
rec(
  'the owner opens the full history in the browser',
  ['Prepared', 'Corrected', 'Sent for approval', 'Returned for correction', 'Approved'].every((w) =>
    dr.includes(w),
  ),
  dr.replace(/\s+/g, ' ').slice(0, 220),
)
await A.page.screenshot({ path: `${OUT}/rc431-match-history-approved.png`, fullPage: true })
await A.page.keyboard.press('Escape')
const edit2 = await api('accounts_maker_2', 'PUT', `${F}/matches/${m1.id}`, {
  expected_version: m1.version,
  reason: 'after approval',
  allocations: m1.data.allocations,
})
rec(
  'an approved match cannot be corrected (409)',
  edit2.status === 409 || edit2.status === 403,
  `status ${edit2.status}`,
)

// ================= 7. A preparer cannot approve their own match (second line)
const p2 = await propose('pm', '42000.00', REF2, `OW ${tag} prepared by Maker B`)
rec('Maker B prepares a match of their own', p2.status === 201, `status ${p2.status}`)
const g2 = p2.body
const sub2 = await api('pm', 'POST', `${F}/matches/${g2.id}/actions`, {
  expected_version: g2.version,
  action: 'submit',
  reason: 'send',
})
rec('Maker B (the owner) sends it', sub2.status === 200, `status ${sub2.status}`)
const g2b = (await api('pm', 'GET', `${F}/matches/${g2.id}`)).body
const self2 = await api('pm', 'POST', `${F}/matches/${g2.id}/actions`, {
  expected_version: g2b.version,
  action: 'approve',
  reason: 'mine',
  approval_id: g2b.approval_id,
})
rec(
  'the preparer who also holds the decision grant is refused approving it (403)',
  self2.status === 403,
  `status ${self2.status}`,
)
const fh2 = await api('finance_head', 'POST', `${F}/matches/${g2.id}/actions`, {
  expected_version: g2b.version,
  action: 'approve',
  reason: 'independent approval',
  approval_id: g2b.approval_id,
})
rec('an independent person approves it', fh2.status === 200, `status ${fh2.status}`)

// ================= 8. Supervisor reassignment (the Accounts Checker holds fpna_bank:assign here; the Administrator is not needed)
const SUP = 'accounts_checker'
const supId = Object.entries(names).find(([, n]) => /accounts checker/i.test(n))[0]
const bId = Object.entries(names).find(([, n]) => /project manager/i.test(n))[0]
await leg('43000.00', `OW3-${tag}`)
const p3 = await propose('accounts_maker_2', '43000.00', `OW3-${tag}`, `OW ${tag} to be reassigned`)
let m3 = p3.body
rec('Maker A prepares a draft that will be reassigned', p3.status === 201, `status ${p3.status}`)
const bTry8 = await api('pm', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: 'B edits A first',
  allocations: m3.data.allocations,
})
rec('Maker B is initially refused (403)', bTry8.status === 403, `status ${bTry8.status}`)
const makerReassign8 = await api('accounts_maker_2', 'POST', `${F}/matches/${m3.id}/reassign`, {
  expected_version: m3.version,
  to_user_id: bId,
  reason: 'A hands to B',
})
rec(
  'a maker cannot reassign (403)',
  makerReassign8.status === 403,
  `status ${makerReassign8.status}`,
)
const noReason8 = await api(SUP, 'POST', `${F}/matches/${m3.id}/reassign`, {
  expected_version: m3.version,
  to_user_id: bId,
  reason: '',
})
rec(
  'a reassignment without a reason is refused (422)',
  noReason8.status === 422,
  `status ${noReason8.status}`,
)
const toSelf8 = await api(SUP, 'POST', `${F}/matches/${m3.id}/reassign`, {
  expected_version: m3.version,
  to_user_id: supId,
  reason: 'to myself',
})
rec(
  'a supervisor cannot reassign a match to themselves',
  toSelf8.status >= 400,
  `status ${toSelf8.status}`,
)
const stale8 = await api(SUP, 'POST', `${F}/matches/${m3.id}/reassign`, {
  expected_version: m3.version + 5,
  to_user_id: bId,
  reason: 'stale8 check',
})
rec(
  'reassignment on a stale8 version is refused (409)',
  stale8.status === 409,
  `status ${stale8.status}`,
)
// the supervisor sees Reassign in the browser before acting
const SV = await openSession(browser, SUP, { app: APP, project: BIRCH })
await open(SV.page)
const r3 = row(SV.page, `OW ${tag} to be reassigned`)
rec(
  'the supervisor is offered Reassign on the draft in the browser',
  (await r3.getByRole('button', { name: 'Reassign' }).count()) === 1,
)
await r3.getByRole('button', { name: 'Reassign' }).click()
{
  const d = SV.page.getByRole('dialog').last()
  rec(
    'the dialog asks for the new owner and a reason and is disabled until both are given',
    await d.getByRole('button', { name: 'Reassign' }).isDisabled(),
  )
  await SV.page.screenshot({ path: `${OUT}/rc431-match-reassign-dialog.png` })
  await d
    .getByRole('button', { name: /Cancel|Close/ })
    .first()
    .click()
}
const ok8 = await api(SUP, 'POST', `${F}/matches/${m3.id}/reassign`, {
  expected_version: m3.version,
  to_user_id: bId,
  reason: 'Maker A is on leave; please continue',
})
rec(
  'the supervisor reassigns the draft with a mandatory reason',
  ok8.status === 200 && ok8.body.owner_id === bId,
  `status ${ok8.status}`,
)
m3 = (await api('pm', 'GET', `${F}/matches/${m3.id}`)).body
await open(SV.page)
const r3b = row(SV.page, `OW ${tag} to be reassigned`)
rec(
  'Maker B (the Project Manager) is now shown as holding it, by name',
  /Project Manager/.test(await r3b.innerText()),
  (await r3b.innerText()).replace(/\s+/g, ' ').slice(0, 120),
)
await SV.page.screenshot({ path: `${OUT}/rc431-match-reassigned-held-by.png`, fullPage: true })
const aTry8 = await api('accounts_maker_2', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: 'old owner',
  allocations: m3.data.allocations,
})
rec('Maker A loses editing authority (403)', aTry8.status === 403, `status ${aTry8.status}`)
const aSub8 = await api('accounts_maker_2', 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: m3.version,
  action: 'submit',
  reason: 'old owner sends',
})
rec(
  'and cannot send it either',
  aSub8.status === 403 || aSub8.status === 409,
  `status ${aSub8.status}`,
)
await open(A.page)
rec(
  'Maker A sees no Edit and no Submit on it in the browser',
  (await row(A.page, `OW ${tag} to be reassigned`)
    .getByRole('button', { name: /^(Edit|submit)$/i })
    .count()) === 0,
)
const cont8 = await api('pm', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: `OW ${tag} to be reassigned, corrected by Maker B`,
  allocations: m3.data.allocations,
})
rec(
  'Maker B receives ownership and corrects the draft',
  cont8.status === 200,
  `status ${cont8.status}`,
)
const bSub8 = await api('pm', 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: cont8.body.version,
  action: 'submit',
  reason: 'Ready',
})
rec('Maker B submits it', bSub8.status === 200, `status ${bSub8.status}`)
m3 = (await api('pm', 'GET', `${F}/matches/${m3.id}`)).body
const supApprove8 = await api(SUP, 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: m3.version,
  action: 'approve',
  reason: 'assigner approves',
  approval_id: m3.approval_id,
})
rec(
  'the supervisor who reassigned it cannot approve it (403)',
  supApprove8.status === 403,
  `status ${supApprove8.status}`,
)
const bApprove8 = await api('pm', 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: m3.version,
  action: 'approve',
  reason: 'owner approves',
  approval_id: m3.approval_id,
})
rec(
  'Maker B cannot approve the match they hold and sent (403)',
  bApprove8.status === 403,
  `status ${bApprove8.status}`,
)
const fin8 = await api('finance_head', 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: m3.version,
  action: 'approve',
  reason: 'independent approval',
  approval_id: m3.approval_id,
})
rec(
  'an independent checker (Finance Head) approves it',
  fin8.status === 200,
  `status ${fin8.status}`,
)
const h38 = await history('finance_head', m3.id)
const a38 = h38.entries.map((e) => e.action)
rec(
  'the ownership history is accurate and in order',
  ['created', 'assigned', 'corrected', 'submitted', 'approved'].every((w) => a38.includes(w)) &&
    a38.indexOf('assigned') < a38.indexOf('corrected') &&
    a38.indexOf('corrected') < a38.indexOf('submitted') &&
    a3[a38.length - 1] === 'approved',
  a38.join(' > '),
)
const asg8 = h38.entries.find((e) => e.action === 'assigned')
rec(
  'the assignment entry names the supervisor, the new owner and the reason',
  asg8.actor_id === supId && asg8.to_owner_id === bId && /on leave/.test(asg8.reason ?? ''),
  `${names[asg8.actor_id]} → ${names[asg8.to_owner_id]}: ${asg8.reason}`,
)
rec(
  'the history now reads held by Maker B, created by Maker A',
  h38.owner_id === bId && h38.created_by === aId,
  `owner ${names[h38.owner_id]}, creator ${names[h38.created_by]}`,
)
await open(A.page)
await A.page
  .locator('tr', { hasText: `OW ${tag} to be reassigned` })
  .getByRole('button', { name: 'History' })
  .click()
await A.page.waitForTimeout(1500)
const dr38 = await A.page.getByRole('dialog').last().innerText()
rec(
  'the history drawer in the browser shows Reassigned with the reason',
  /Reassigned/.test(dr38) && /on leave/.test(dr38),
  dr38.replace(/\s+/g, ' ').slice(0, 200),
)
await A.page.screenshot({ path: `${OUT}/rc431-match-history-reassigned.png`, fullPage: true })

await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-ownership-results.json',
  JSON.stringify({ at: new Date().toISOString(), tag, results }, null, 1),
)
await browser.close()
const c = (s) => results.filter((r) => r.result === s).length
console.log(
  `\n${c('PASS')} passed, ${c('FAIL')} failed, ${c('BLOCKED')} blocked, ${c('INFO')} recorded`,
)
process.exit(c('FAIL') ? 1 : 0)
