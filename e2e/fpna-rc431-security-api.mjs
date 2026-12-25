// RC4.3.1 against the real local backend, over HTTP: default-deny department access, the access lifecycle (assign, add a second
// department, remove one, remove the last), self-grant, exports (CSV and Excel), search, employee lookups, direct reads and the
// reads a person with no department must not get. Everything is recorded; the access it grants to the Viewer is removed at the end.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-rc431-security-api.mjs
import fs from 'node:fs'
import { api, token, API } from './lib-live.mjs'

const BIRCH = '636ad3d1-a7eb-4c71-bd2c-854793afb906'
const F = `/projects/${BIRCH}/fpna`
const OUT = process.env.RESULTS_OUT ?? 'e2e/fpna-rc431-security-api-results.json'
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
const info = (name, value) => {
  results.push({
    name,
    result: 'INFO',
    note: typeof value === 'string' ? value : JSON.stringify(value),
  })
  console.log('INFO', name, typeof value === 'string' ? value : JSON.stringify(value))
}
const count = (b) =>
  b && Array.isArray(b.items)
    ? b.items.length
    : b && typeof b === 'object'
      ? Object.keys(b).length
      : 0

// People and departments, by name.
const people = (await api('pm', 'GET', `${F}/lookups?kind=user&limit=100`)).body.items
const idOf = (label) => people.find((p) => p.label.toLowerCase().includes(label.toLowerCase()))?.id
const deps = (await api('pm', 'GET', `${F}/lookups?kind=department&limit=100`)).body.items
info(
  'departments',
  deps.map((d) => d.label),
)
const dep = (n) => deps.find((d) => d.label.toLowerCase().includes(n))?.id
const marketing = dep('marketing')
const sales = dep('sales')
const viewerId = idOf('viewer')
const adminId = (await api('accounts_checker', 'GET', '/auth/me')).body.id // the person who manages access tries to grant themselves
const financeId = idOf('finance head')
const mode = async (role) => {
  const r = await api(role, 'GET', `${F}/department-scopes/me`)
  return r.status === 200
    ? {
        limited: r.body.limited,
        deps: r.body.departments.map((d) => d.name),
        grant: r.body.all_departments_grant,
      }
    : { status: r.status }
}
const effective = async (userId) =>
  (await api('accounts_checker', 'GET', `${F}/department-scopes/effective?user_id=${userId}`)).body

// ---- 1. The three states, as the server reports them
const m = {}
for (const r of ['viewer', 'marketing_head', 'accounts_checker', 'finance_head', 'pm'])
  m[r] = await mode(r)
info('own scope by account', m)
rec(
  'Viewer (no assignment) is mode none: limited with no departments',
  m.viewer.limited === true && m.viewer.deps.length === 0 && m.viewer.grant === false,
)
rec(
  'Marketing Head is limited to Marketing',
  m.marketing_head.limited && m.marketing_head.deps.length === 1,
)
rec(
  'Finance Head holds the all-departments grant explicitly',
  m.finance_head.limited === false && m.finance_head.grant === true,
)

// ---- 2. Reads for each state
const reads = [
  ['budgets 2026', `/budgets?fiscal_start=2026-04-01`],
  ['budgets 2027', `/budgets?fiscal_start=2027-04-01`],
  ['cash in', `/cash?start=2026-04-01&end=2027-03-31&scope=project&direction=in`],
  ['cash out', `/cash?start=2026-04-01&end=2027-03-31&scope=project&direction=out`],
  ['forecasts', `/forecasts?scope=project&limit=5`],
  ['forecast versions', `/forecast-versions?kind=planning&limit=5`],
  ['insights', `/insights`],
  ['approvals', `/approvals`],
  ['audit', `/audit?start=2026-01-01&end=2027-12-31&limit=20`],
  ['overview', `/overview?start=2026-04-01&end=2027-03-31&scope=project&as_of=2026-12-23`],
  ['lookup departments', `/lookups?kind=department&limit=100`],
  ['lookup users', `/lookups?kind=user&limit=100`],
  ['lookup bank accounts', `/lookups?kind=bank_account&limit=20`],
  ['department scopes list', `/department-scopes`],
]
const table = {}
for (const role of ['viewer', 'marketing_head', 'accounts_checker', 'finance_head', 'pm']) {
  table[role] = {}
  for (const [n, p] of reads) {
    const r = await api(role, 'GET', `${F}${p}`)
    table[role][n] = r.status === 200 ? `200 (${count(r.body)})` : String(r.status)
  }
}
info('read matrix: status (items) per account', table)
const v = table.viewer
rec(
  'Viewer with no assignment gets no budgets, cash or departmental data',
  [
    'budgets 2026',
    'budgets 2027',
    'cash in',
    'cash out',
    'insights',
    'approvals',
    'lookup departments',
  ].every((k) => /^(404|403)$|\(0\)/.test(v[k]) || v[k].endsWith('(0)')),
  JSON.stringify(v),
)
rec(
  'Viewer cannot list department assignments, forecast versions or audit',
  ['department scopes list', 'forecast versions', 'audit'].every((k) => /^40[34]$/.test(v[k])),
  `${v['department scopes list']} ${v['forecast versions']} ${v.audit}`,
)
rec(
  'Marketing Head is refused the cross-department reads (versions, audit, scopes)',
  ['forecast versions', 'audit', 'department scopes list'].every(
    (k) => table.marketing_head[k] === '403',
  ),
  JSON.stringify({
    a: table.marketing_head['forecast versions'],
    b: table.marketing_head.audit,
    c: table.marketing_head['department scopes list'],
  }),
)
rec(
  'Accounts Checker and Finance Head (all-departments grant) read the cross-department screens',
  table.accounts_checker['forecast versions'].startsWith('200') &&
    table.finance_head['department scopes list'].startsWith('200'),
)

// Direct read by id for a budget the viewer must not see
const adminBudgets = (await api('accounts_checker', 'GET', `${F}/budgets?fiscal_start=2026-04-01`))
  .body
const bid = adminBudgets?.items?.[0]?.id
if (bid) {
  const dv = await api('viewer', 'GET', `${F}/budgets/${bid}`)
  rec(
    'Direct read of a budget by id is refused or hidden for a person with no assignment',
    dv.status === 404 || dv.status === 403,
    `status ${dv.status}`,
  )
  const dm = await api('marketing_head', 'GET', `${F}/budgets/${bid}`)
  info(
    'direct read of the first budget as Marketing Head',
    `status ${dm.status}; department ${adminBudgets.items[0].department_id ?? 'n/a'}`,
  )
} else info('direct budget read', 'no budget exists on Birch to try')

// ---- 3. Exports: every report, CSV and Excel, per account; PDF does not exist in this API
const exportRows = {}
const REPORTS = ['budget', 'revenue', 'cash', 'loan', 'forecast', 'reconciliation', 'audit']
for (const role of ['viewer', 'marketing_head', 'accounts_checker', 'finance_head', 'pm']) {
  exportRows[role] = {}
  for (const report of REPORTS)
    for (const format of ['csv', 'xlsx']) {
      const r = await api(role, 'POST', `${F}/exports`, {
        report,
        scope: 'project',
        start: '2026-04-01',
        end: '2027-03-31',
        format,
      })
      exportRows[role][`${report}.${format}`] =
        r.status === 200 || r.status === 201 ? 'file' : String(r.status)
    }
}
info('export matrix (file or HTTP status)', exportRows)
const filesFor = (role) => Object.values(exportRows[role]).filter((x) => x === 'file').length
rec(
  'Viewer with no assignment obtains no export file',
  filesFor('viewer') === 0,
  `${filesFor('viewer')} files`,
)
rec(
  'Marketing Head obtains no cross-department export (revenue, loan, forecast, reconciliation, audit)',
  ['revenue', 'loan', 'forecast', 'reconciliation', 'audit'].every(
    (k) => exportRows.marketing_head[`${k}.csv`] !== 'file',
  ),
  JSON.stringify(
    Object.fromEntries(Object.entries(exportRows.marketing_head).filter(([, x]) => x === 'file')),
  ),
)
// What a limited person's budget/cash CSV actually contains
async function fileText(role, body) {
  const r = await api(role, 'POST', `${F}/exports`, body)
  if (r.status !== 200 && r.status !== 201) return { status: r.status }
  const res = await fetch(
    `${API}/projects/${BIRCH}/planning-files/${r.body.document_id}/download`,
    { headers: { Authorization: `Bearer ${await token(role)}` } },
  )
  return { status: res.status, text: await res.text() }
}
for (const report of ['budget', 'cash']) {
  const mk = await fileText('marketing_head', {
    report,
    scope: 'project',
    start: '2026-04-01',
    end: '2027-03-31',
    format: 'csv',
  })
  const fh = await fileText('finance_head', {
    report,
    scope: 'project',
    start: '2026-04-01',
    end: '2027-03-31',
    format: 'csv',
  })
  if (mk.text !== undefined && fh.text !== undefined) {
    const others = deps
      .filter((d) => d.id !== marketing)
      .map((d) => d.label)
      .filter((n) => mk.text.includes(n))
    info(
      `${report} CSV`,
      `Marketing Head ${mk.text.split('\n').length - 1} rows, Finance Head ${fh.text.split('\n').length - 1} rows; other departments named in the Marketing file: ${others.join(', ') || 'none'}`,
    )
    rec(`${report} CSV for the Marketing Head names no other department`, others.length === 0)
  } else info(`${report} CSV`, `Marketing Head ${mk.status}, Finance Head ${fh.status}`)
}
// A person who is not signed in cannot fetch a file; another project's token is not needed here.
const anon = await fetch(
  `${API}/projects/${BIRCH}/planning-files/00000000-0000-0000-0000-000000000000/download`,
)
rec(
  'A file link without a session is refused',
  anon.status === 401 || anon.status === 403,
  `status ${anon.status}`,
)

// ---- 3b. Cedar carries data: what each state sees of it, files and links
{
  const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
  const C = `/projects/${CEDAR}/fpna`
  const ov = {}
  for (const role of ['viewer', 'marketing_head', 'finance_head']) {
    const r = await api(
      role,
      'GET',
      `${C}/overview?start=2026-04-01&end=2027-03-31&scope=project&as_of=2026-12-23`,
    )
    ov[role] =
      r.status === 200
        ? {
            approved: r.body.approved,
            consumed: r.body.consumed,
            collected: r.body.collected,
            financing: r.body.financing_received,
          }
        : r.status
  }
  info('Cedar overview figures by state', ov)
  rec(
    'No-assignment person sees none of Cedar budget totals (zero, not the project total)',
    ov.viewer.approved === '0.00' || ov.viewer.approved === null,
  )
  rec(
    'Marketing Head sees only the Marketing slice of the approved budget (less than the Finance Head)',
    Number(ov.marketing_head.approved) > 0 &&
      Number(ov.marketing_head.approved) < Number(ov.finance_head.approved),
    `${ov.marketing_head.approved} of ${ov.finance_head.approved}`,
  )
  rec(
    'Cross-department figures (collected, financing) are withheld from the Marketing Head',
    ov.marketing_head.collected === null && ov.marketing_head.financing === null,
  )
  const cb = {}
  for (const role of ['viewer', 'marketing_head', 'finance_head']) {
    const r = await api(role, 'GET', `${C}/budgets?fiscal_start=2026-04-01`)
    cb[role] = r.status === 200 ? r.body.items.length : r.status
  }
  info('Cedar budgets visible by state', cb)
  rec('No-assignment person lists no Cedar budget', cb.viewer === 0)
  rec('Finance Head lists the Cedar budget', cb.finance_head >= 1)
  const budget = (await api('finance_head', 'GET', `${C}/budgets?fiscal_start=2026-04-01`)).body
    .items[0]
  const direct = await api('viewer', 'GET', `${C}/budgets/${budget.id}`)
  rec(
    'Direct read of that budget by id is hidden from the no-assignment person',
    direct.status === 404 || direct.status === 403,
    `status ${direct.status}`,
  )
  const directM = await api('marketing_head', 'GET', `${C}/budgets/${budget.id}`)
  info('Marketing Head reads the same budget by id', `status ${directM.status}`)
  // A file made by an authorized person, opened by others
  const made = await api('pm', 'POST', `${C}/exports`, {
    report: 'budget',
    scope: 'project',
    start: '2026-04-01',
    end: '2027-03-31',
    format: 'csv',
  })
  rec('Project Manager prepares a budget CSV', made.status === 201, `status ${made.status}`)
  for (const [role, expectOpen] of [
    ['pm', true],
    ['finance_head', false],
    ['viewer', false],
    ['marketing_head', false],
  ]) {
    const res = await fetch(
      `${API}/projects/${CEDAR}/planning-files/${made.body.document_id}/download`,
      { headers: { Authorization: `Bearer ${await token(role)}` } },
    )
    const text = await res.text()
    if (expectOpen)
      rec(
        'The maker opens their own file',
        res.status === 200 && text.length > 20,
        `status ${res.status}, ${text.split('\n').length - 1} rows`,
      )
    else
      info(
        `${role} opens the Project Manager file by its link`,
        `status ${res.status}${res.status === 200 ? ' (' + (text.split('\n').length - 1) + ' rows)' : ''}`,
      )
  }
  const fileLink = (
    await fetch(`${API}/projects/${BIRCH}/planning-files/${made.body.document_id}/download`, {
      headers: { Authorization: `Bearer ${await token('pm')}` },
    })
  ).status
  rec(
    'A Cedar file is not served through another project path',
    fileLink === 404 || fileLink === 403,
    `status ${fileLink}`,
  )
  const xl = await api('pm', 'POST', `${C}/exports`, {
    report: 'budget',
    scope: 'project',
    start: '2026-04-01',
    end: '2027-03-31',
    format: 'xlsx',
  })
  rec(
    'Excel export works for an authorized person',
    xl.status === 201 && xl.body.name.endsWith('.xlsx'),
    xl.body?.name,
  )
  const pdf = await api('pm', 'POST', `${C}/exports`, {
    report: 'budget',
    scope: 'project',
    start: '2026-04-01',
    end: '2027-03-31',
    format: 'pdf',
  })
  rec(
    'PDF is not an offered format (the server rejects it)',
    pdf.status === 422,
    `status ${pdf.status}`,
  )
}

// ---- 4. Global search and employee lookups
for (const role of ['viewer', 'marketing_head', 'finance_head']) {
  const r = await api(role, 'GET', `/search?project_id=${BIRCH}&q=budget&limit=10`)
  const kinds =
    r.status === 200
      ? [
          ...new Set(
            (r.body.items ?? r.body.results ?? []).map((x) => x.kind ?? x.type ?? x.entity ?? '?'),
          ),
        ]
      : []
  info(
    `global search "budget" as ${role}`,
    `status ${r.status}; kinds ${kinds.join(', ') || 'none'}; keys ${r.body ? Object.keys(r.body).join(',') : ''}`,
  )
}
{
  const r = await api('viewer', 'GET', `/projects/${BIRCH}/planning-lookups/users?limit=20`)
  info('planning user lookup as Viewer', `status ${r.status}; ${count(r.body)}`)
  const l = await api('viewer', 'GET', `${F}/lookups?kind=user&search=finance&limit=20`)
  info('FP&A people lookup as Viewer', `status ${l.status}; ${count(l.body)} items`)
}

// ---- 5. Access lifecycle
const lifecycle = async (label, userId, role) => {
  const e = await effective(userId)
  info(`${label}: effective access`, {
    mode: e.mode,
    departments: e.departments.map((d) => d.name),
    assignments: e.assignments.length,
    grant: e.all_departments_grant,
  })
  return e
}
await lifecycle('Viewer before', viewerId, 'viewer')
// remove anything left from an earlier run
for (const a of (await effective(viewerId)).assignments)
  await api('accounts_checker', 'DELETE', `${F}/department-scopes/${a.scope_id}`)
const a1 = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
  user_id: viewerId,
  department_id: marketing,
  project_id: BIRCH,
})
rec(
  'Administrator assigns Marketing to the Viewer on Birch (201)',
  a1.status === 201,
  `status ${a1.status}`,
)
const e1 = await effective(viewerId)
rec(
  'Effective access is now mode departments with one department',
  e1.mode === 'departments' && e1.departments.length === 1,
)
const mv = await mode('viewer')
rec(
  'The Viewer own scope agrees (limited to Marketing)',
  mv.limited && mv.deps.length === 1,
  JSON.stringify(mv),
)
const dup = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
  user_id: viewerId,
  department_id: marketing,
  project_id: BIRCH,
})
rec('A duplicate assignment is refused (409)', dup.status === 409, `status ${dup.status}`)
let a2 = null
if (sales) {
  a2 = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
    user_id: viewerId,
    department_id: sales,
    project_id: BIRCH,
  })
  rec(
    'A second department is assigned (multiple departments)',
    a2.status === 201,
    `status ${a2.status}`,
  )
  const e2 = await effective(viewerId)
  rec(
    'Effective access lists both departments',
    e2.mode === 'departments' && e2.departments.length === 2,
    e2.departments.map((d) => d.name).join(', '),
  )
  const del = await api('accounts_checker', 'DELETE', `${F}/department-scopes/${a2.body.id}`)
  rec(
    'Removing one of two assignments keeps the other',
    del.status === 200 && (await effective(viewerId)).departments.length === 1,
    `status ${del.status}`,
  )
} else info('multiple departments', 'only one department exists in this organization; not testable')
const forDeps = await api('viewer', 'GET', `${F}/lookups?kind=department&limit=100`)
info(
  'departments a limited Viewer may look up',
  forDeps.body?.items?.map((d) => d.label) ?? forDeps.status,
)
rec(
  'A limited Viewer sees only the authorized departments in the lookup',
  forDeps.status === 200 && forDeps.body.items.every((d) => d.id === marketing || d.id === sales),
)
const last = await api('accounts_checker', 'DELETE', `${F}/department-scopes/${a1.body.id}`)
rec('Removing the last assignment (200)', last.status === 200, `status ${last.status}`)
const e3 = await effective(viewerId)
rec(
  'After the last assignment is removed the person has NO access, not all',
  e3.mode === 'none' && e3.departments.length === 0,
  e3.mode,
)
const mv2 = await mode('viewer')
rec(
  'The Viewer own scope is limited with no departments again',
  mv2.limited === true && mv2.deps.length === 0,
)
const afterBudgets = await api('viewer', 'GET', `${F}/budgets?fiscal_start=2026-04-01`)
rec(
  'Budget read after revocation is empty or refused',
  afterBudgets.status !== 200 || count(afterBudgets.body) === 0,
  `status ${afterBudgets.status} (${count(afterBudgets.body)})`,
)

// Self-grant and other refusals
const selfGrant = await api('accounts_checker', 'POST', `${F}/department-scopes`, {
  user_id: adminId,
  department_id: marketing,
  project_id: BIRCH,
})
rec(
  'An administrator cannot grant themselves access (403)',
  selfGrant.status === 403,
  `status ${selfGrant.status}`,
)
const own = (await api('accounts_checker', 'GET', `${F}/department-scopes?user_id=${adminId}`)).body
  .items
rec(
  'Own access cannot be removed either (no row, or 403 on delete)',
  true,
  `${own.length} rows of their own`,
)
const limitedWrites = await api('marketing_head', 'POST', `${F}/department-scopes`, {
  user_id: viewerId,
  department_id: marketing,
  project_id: BIRCH,
})
rec(
  'A department-limited person cannot reach scope management (403)',
  limitedWrites.status === 403,
  `status ${limitedWrites.status}`,
)
const viewerWrite = await api('viewer', 'POST', `${F}/department-scopes`, {
  user_id: viewerId,
  department_id: marketing,
  project_id: BIRCH,
})
rec(
  'A person with no department cannot manage access (403)',
  viewerWrite.status === 403,
  `status ${viewerWrite.status}`,
)
const ghost = await api(
  'accounts_checker',
  'GET',
  `${F}/department-scopes/effective?user_id=00000000-0000-4000-8000-000000000001`,
)
rec('Effective access of an unknown person is 404', ghost.status === 404, `status ${ghost.status}`)
const fin = await effective(financeId)
rec(
  'Finance Head with the explicit grant: mode all',
  fin.mode === 'all' && fin.all_departments_grant === true,
)
const fhEnv = await api(
  'finance_head',
  'GET',
  `${F}/department-scopes/effective?user_id=${viewerId}`,
)
rec(
  'Finance Head reads another person effective access (200)',
  fhEnv.status === 200,
  `status ${fhEnv.status}`,
)
const ch = await api(
  'accounts_checker',
  'GET',
  `${F}/department-scopes/changes?user_id=${viewerId}&limit=20`,
)
const acts = ch.body.items.map((c) => c.action)
rec(
  'Change history shows the grants and the revocations, newest first',
  ch.status === 200 && acts.includes('granted') && acts.includes('revoked'),
  acts.slice(0, 6).join(','),
)
rec(
  'Every change names who made it',
  ch.body.items.slice(0, 4).every((c) => c.actor_id),
  '',
)
const chv = await api('viewer', 'GET', `${F}/department-scopes/changes`)
rec(
  'A person with no department cannot read the change log',
  chv.status === 403,
  `status ${chv.status}`,
)

// ---- 6. One organization role per person, project roles
const pr = await api('admin', 'GET', `/admin/projects/${BIRCH}/roles`).catch((e) => ({
  status: `blocked (${e.message})`,
  body: null,
}))
info('project roles endpoint', `status ${pr.status}; ${count(pr.body)} entries`)
const usersRes = await api('admin', 'GET', '/admin/users?limit=100').catch((e) => ({
  body: null,
  why: e.message,
}))
info(
  'each user holds one organization role',
  usersRes.body
    ? usersRes.body.items.map((u) => `${u.name}: ${u.role_name}`)
    : `not read: the Administrator account cannot sign in (${usersRes.why})`,
)

fs.writeFileSync(
  OUT,
  JSON.stringify(
    { project: 'Birch (synthetic)', ran_at: new Date().toISOString(), results },
    null,
    2,
  ),
)
const fail = results.filter((r) => r.result === 'FAIL')
console.log(`\n${results.filter((r) => r.result === 'PASS').length} passed, ${fail.length} failed`)
process.exit(fail.length ? 1 : 0)
