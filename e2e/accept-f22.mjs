// F22 acceptance journey: an internal transfer (Birch -> Workbook Acceptance) taken through draft, approval, recording, matching of
// both legs, reversal of the matches and reversal of the transfer, each step by a different person. At every state the four
// project registers (Birch in/out, Workbook in/out) and the two organization external registers are read in full from the
// server, for the transfer day and for a wide window. Every rupee that moves against the starting state is attributed to an
// entry: a leg of this transfer (obligation transfer:<reference>) or a named other entry (id, obligation, source, stage, and
// whether it changed amount or moved into or out of the day). The journey fails with the unexplained amount whenever a register
// differs from its expected leg movement; reversal must leave ₹0 unexplained. The screens (project registers, organization
// register) are compared with the server at the start, at the matched state and after reversal.
//
// Without --execute only the preflight, the starting snapshot and the starting screens run (nothing is created).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-f22.mjs [--execute]
import { api, token, openSession, saveSessions, API } from './lib-live.mjs'
import {
  EXECUTE,
  allPages,
  cardOf,
  gotoProject,
  journey,
  launch,
  loadAll,
  paise,
  rupees,
  shot,
} from './accept-lib.mjs'

const J = journey('f22', 'Internal transfer: zero unexplained residue after reversal')
const BIRCH = process.env.F22_SOURCE ?? '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const WB = process.env.F22_DESTINATION ?? '2383ab15-faba-45f8-820b-8b8d328bddd8'
const DAY = process.env.F22_DAY ?? '2026-12-23'
const WIDE = 'start=2026-01-01&end=2027-12-31'
const REF = `F22ACC-${Date.now().toString(36).slice(-5)}`
const AMOUNT = '175000.00'
const AMT = paise(AMOUNT)
const F = (pr) => `/projects/${pr}/fpna`
const MAKER = 'pm'
const APPROVER = 'finance_head'
const RECORDER = 'accounts_checker'
J.evidence.transfer = { reference: REF, amount: AMOUNT, day: DAY, source: BIRCH, destination: WB }

// ---- registers: [name, project, scope, direction, the leg this transfer is expected to put there]
const REGS = [
  ['birch_out', BIRCH, 'project', 'out', true],
  ['birch_in', BIRCH, 'project', 'in', false],
  ['wb_in', WB, 'project', 'in', true],
  ['wb_out', WB, 'project', 'out', false],
  ['org_external_out', BIRCH, 'organization', 'out', false],
  ['org_external_in', BIRCH, 'organization', 'in', false],
]
const isLeg = (c) => c.obligation_key === `transfer:${REF}`
const brief = (c) => ({
  id: c.id,
  amount: c.amount,
  stage: c.stage,
  obligation: c.obligation_key,
  source: `${c.source?.module}/${c.source?.entity_type}/${c.source?.entity_id?.slice(0, 8)}`,
  due_on: c.due_on,
  cleared_on: c.cleared_on,
})
async function snap(label) {
  const s = { label, regs: {} }
  for (const [name, pr, scope, dir] of REGS) {
    const day = await allPages(
      api,
      MAKER,
      `${F(pr)}/cash?start=${DAY}&end=${DAY}&scope=${scope}&direction=${dir}`,
    )
    const wide = await allPages(api, MAKER, `${F(pr)}/cash?${WIDE}&scope=${scope}&direction=${dir}`)
    if (day.status !== 200 || wide.status !== 200)
      s.error = `${name}: status ${day.status}/${wide.status}`
    s.regs[name] = {
      day: new Map(day.items.map((c) => [c.id, c])),
      wide: new Map(wide.items.map((c) => [c.id, c])),
    }
  }
  const audit = []
  for (const dir of ['in', 'out'])
    audit.push(
      ...(
        await allPages(
          api,
          MAKER,
          `${F(BIRCH)}/cash?start=${DAY}&end=${DAY}&scope=organization&direction=${dir}&source_module=fpna`,
        )
      ).items,
    )
  s.audit_legs = audit.filter(isLeg).length
  const ov = await api(
    MAKER,
    'GET',
    `${F(BIRCH)}/overview?start=${DAY.slice(0, 8)}01&end=${DAY.slice(0, 8)}31&scope=organization&as_of=${DAY}`,
  )
  s.org_overview_actual_out = ov.status === 200 ? ov.body.actual_out : `status ${ov.status}`
  s.totals = Object.fromEntries(
    Object.entries(s.regs).map(([k, v]) => [
      k,
      rupees([...v.day.values()].reduce((a, c) => a + paise(c.amount), 0n)),
    ]),
  )
  console.log(label.padEnd(30), JSON.stringify(s.totals), `audit legs ${s.audit_legs}`)
  return s
}
const S = []
// legs expected on screen per state label
const LEGS_LIVE = new Set(['S1 approved', 'S2 recorded', 'S3 matched', 'S4 matches reversed'])
/** Attribute every rupee that moved in each register between S0 and `s`. */
function residue(s0, s) {
  const out = {}
  for (const [name, , , , legReg] of REGS) {
    const a = s0.regs[name]
    const b = s.regs[name]
    const sum = (m) => [...m.values()].reduce((x, c) => x + paise(c.amount), 0n)
    const delta = sum(b.day) - sum(a.day)
    const expected = legReg && LEGS_LIVE.has(s.label) ? AMT : 0n
    const items = []
    const ids = new Set([...a.day.keys(), ...b.day.keys()])
    for (const id of ids) {
      const x = a.day.get(id)
      const y = b.day.get(id)
      const change = (y ? paise(y.amount) : 0n) - (x ? paise(x.amount) : 0n)
      if (change === 0n) continue
      const c = y ?? x
      const why = !x
        ? a.wide.has(id)
          ? 'moved into the day (its date changed)'
          : 'new entry'
        : !y
          ? b.wide.has(id)
            ? 'moved out of the day (its date changed)'
            : 'entry removed'
          : 'amount changed'
      items.push({
        change: rupees(change),
        leg: isLeg(c),
        why,
        ...brief(c),
        before: x && brief(x),
        after: y && brief(y),
      })
    }
    const legChange = items.filter((i) => i.leg).reduce((t, i) => t + paise(i.change), 0n)
    out[name] = {
      delta: rupees(delta),
      expected_leg: rupees(expected),
      leg_change: rupees(legChange),
      unexplained: rupees(delta - expected),
      other_entries: items.filter((i) => !i.leg),
      leg_entries: items.filter((i) => i.leg),
    }
  }
  return out
}
const recordState = (s) => {
  S.push(s)
  const r = residue(S[0], s)
  s.residue = r
  const bad = Object.entries(r).filter(([, v]) => paise(v.unexplained) !== 0n)
  J.check(
    `${s.label}: every rupee attributed (each register moved by exactly its expected transfer leg)`,
    bad.length === 0 && !s.error,
    bad.length
      ? Object.fromEntries(
          bad.map(([k, v]) => [
            k,
            {
              unexplained: v.unexplained,
              delta: v.delta,
              expected_leg: v.expected_leg,
              leg_change: v.leg_change,
              other_entries: v.other_entries,
            },
          ]),
        )
      : { totals: s.totals, error: s.error },
  )
  return s
}

// ---- 0 preflight
const rt = await (
  await fetch(`${API.replace('/api/v1', '')}/openapi.json`)
)
  .json()
  .catch(() => null)
if (!rt?.paths) J.blocked('the backend does not answer', 'backend')
const acct = (await api(APPROVER, 'GET', `/projects/${BIRCH}/bank-accounts`)).body?.[0]?.id
const wbAcct = (await api(APPROVER, 'GET', `/projects/${WB}/bank-accounts`)).body?.[0]?.id
if (!acct || !wbAcct)
  J.blocked(
    'a bank account of Birch or Workbook Acceptance is not readable',
    'backend (F22 fixture)',
  )
const s0 = await snap('S0 before')
if (s0.error) J.blocked(`a register is not readable: ${s0.error}`, 'backend')
S.push(s0)
s0.residue = residue(s0, s0)

// ---- the screens: project registers on screen equal the server
const browser = await launch()
const { page } = await openSession(browser, MAKER)
page.on('dialog', (d) => d.accept())
const screenTotal = async (pr, dir, scope) => {
  await gotoProject(
    page,
    pr,
    `/crm/finance/fpna/${dir === 'in' ? 'inflows' : 'outflows'}?start=${DAY}&end=${DAY}${scope === 'organization' ? '&scope=organization' : ''}`,
  )
  await page.waitForTimeout(1500)
  await loadAll(page)
  const op = (
    await cardOf(
      page,
      dir === 'in' ? /^Operating and investing inflows$/ : /^Operating and investing outflows$/,
    )
      .innerText()
      .catch(() => '')
  ).match(/Amount (\S+) · remaining/)?.[1]
  const fin = (
    await cardOf(page, dir === 'in' ? /^Financing received/ : /^Financing paid/)
      .innerText()
      .catch(() => '')
  ).match(/Amount (\S+)/)?.[1]
  const text = await page.locator('main').innerText()
  return {
    total: op !== undefined && fin !== undefined ? paise(op) + paise(fin) : null,
    op,
    fin,
    listsLeg: text.includes(REF),
  }
}
async function screens(s, legExpected) {
  const out = {}
  for (const [name, pr, scope, dir] of [
    ['birch_out', BIRCH, 'project', 'out'],
    ['wb_in', WB, 'project', 'in'],
    ['org_external_out', BIRCH, 'organization', 'out'],
  ]) {
    const scr = await screenTotal(pr, dir, scope)
    const srv = paise(s.totals[name])
    out[name] = scr
    J.check(
      `${s.label}: screen ${name.replaceAll('_', ' ')} total equals the server (${rupees(srv)})`,
      scr.total === srv,
      {
        server: rupees(srv),
        screen: `operating ${scr.op} + financing ${scr.fin}`,
      },
    )
    const want = scope === 'project' ? legExpected : false
    J.check(
      `${s.label}: screen ${name.replaceAll('_', ' ')} ${want ? 'lists' : 'does not list'} the transfer leg`,
      scr.listsLeg === want,
      {
        screen: scr.listsLeg ? 'leg listed' : 'leg absent',
      },
    )
    await shot(page, `f22-${s.label.split(' ')[0]}-${name}`)
  }
  return out
}
await screens(s0, false)

if (!EXECUTE) {
  await saveSessions()
  await browser.close()
  J.evidence.states = S.map((s) => ({ label: s.label, totals: s.totals }))
  J.finish('read-only: run with --execute for the transfer lifecycle')
}

// ---- 1 the transfer lifecycle (each step by a different person)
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
const tr = await api(MAKER, 'POST', `${F(BIRCH)}/transfers`, {
  destination_project_id: WB,
  source_account_id: acct,
  destination_account_id: wbAcct,
  amount: AMOUNT,
  currency: 'INR',
  transfer_date: DAY,
  reference: REF,
  reason: 'F22 acceptance journey (synthetic)',
})
J.check('a synthetic ₹1,75,000 transfer is drafted', tr.status === 201, {
  server: `status ${tr.status}`,
})
if (tr.status !== 201) {
  await browser.close()
  J.finish('transfer not created')
}
const tid = tr.body.id
J.evidence.transfer.id = tid
recordState(await snap('S0b draft'))
J.check(
  'submitted by the maker',
  (await decide(MAKER, BIRCH, 'transfers', tid, 'submit', 'Please approve')).status === 200,
)
const self = await decide(MAKER, BIRCH, 'transfers', tid, 'approve', 'self')
J.check('the maker cannot approve their own transfer', self.status === 403, {
  server: `status ${self.status}`,
})
J.check(
  'independently approved',
  (await decide(APPROVER, BIRCH, 'transfers', tid, 'approve', 'Approved')).status === 200,
)
recordState(await snap('S1 approved'))
const g1 = (await api(RECORDER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
const recd = await api(RECORDER, 'POST', `${F(BIRCH)}/transfers/${tid}/record`, {
  expected_version: g1.version,
  executed_on: DAY,
  external_reference: `UTR-${REF}`,
  reason: 'Bank confirmed',
})
J.check('recorded by a third person', recd.status === 200, { server: `status ${recd.status}` })
recordState(await snap('S2 recorded'))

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
const st1 = await stmt(
  BIRCH,
  acct,
  `date,description,debit,credit,balance\n${DAY},PAID ${REF},${AMOUNT},,\n`,
  `${REF}-s.csv`,
)
const st2 = await stmt(
  WB,
  wbAcct,
  `date,description,debit,credit,balance\n${DAY},RECEIVED ${REF},,${AMOUNT},\n`,
  `${REF}-d.csv`,
)
J.check(
  'both bank statement rows are imported (synthetic feed)',
  st1.status === 200 && st2.status === 200,
  {
    server: `${st1.status}/${st2.status}`,
  },
)
const bankRow = async (pr, account) =>
  (
    await allPages(
      api,
      MAKER,
      `${F(pr)}/bank-rows?start=${DAY.slice(0, 8)}01&end=${DAY.slice(0, 8)}31&account_id=${account}&unmatched_only=true`,
    )
  ).items.find((x) => x.amount === AMOUNT && (x.description ?? '').includes(REF)) ??
  (
    await allPages(
      api,
      MAKER,
      `${F(pr)}/bank-rows?start=${DAY.slice(0, 8)}01&end=${DAY.slice(0, 8)}31&account_id=${account}&unmatched_only=true`,
    )
  ).items.find((x) => x.amount === AMOUNT)
const rs = await bankRow(BIRCH, acct)
const rd = await bankRow(WB, wbAcct)
J.evidence.bank_rows = {
  source: rs && { id: rs.id, description: rs.description },
  destination: rd && { id: rd.id, description: rd.description },
}
const rc = await api(MAKER, 'POST', `${F(BIRCH)}/transfers/${tid}/reconcile`, {
  reason: 'Both rows match',
  legs: [
    { leg: 'source', bank_row_id: rs?.id, bank_version: rs?.version },
    { leg: 'destination', bank_row_id: rd?.id, bank_version: rd?.version },
  ],
})
J.check('both legs are proposed for matching', rc.status === 201, { server: `status ${rc.status}` })
const draftMatch = async (pr, row) =>
  (
    await allPages(
      api,
      MAKER,
      `${F(pr)}/matches?start=${DAY.slice(0, 8)}01&end=${DAY.slice(0, 8)}31&account_id=${pr === BIRCH ? acct : wbAcct}`,
    )
  ).items.find((m) => m.status === 'draft' && m.data.bank_row_id === row?.id)
const mS = await draftMatch(BIRCH, rs)
const mD = await draftMatch(WB, rd)
J.check('a draft match exists on each project', Boolean(mS && mD))
for (const [pr, m, n] of [
  [BIRCH, mS, 'Birch'],
  [WB, mD, 'Workbook'],
]) {
  J.check(
    `match on ${n} submitted`,
    (await decide(MAKER, pr, 'matches', m?.id, 'submit', 'F22 match submit')).status === 200,
  )
  J.check(
    `match on ${n} approved independently`,
    (await decide(APPROVER, pr, 'matches', m?.id, 'approve', 'F22 match approve')).status === 200,
  )
}
const s3 = recordState(await snap('S3 matched'))
const t3 = (await api(MAKER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
J.check(
  'the transfer reads reconciled with nothing remaining',
  t3.reconciliation_status === 'reconciled' && t3.legs.every((l) => l.remaining === '0.00'),
  {
    server: t3.reconciliation_status,
  },
)
const refused = await api(APPROVER, 'POST', `${F(BIRCH)}/transfers/${tid}/reverse`, {
  expected_version: t3.version,
  reason: 'while matched',
})
J.check('reversal is refused while a leg is matched', refused.status === 409, {
  server: `status ${refused.status}`,
})
await screens(s3, true)

// ---- 2 reversal: the matches first, then the transfer
for (const [pr, m, n, account] of [
  [BIRCH, mS, 'Birch', acct],
  [WB, mD, 'Workbook', wbAcct],
]) {
  const g = (await api(MAKER, 'GET', `${F(pr)}/matches/${m.id}`)).body
  const bankNow = (
    await allPages(
      api,
      MAKER,
      `${F(pr)}/bank-rows?start=${DAY.slice(0, 8)}01&end=${DAY.slice(0, 8)}31&account_id=${account}`,
    )
  ).items.find((x) => x.id === g.data.bank_row_id)
  const parts = []
  for (const a of g.data.allocations)
    parts.push({
      ...a,
      version: (await api(MAKER, 'GET', `${F(pr)}/cash/${a.cash_id}/state`)).body.version,
    })
  J.evidence[`match_${n}_allocations`] = g.data.allocations
  const rv = await api(MAKER, 'POST', `${F(pr)}/matches`, {
    ...g.data,
    bank_version: bankNow?.version,
    allocations: parts,
    reversal_of: m.id,
    reason: 'F22 acceptance reversal of the match',
  })
  await decide(MAKER, pr, 'matches', rv.body?.id, 'submit', 'reverse')
  const ap = await decide(APPROVER, pr, 'matches', rv.body?.id, 'approve', 'reverse')
  J.check(`match on ${n} reversed`, rv.status === 201 && ap.status === 200, {
    server: `${rv.status}/${ap.status}`,
  })
}
recordState(await snap('S4 matches reversed'))
const t4 = (await api(MAKER, 'GET', `${F(BIRCH)}/transfers/${tid}`)).body
const rr = await api(APPROVER, 'POST', `${F(BIRCH)}/transfers/${tid}/reverse`, {
  expected_version: t4.version,
  reason: 'F22 acceptance reversal',
})
J.check(
  'the transfer is reversed by someone who is neither maker nor recorder',
  rr.status === 200 && rr.body?.status === 'reversed',
  {
    server: `status ${rr.status} ${rr.body?.status}`,
  },
)
const s5 = recordState(await snap('S5 transfer reversed'))
const hist =
  (await api(APPROVER, 'GET', `${F(BIRCH)}/transfers/${tid}/history`)).body?.items?.map(
    (x) => x.action,
  ) ?? []
J.check(
  'the transfer history is complete and kept',
  ['created', 'submit', 'approved', 'recorded', 'reversed'].every((a) =>
    hist.some((h) => h.includes(a)),
  ),
  {
    server: hist.join(', '),
  },
)

// ---- 3 the numbers across states
J.check(
  'audit listing keeps both legs while live (approved, recorded, matched)',
  S.filter((s) => ['S1 approved', 'S2 recorded', 'S3 matched'].includes(s.label)).every(
    (s) => s.audit_legs === 2,
  ),
  {
    server: S.map((s) => `${s.label}: ${s.audit_legs}`),
  },
)
J.check(
  'organization overview actual outflow never moves',
  S.every((s) => s.org_overview_actual_out === s0.org_overview_actual_out),
  {
    server: S.map((s) => s.org_overview_actual_out),
  },
)
const total5 = Object.values(s5.residue).reduce(
  (t, v) => t + (paise(v.unexplained) < 0n ? -paise(v.unexplained) : paise(v.unexplained)),
  0n,
)
J.check(
  'after reversal: ₹0 unexplained residue in every register (all balances back to the start)',
  total5 === 0n,
  {
    unexplained_total: rupees(total5),
    per_register: Object.fromEntries(
      Object.entries(s5.residue).map(([k, v]) => [
        k,
        `${v.delta} (unexplained ${v.unexplained}, ${v.other_entries.length} other entries)`,
      ]),
    ),
  },
)
await screens(s5, false)
J.evidence.states = S.map((s) => ({
  label: s.label,
  totals: s.totals,
  audit_legs: s.audit_legs,
  org_overview_actual_out: s.org_overview_actual_out,
  residue: s.residue,
}))
console.table(S.map((s) => ({ state: s.label, ...s.totals })))
await saveSessions()
await browser.close()
J.finish()
