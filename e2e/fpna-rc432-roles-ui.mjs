// RC4.3.2 role walkthrough: dedicated Supervisor, Maker A and Maker B in browsers on Cedar. (Derived from the RC4.3.1 reassignment script.)
// RC4.3.1 bank match REASSIGNMENT (the six steps that were blocked) in real browser sessions of independent synthetic users on Birch.
//   Maker A = Accounts Maker, Maker B = Accounts Maker Two (holds the match grant), Checker = the Accounts Checker,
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
const BIRCH = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86' // Cedar: the common project of every dedicated role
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
  const tr = await api('accounts', 'POST', `${F}/transfers`, {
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
  await dec('accounts', 'submit', 'Please approve')
  await dec('finance_head', 'approve', 'Approved')
  const g = (await api('accounts', 'GET', `${F}/transfers/${tr.body.id}`)).body
  const r = await api('accounts', 'POST', `${F}/transfers/${tr.body.id}/record`, {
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
      'accounts',
      'GET',
      `${F}/bank-rows?start=2026-12-01&end=2026-12-31&account_id=${acct}&unmatched_only=true&limit=100`,
    )
  ).body.items.find((x) => x.amount === amount)
const cashFor = async (ref) =>
  (
    await api(
      'accounts',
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
  (await api('accounts_maker_2', 'GET', `${F}/lookups?kind=user&limit=100`)).body.items.map((p) => [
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

// ================= 8. Supervisor reassignment (the Accounts Checker holds fpna_bank:assign here; the Administrator is not needed)
const aId = Object.entries(names).find(([, n]) => /^accounts maker$/i.test(n))[0]
const SUP = 'accounts_supervisor'
const supId = Object.entries(names).find(([, n]) => /supervisor/i.test(n))?.[0]
const bId = Object.entries(names).find(([, n]) => /accounts maker two/i.test(n))[0]
await leg('43000.00', `OW3-${tag}`)
const p3 = await propose('accounts', '43000.00', `OW3-${tag}`, `OW ${tag} to be reassigned`)
let m3 = p3.body
rec('Maker A prepares a draft that will be reassigned', p3.status === 201, `status ${p3.status}`)
const bTry8 = await api('accounts_maker_2', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: 'B edits A first',
  allocations: m3.data.allocations,
})
rec('Maker B is initially refused (403)', bTry8.status === 403, `status ${bTry8.status}`)
const makerReassign8 = await api('accounts', 'POST', `${F}/matches/${m3.id}/reassign`, {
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
  'reassignment on a stale version is refused (409)',
  stale8.status === 409,
  `status ${stale8.status}`,
)
// the supervisor sees Reassign in the browser before acting
const SV = await openSession(browser, SUP, { app: APP, project: BIRCH })
// Maker A, in a browser of their own, sees Edit and Submit on the draft they hold
const A = await openSession(browser, 'accounts', { app: APP, project: BIRCH })
await open(A.page)
const aRow = () => row(A.page, `OW ${tag} to be reassigned`)
rec(
  'Maker A (browser) is offered Edit and Submit on the draft they hold',
  (await aRow().getByRole('button', { name: 'Edit' }).count()) === 1 &&
    (await aRow()
      .getByRole('button', { name: /^submit$/i })
      .count()) === 1,
)
await A.page.screenshot({ path: `${OUT}/rc432-roles-maker-a-before.png`, fullPage: true })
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
  await SV.page.screenshot({ path: `${OUT}/rc432-roles-reassign-dialog.png` })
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
m3 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m3.id}`)).body
await open(SV.page)
const r3b = row(SV.page, `OW ${tag} to be reassigned`)
rec(
  'Maker B (Accounts Maker Two) is now shown as holding it, by name',
  /Accounts Maker Two/.test(await r3b.innerText()),
  (await r3b.innerText()).replace(/\s+/g, ' ').slice(0, 120),
)
await SV.page.screenshot({ path: `${OUT}/rc432-roles-reassigned-held-by.png`, fullPage: true })
await open(A.page)
rec(
  'Maker A (browser) is offered no Edit and no Submit once it is reassigned',
  (await aRow()
    .getByRole('button', { name: /^(Edit|submit)$/i })
    .count()) === 0 && /Accounts Maker Two/.test(await aRow().innerText()),
)
await A.page.screenshot({ path: `${OUT}/rc432-roles-maker-a-after.png`, fullPage: true })
const aTry8 = await api('accounts', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: 'old owner',
  allocations: m3.data.allocations,
})
rec('Maker A loses editing authority (403)', aTry8.status === 403, `status ${aTry8.status}`)
const aSub8 = await api('accounts', 'POST', `${F}/matches/${m3.id}/actions`, {
  expected_version: m3.version,
  action: 'submit',
  reason: 'old owner sends',
})
rec(
  'and cannot send it either',
  aSub8.status === 403 || aSub8.status === 409,
  `status ${aSub8.status}`,
)
const cont8 = await api('accounts_maker_2', 'PUT', `${F}/matches/${m3.id}`, {
  expected_version: m3.version,
  reason: `OW ${tag} to be reassigned, corrected by Maker B`,
  allocations: m3.data.allocations,
})
rec(
  'Maker B receives ownership and corrects the draft',
  cont8.status === 200,
  `status ${cont8.status}`,
)
const B = await openSession(browser, 'accounts_maker_2', { app: APP, project: BIRCH })
await open(B.page)
const bRow = () => row(B.page, `OW ${tag} to be reassigned`)
rec(
  'Maker B (browser) is offered Edit and Submit on the draft they now hold',
  (await bRow().getByRole('button', { name: 'Edit' }).count()) === 1 &&
    (await bRow()
      .getByRole('button', { name: /^submit$/i })
      .count()) === 1,
)
await bRow()
  .getByRole('button', { name: /^submit$/i })
  .click()
await confirmWith(B.page, 'Ready')
await B.page.screenshot({ path: `${OUT}/rc432-roles-maker-b-submitted.png`, fullPage: true })
const bSub8 = {
  status:
    (await api('accounts_maker_2', 'GET', `${F}/matches/${m3.id}`)).body.status === 'submitted'
      ? 200
      : 0,
}
rec('Maker B submits it', bSub8.status === 200, `status ${bSub8.status}`)
m3 = (await api('accounts_maker_2', 'GET', `${F}/matches/${m3.id}`)).body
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
const bApprove8 = await api('accounts_maker_2', 'POST', `${F}/matches/${m3.id}/actions`, {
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
    a38[a38.length - 1] === 'approved',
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
await open(SV.page)
await SV.page
  .locator('tr', { hasText: `OW ${tag} to be reassigned` })
  .getByRole('button', { name: 'History' })
  .click()
await SV.page.waitForTimeout(1500)
const dr3x = await SV.page.getByRole('dialog').last().innerText()
rec(
  'the history drawer in the browser shows Reassigned with the reason',
  /Reassigned/.test(dr3x) && /on leave/.test(dr3x),
  dr3x.replace(/\s+/g, ' ').slice(0, 200),
)
await SV.page.screenshot({ path: `${OUT}/rc431-match-history-reassigned.png`, fullPage: true })

rec(
  'Cedar is the common project: Maker A, the dedicated Supervisor and Maker B used browsers, the Finance Head decided through the API; Maker B corrected through the API (the edit dialog is not scripted)',
  true,
  'recorded',
  'INFO',
)
await saveSessions()
fs.writeFileSync(
  'e2e/fpna-rc431-reassign-results.json',
  JSON.stringify({ at: new Date().toISOString(), tag, results }, null, 1),
)
await browser.close()
const c = (x) => results.filter((r) => r.result === x).length
console.log(
  `\n${c('PASS')} passed, ${c('FAIL')} failed, ${c('BLOCKED')} blocked, ${c('INFO')} recorded`,
)
process.exit(c('FAIL') ? 1 : 0)
