// F17 acceptance journey: the six insight rules, each with its evidence, shown as "Calculated by rules", and nothing decided or
// posted by a rule. READ-ONLY: it lists and opens, it never runs an analysis, runs the rules, converts, reviews or dismisses.
//
// The six rules (backend: Implementation_References/RC4_runtime/RC4_INSIGHT_RULE_VALIDATION.md, tests
// test_fpna_acceptance_fixtures.py::test_f17_*, test_fpna_automation_rules.py, test_fpna_insight_rules.py):
//   1 Budget underspending          insight `underspend`       automation `unused_budget`          past month with free, unspent authority
//   2 Projected budget overrun      insight `overrun`          automation `projected_overrun`      consumed <= authority < consumed + commitments
//                                                              (and `overspend`)                   (overrun insight: spending already above authority)
//   3 Delayed collection            insight `collection_risk`  automation `delayed_collection`     unpaid demand 15+ days overdue, >= 20% of what is owed
//   4 Minimum reserve breach        insight `shortage`         automation `cash_shortage`          a forecast whose cash falls under the reserve
//   5 Marketing channel inefficiency insight `channel_cost`    automation `channel_efficiency`     spend per booking above 2% of the average booking value
//   6 Borrowing dependency          insight `debt_dependency`  automation `borrowing_dependency`   the reserve holds only because of a loan
//
// Project: never guessed. In order:
//   F17_FIXTURE=<path to the fixture json the backend publishes> (default: ../Implementation_References/RC4_runtime/f17-synthetic.json
//   when that file exists). Fields read: project_id (required); zero_bookings_project_id (optional: channel_cost must be silent there).
//   F17_PROJECT=<project id> runs a SURVEY instead (the lead names a project, e.g. Cedar): findings are reported, not accepted.
// Other settings: F17_ROLE (default pm: holds fpna_insight:view), APP_URL, OUT (results json, default in the OS temp dir, never the
// repository). Credentials: LIVE_CREDENTIALS_FILE through lib-live.mjs (one API sign-in and one browser session for F17_ROLE).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> F17_PROJECT=<id> node e2e/accept-f17.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { api, openSession, saveSessions } from './lib-live.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REFS = path.resolve(HERE, '../../Implementation_References/RC4_runtime')
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const ROLE = process.env.F17_ROLE ?? 'pm'
const OUT = process.env.OUT ?? `${os.tmpdir()}/fpna-live/accept-f17-results.json`

const fixtureFile = process.env.F17_FIXTURE ?? path.join(REFS, 'f17-synthetic.json')
const fixture = fs.existsSync(fixtureFile) ? JSON.parse(fs.readFileSync(fixtureFile, 'utf8')) : null
const PROJECT = fixture?.project_id ?? process.env.F17_PROJECT
const MODE = fixture ? 'acceptance' : 'survey'
if (!PROJECT) {
  console.log(
    `BLOCKED no F17 fixture at ${fixtureFile} and no F17_PROJECT given: the backend has not published the F17 project`,
  )
  process.exit(2)
}
const F = `/projects/${PROJECT}/fpna`

const RULES = [
  {
    n: 1,
    title: 'Budget underspending',
    insight: 'underspend',
    auto: ['unused_budget'],
    rec: ['unused_budget'],
    metrics: ['transferable', 'revised'],
  },
  {
    n: 2,
    title: 'Projected budget overrun',
    insight: 'overrun',
    auto: ['projected_overrun', 'overspend'],
    rec: ['projected_overrun', 'overspend'],
    metrics: [],
  },
  {
    n: 3,
    title: 'Delayed collection',
    insight: 'collection_risk',
    auto: ['delayed_collection'],
    rec: [],
    metrics: ['overdue', 'owed'],
  },
  {
    n: 4,
    title: 'Minimum reserve breach',
    insight: 'shortage',
    auto: ['cash_shortage'],
    rec: [],
    metrics: ['first_breach', 'peak_gap'],
  },
  {
    n: 5,
    title: 'Marketing channel inefficiency',
    insight: 'channel_cost',
    auto: ['channel_efficiency'],
    rec: [],
    metrics: [],
  },
  {
    n: 6,
    title: 'Borrowing dependency',
    insight: 'debt_dependency',
    auto: ['borrowing_dependency'],
    rec: [],
    metrics: [],
  },
]

const results = []
const rec = (name, result, note = '') => {
  results.push({ name, result, note })
  console.log(result, name, note)
}
const check = (name, ok, note = '') =>
  rec(name, ok ? 'PASS' : MODE === 'survey' ? 'MISSING' : 'FAIL', note)
const info = (name, note) => rec(name, 'INFO', note)

async function all(p, role = ROLE) {
  const out = []
  let cursor = null
  for (let i = 0; i < 50; i += 1) {
    const sep = p.includes('?') ? '&' : '?'
    const r = await api(role, 'GET', `${p}${sep}limit=100${cursor ? `&cursor=${cursor}` : ''}`)
    if (r.status !== 200) return { status: r.status, items: out }
    out.push(...r.body.items)
    cursor = r.body.next_cursor
    if (!cursor) break
  }
  return { status: 200, items: out }
}

info(
  'mode',
  `${MODE} on project ${PROJECT}${fixture ? ` (fixture ${fixtureFile})` : ''}, as ${ROLE}`,
)

// ---------------- API: what the server holds (GET only)
const insights = await all(`${F}/insights`)
const runs = await all(`${F}/automation/runs`)
const recs = []
for (const s of ['open', 'converted', 'dismissed', 'expired'])
  recs.push(...(await all(`${F}/budget-recommendations?status=${s}`)).items)
const exceptions = (await all(`/projects/${PROJECT}/planning-exceptions`)).items.filter((x) =>
  x.issue.code.startsWith('fpna_auto_'),
)
rec(
  'insights can be listed',
  insights.status === 200 ? 'PASS' : 'FAIL',
  `status ${insights.status}, ${insights.items.length} insights`,
)
rec('rule runs can be listed', runs.status === 200 ? 'PASS' : 'FAIL', `${runs.items.length} runs`)
info(
  'budget recommendations',
  `${recs.length} (${[...new Set(recs.map((r) => `${r.kind}/${r.status}`))].join(', ') || 'none'})`,
)
info(
  'action-centre items from rules',
  exceptions.map((x) => `${x.issue.code}:${x.status}`).join(', ') || 'none',
)

const metricsOk = (i) =>
  i.evidence.length > 0 &&
  i.evidence.every(
    (e) => e.metric && e.value && e.unit && e.as_of && e.source?.project_id === PROJECT,
  )
const summary = []
for (const r of RULES) {
  const mine = insights.items.filter((i) => i.kind === r.insight)
  const ran = runs.items.filter((x) => r.auto.includes(x.rule))
  const made = ran.reduce((n, x) => n + x.created, 0)
  const items = exceptions.filter((x) => r.auto.some((a) => x.issue.code === `fpna_auto_${a}`))
  const rs = recs.filter((x) => r.rec.includes(x.kind))
  const found = mine.length > 0 || made > 0 || items.length > 0 || rs.length > 0
  summary.push({
    rule: r.n,
    title: r.title,
    insights: mine.length,
    runs: ran.map((x) => `${x.rule} ${x.period} ${x.status} created ${x.created}`),
    action_items: items.length,
    recommendations: rs.length,
    found,
  })
  check(
    `rule ${r.n} ${r.title}: a finding exists`,
    found,
    `insights ${mine.length} (${r.insight}); runs ${ran.map((x) => `${x.rule}@${x.period}:${x.status}:created ${x.created}`).join(' ') || 'none'}; action items ${items.length}; recommendations ${rs.length}`,
  )
  if (mine.length) {
    check(
      `rule ${r.n}: every insight cites evidence of this project with metric, value, unit and as-of`,
      mine.every(metricsOk),
      mine
        .map((i) => i.evidence.map((e) => `${e.metric}=${e.value} ${e.unit}`).join('; '))
        .join(' | '),
    )
    check(
      `rule ${r.n}: every insight is generated_by rules, with limitations`,
      mine.every((i) => i.generated_by === 'rules' && i.limitations.length > 0),
      [...new Set(mine.map((i) => `${i.generated_by}/${i.model_version}`))].join(', '),
    )
    if (r.metrics.length)
      check(
        `rule ${r.n}: evidence names ${r.metrics.join(' and ')}`,
        mine.every((i) => r.metrics.every((m) => i.evidence.some((e) => e.metric === m))),
        [...new Set(mine.flatMap((i) => i.evidence.map((e) => e.metric)))].join(', '),
      )
  }
  if (rs.length)
    check(
      `rule ${r.n}: recommendations carry evidence with a period`,
      rs.every((x) => x.evidence.length > 0 && x.evidence.every((e) => e.period)),
      rs.map((x) => `${x.kind} ${x.month} ${x.amount}`).join('; '),
    )
}
const failedRuns = runs.items.filter((x) => x.status === 'failed')
info(
  'rule runs that failed',
  failedRuns.map((x) => `${x.rule}@${x.period}: ${x.error}`).join('; ') || 'none',
)

// ---------------- nothing decided or posted by a rule
const converted = insights.items.filter((i) => i.status === 'converted' || i.linked_request_id)
for (const i of converted) {
  const a = await api(ROLE, 'GET', `${F}/adjustments/${i.linked_request_id}`)
  check(
    `a converted ${i.kind} insight points to a request a person made, still awaiting the normal workflow`,
    i.linked_request_id && a.status === 200 && (a.body.status === 'draft' || a.body.approval_id),
    `request ${String(i.linked_request_id).slice(0, 8)} status ${a.body?.status}, approval ${a.body?.approval_id ?? 'none'}`,
  )
}
for (const x of recs.filter((y) => y.status === 'converted'))
  check(
    `converted recommendation ${x.kind} ${x.month} has a linked request`,
    Boolean(x.linked_request_id),
    String(x.linked_request_id),
  )
check(
  'no action-centre item raised by a rule was resolved by the rule itself (all open or assigned)',
  exceptions.every((x) => x.status !== 'resolved'),
  exceptions.map((x) => `${x.issue.code}:${x.status}`).join(', ') || 'no items',
)

// zero bookings: no invented cost per booking
if (fixture?.zero_bookings_project_id) {
  const z = await all(`/projects/${fixture.zero_bookings_project_id}/fpna/insights`)
  check(
    'zero bookings: no channel_cost insight (no invented cost per booking)',
    z.status === 200 && !z.items.some((i) => i.kind === 'channel_cost'),
    `${z.items.length} insights`,
  )
}

// ---------------- browser: the Financial insights screen
// The sign-in page sometimes never reaches network idle while the dev server is busy; that happens before any sign-in, so one
// more attempt costs no login.
async function session(browser, role, opts) {
  try {
    return await openSession(browser, role, opts)
  } catch (e) {
    if (e?.name !== 'TimeoutError') throw e
    console.log('INFO', role, 'the sign-in page timed out once; trying again')
    return openSession(browser, role, opts)
  }
}
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const { page, calls } = await session(browser, ROLE, { app: APP, project: PROJECT })
await page.goto(`${APP}/crm/finance/fpna/insights`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
for (let i = 0; i < 10; i += 1) {
  const more = page.getByRole('button', { name: /^Load more/ })
  if (!(await more.count()) || (await more.first().isDisabled())) break
  await more.first().click() // reading the next page only
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)
}
const cards = await page.evaluate(() =>
  [...document.querySelectorAll('span,div')]
    .filter(
      (e) =>
        e.children.length === 0 &&
        /^(Calculated by rules|Restated by model)/.test(e.textContent.trim()),
    )
    .map((badge) => {
      let c = badge
      while (c && !c.querySelector('h3')) c = c.parentElement
      return {
        badge: badge.textContent.trim(),
        title: c?.querySelector('h3')?.textContent.trim() ?? '',
        text: c?.innerText ?? '',
      }
    }),
)
const rulesCount = insights.items.filter((i) => i.generated_by === 'rules').length
check(
  'Financial insights shows one "Calculated by rules" card per insight',
  cards.filter((c) => c.badge === 'Calculated by rules').length === rulesCount,
  `${cards.length} cards on screen, ${rulesCount} rules insights from the server`,
)
check('no card says it was restated by a model', !cards.some((c) => c.badge.startsWith('Restated')))
for (const r of RULES) {
  const n = insights.items.filter((i) => i.kind === r.insight).length
  if (!n) continue
  const shown = cards.filter((c) =>
    c.text.toLowerCase().includes(r.insight.replaceAll('_', ' ')),
  ).length
  check(
    `rule ${r.n} ${r.title}: shown with its evidence table`,
    shown === n && cards.every((c) => /Evidence/.test(c.text)),
    `${shown} of ${n} cards`,
  )
}
const body = await page.locator('main').innerText()
check(
  'the Budget recommendations panel says it is calculated by rules',
  /Calculated by rules\. A recommendation never moves money/.test(body),
)
check('the Insight rule runs panel is shown', /Insight rule runs/.test(body))
check(
  'reading the screen sent no change to the server (GET only)',
  calls.every((c) => c.startsWith('GET ')),
  calls.filter((c) => !c.startsWith('GET ')).join(', ') || `${calls.length} GETs`,
)
await page.screenshot({ path: `${os.tmpdir()}/fpna-live/accept-f17-insights.png`, fullPage: true })
await saveSessions()
await browser.close()

const found = summary.filter((s) => s.found).length
info(
  'rules with a finding',
  `${found} of 6: ${
    summary
      .filter((s) => s.found)
      .map((s) => s.title)
      .join(', ') || 'none'
  }`,
)
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(
  OUT,
  JSON.stringify(
    { mode: MODE, project: PROJECT, at: new Date().toISOString(), summary, results },
    null,
    1,
  ),
)
console.log(`results: ${OUT}`)
process.exit(results.some((r) => r.result === 'FAIL') ? 1 : 0)
