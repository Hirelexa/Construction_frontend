// Marketing Head access with a populated departmental budget, compared with the Project Manager (all departments). READ-ONLY:
// GET requests and screen reads only.
//   Cases (ids given by the lead): Cedar FY2027 (the ₹1.2 crore "Marketing FY2027" budget), the F03 project FY2026, and Cedar
//   FY2026 (one budget across Marketing, Sales and Construction: the case where other departments' rows must stay hidden).
//   For each case and each person: GET department-scopes/me, the budget list, utilisation and the overview; then the Annual planner,
//   Budget utilisation and CFO overview screens. Checked:
//     - the Marketing Head sees only rows of the departments in their scope (unless the scope says all departments);
//     - the Marketing rows are the same for both people (same lines, months and figures);
//     - each screen shows what the server returned (rows and totals), and the browser's request equals a direct API read.
// One browser session per person; the project is switched inside the session. Credentials: LIVE_CREDENTIALS_FILE via lib-live.mjs.
// Settings: MH_CASES='[{"name":..,"project":..,"fy":2027}]' to override the cases, APP_URL, OUT (results json, default OS temp dir).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/accept-marketing-head.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { api, openSession, saveSessions } from './lib-live.mjs'

const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.OUT ?? `${os.tmpdir()}/fpna-live/accept-marketing-head-results.json`
const CASES = process.env.MH_CASES
  ? JSON.parse(process.env.MH_CASES)
  : [
      { name: 'Cedar FY2027', project: 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86', fy: 2027 },
      { name: 'F03 FY2026', project: 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0', fy: 2026 },
      // the mixed budget (Marketing, Sales, Construction): the only case where other departments' rows exist to be hidden
      { name: 'Cedar FY2026', project: 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86', fy: 2026 },
    ]
const HEAD = 'marketing_head'
const PM = 'pm'

const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
// a difference that business decision D-09 (mixed-department records for a department-limited person) governs, not a frontend fault
const d09 = (name, note) => {
  results.push({ name, result: 'D-09', note })
  console.log('D-09', name, note)
}
const info = (name, note) => {
  results.push({ name, result: 'INFO', note })
  console.log('INFO', name, note)
}

// ---- money as integer paise, the same display as the screens (₹1,20,00,000 / ₹5,000.50)
const paise = (v) => {
  if (v === null || v === undefined) return null
  const neg = String(v).startsWith('-')
  const [i, f = ''] = String(v).replace('-', '').split('.')
  return (neg ? -1n : 1n) * (BigInt(i) * 100n + BigInt(f.padEnd(2, '0').slice(0, 2)))
}
const shown = (v) => {
  const p = paise(v)
  if (p === null) return '—'
  const a = p < 0n ? -p : p
  const g = new Intl.NumberFormat('en-IN').format(a / 100n)
  return `${p < 0n ? '−' : ''}₹${g}${a % 100n === 0n ? '' : `.${String(a % 100n).padStart(2, '0')}`}`
}
const parseShown = (t) => {
  const m = String(t).match(/(−|-)?₹([\d,]+)(\.(\d{2}))?/)
  if (!m) return null
  const v = BigInt(m[2].replaceAll(',', '')) * 100n + BigInt(m[4] ?? '0')
  return m[1] ? -v : v
}
const sum = (rows, k) => rows.reduce((n, r) => n + (paise(r[k]) ?? 0n), 0n)
const rupees = (p) => shown(`${p / 100n}.${String((p < 0n ? -p : p) % 100n).padStart(2, '0')}`)

async function all(role, p) {
  const out = []
  let cursor = null
  for (let i = 0; i < 50; i += 1) {
    const r = await api(
      role,
      'GET',
      `${p}${p.includes('?') ? '&' : '?'}limit=100${cursor ? `&cursor=${cursor}` : ''}`,
    )
    if (r.status !== 200) return { status: r.status, items: out, detail: r.body?.detail }
    out.push(...r.body.items)
    cursor = r.body.next_cursor
    if (!cursor) break
  }
  return { status: 200, items: out }
}
// coverage as_of is the moment of the read (it changes on every request); everything else must match exactly
const stable = (b) =>
  b && Array.isArray(b.coverage)
    ? { ...b, coverage: b.coverage.map((c) => ({ ...c, as_of: c.as_of ? 'read time' : null })) }
    : b
const range = (fy) => ({ start: `${fy}-04-01`, end: `${fy + 1}-03-31`, fiscal: `${fy}-04-01` })

// ---- API: what each person may see (GET only)
const data = {}
for (const c of CASES) {
  const F = `/projects/${c.project}/fpna`
  const r = range(c.fy)
  data[c.name] = {}
  for (const role of [HEAD, PM]) {
    const scope = (await api(role, 'GET', `${F}/department-scopes/me`)).body
    const budgets = await all(role, `${F}/budgets?fiscal_start=${r.fiscal}`)
    const use = await all(role, `${F}/utilization?start=${r.start}&end=${r.end}&scope=project`)
    data[c.name][role] = { scope, budgets, use }
  }
}

// ---- browser: one session per person, both cases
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
const tables = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('main table')].map((t) => ({
      headers: [...t.querySelectorAll('thead th')].map((h) => h.innerText.trim()),
      rows: [...t.querySelectorAll('tbody tr')].map((tr) =>
        [...tr.querySelectorAll('td')].map((td) => td.innerText.trim()),
      ),
    })),
  )
const column = (t, name) => {
  const k = t.headers.indexOf(name)
  return k < 0 ? [] : t.rows.map((r) => r[k])
}
for (const role of [HEAD, PM]) {
  const { page, ctx, calls } = await session(browser, role, { app: APP, project: CASES[0].project })
  const seen = []
  page.on('response', async (res) => {
    const u = new URL(res.url())
    if (
      res.request().method() !== 'GET' ||
      !/\/fpna\/(budgets|utilization|overview)$/.test(u.pathname)
    )
      return
    let body = null
    try {
      body = await res.json()
    } catch {
      /* not json */
    }
    seen.push({ path: u.pathname, search: u.search, status: res.status(), body })
  })
  for (const [k, c] of CASES.entries()) {
    if (k > 0)
      await ctx.addInitScript((x) => {
        localStorage.setItem('project:selected', x)
        localStorage.removeItem('project:last')
      }, c.project) // later init scripts run last: this project wins on the next page load
    const D = data[c.name][role]
    const screen = {}
    for (const s of ['overview', 'budgets', 'utilization']) {
      const from = seen.length
      await page.goto(`${APP}/crm/finance/fpna/${s}?fy=${c.fy}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(2200)
      const api_ =
        seen
          .slice(from)
          .filter((x) => x.path.endsWith(`/${s}`))
          .at(-1) ?? null
      screen[s] = {
        response: api_,
        tables: await tables(page),
        text: await page.locator('main').innerText(),
      }
      await page.screenshot({
        path: `${os.tmpdir()}/fpna-live/accept-mh-${role}-${c.name.replace(/\W+/g, '-')}-${s}.png`,
        fullPage: true,
      })
    }
    D.screen = screen
    const tag = `${c.name} ${role}`
    // the browser's own requests, replayed through the API: same answer
    for (const s of ['overview', 'budgets', 'utilization']) {
      const got = screen[s].response
      if (!got) {
        info(
          `${tag} ${s}: the screen made no request`,
          screen[s].text.slice(0, 160).replaceAll('\n', ' '),
        )
        continue
      }
      const direct = await api(role, 'GET', `${got.path.replace('/api/v1', '')}${got.search}`)
      rec(
        `${tag} ${s}: the screen's request equals a direct API read`,
        direct.status === got.status &&
          JSON.stringify(stable(direct.body)) === JSON.stringify(stable(got.body)),
        `status ${got.status}${got.search.length < 140 ? ` ${got.search}` : ''}`,
      )
    }
    // CFO overview: the cards show the server's figures
    const o = screen.overview.response?.body
    if (o && screen.overview.response.status === 200) {
      for (const [lab, key] of [
        ['Approved budget', 'approved'],
        ['Consumed', 'consumed'],
        ['Open commitments', 'committed'],
      ]) {
        const ok = new RegExp(
          `${lab}\\s+${shown(o[key]).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`,
        ).test(screen.overview.text)
        rec(`${tag} CFO overview: "${lab}" shows ${shown(o[key])}`, ok)
      }
      D.overview = o
    }
    // Annual planner: rows and annual totals as the server listed them
    const b = screen.budgets.response?.body
    const bt = screen.budgets.tables.find((t) => t.headers.includes('Annual total'))
    if (b && screen.budgets.response.status === 200) {
      const onScreen = (bt ? column(bt, 'Annual total') : []).map(parseShown)
      const server = b.items.map((x) => paise(x.total))
      rec(
        `${tag} Annual planner: ${b.items.length} budget(s), totals as the server's`,
        onScreen.length === server.length && onScreen.every((v, i) => v === server[i]),
        `screen ${onScreen.map((p) => rupees(p)).join(', ') || 'no rows'}; server ${b.items.map((x) => `${x.data.name} ${shown(x.total)}`).join(', ') || 'none'}`,
      )
    }
    // Budget utilisation: the line table's revised authority adds up to the server's revised
    const u = screen.utilization.response?.body
    if (u && screen.utilization.response.status === 200) {
      const lt = screen.utilization.tables.find((t) => t.headers.includes('Revised authority'))
      const mt = screen.utilization.tables.find((t) => t.headers.includes('Baseline'))
      const revised = (lt ? column(lt, 'Revised authority') : [])
        .map(parseShown)
        .reduce((n, v) => n + (v ?? 0n), 0n)
      rec(
        `${tag} Budget utilisation: revised authority on screen ${rupees(revised)} = server ${rupees(sum(u.items, 'revised'))}`,
        revised === sum(u.items, 'revised'),
        `${u.items.length} month rows on the first page, ${lt?.rows.length ?? 0} lines on screen`,
      )
      rec(
        `${tag} Budget utilisation: one month row per server row`,
        (mt?.rows.length ?? 0) === u.items.length,
        `${mt?.rows.length ?? 0} on screen`,
      )
      D.screenLines = lt ? column(lt, 'Line') : []
    }
  }
  rec(
    `${role}: the walkthrough sent no change to the server (GET only)`,
    calls.every((x) => x.startsWith('GET ')),
    calls.filter((x) => !x.startsWith('GET ')).join(', ') || `${calls.length} GETs`,
  )
}
await saveSessions()
await browser.close()

// ---- the Marketing Head against the Project Manager, Marketing rows only
for (const c of CASES) {
  const H = data[c.name][HEAD]
  const P = data[c.name][PM]
  const mine = new Set((H.scope?.departments ?? []).map((d) => d.id))
  const names = (H.scope?.departments ?? []).map((d) => d.name)
  info(
    `${c.name} scopes`,
    `${HEAD}: ${H.scope?.limited ? `limited to ${names.join(', ')}` : 'all departments'}; ${PM}: ${P.scope?.limited ? 'limited' : 'all departments'}`,
  )
  const inScope = (dims) => !H.scope?.limited || mine.has(dims.department_id)
  // budgets (first: a budget that mixes Marketing with other departments is governed by D-09, not by this comparison)
  const hb = H.budgets.items
  const pb = P.budgets.items
  const allMine = (b) => b.data.lines.every((l) => inScope(l.dimensions))
  rec(
    `${c.name} budgets: every budget the Marketing Head lists holds only their departments`,
    hb.every(allMine),
    hb.map((b) => `${b.data.name} ${shown(b.total)}`).join(', ') || 'none',
  )
  const pureMarketing = pb.filter(allMine)
  const mixed = pb.filter((b) => !allMine(b) && b.data.lines.some((l) => inScope(l.dimensions)))
  const mixedIds = new Set(mixed.map((b) => b.id))
  rec(
    `${c.name} budgets: every Marketing-only budget of the manager is listed for the Marketing Head`,
    pureMarketing.every((b) => hb.some((x) => x.id === b.id)),
    `${pureMarketing.length} Marketing-only, head lists ${hb.length}`,
  )
  // utilisation
  const hu = H.use.items
  const pu = P.use.items
  const pm_all = pu.filter((r) => inScope(r.dimensions))
  const pm_m = pm_all.filter((r) => !mixedIds.has(r.plan_id))
  const pm_mixed = pm_all.filter((r) => mixedIds.has(r.plan_id))
  const hu_m = hu.filter((r) => !mixedIds.has(r.plan_id))
  rec(
    `${c.name} utilisation: every Marketing Head row is in their departments`,
    hu.every((r) => inScope(r.dimensions)),
    `${hu.length} rows; Project Manager ${pu.length} rows, of which ${pm_all.length} Marketing (${pm_mixed.length} in mixed budgets)`,
  )
  const key = (r) => `${r.plan_id}:${r.line_key}:${r.month}`
  const pmBy = new Map(pm_m.map((r) => [key(r), r]))
  const F = [
    'baseline',
    'adjustment',
    'revised',
    'consumed',
    'open_commitments',
    'unpaid_in_consumed',
    'cleared_cash',
    'available',
    'transferable',
  ]
  const same =
    hu_m.length === pm_m.length &&
    hu_m.every((r) => pmBy.has(key(r)) && F.every((f) => pmBy.get(key(r))[f] === r[f]))
  rec(
    `${c.name} utilisation: the Marketing rows of Marketing-only budgets are identical for both people`,
    same,
    `revised ${rupees(sum(hu_m, 'revised'))} (head) vs ${rupees(sum(pm_m, 'revised'))} (manager); consumed ${rupees(sum(hu_m, 'consumed'))} vs ${rupees(sum(pm_m, 'consumed'))}`,
  )
  if (mixed.length)
    d09(
      `${c.name} budgets with Marketing and other departments`,
      `${mixed.map((b) => `${b.data.name} (${b.data.lines.length} lines)`).join(', ')}: listed for the head ${mixed.filter((b) => hb.some((x) => x.id === b.id)).length}; Marketing rows the manager sees ${pm_mixed.length} (revised ${rupees(sum(pm_mixed, 'revised'))}, consumed ${rupees(sum(pm_mixed, 'consumed'))}); the head sees ${hu.filter((r) => mixedIds.has(r.plan_id)).length}`,
    )
  if (P.screenLines && H.screenLines)
    rec(
      `${c.name} Budget utilisation screen: the Marketing Head's lines name only their departments`,
      H.screenLines.every((l) => !H.scope?.limited || names.some((n) => l.startsWith(n))),
      H.screenLines.join(' | ') || 'no lines',
    )
  // overview: the head's figures against the manager's Marketing slice (one request per department, read-only)
  if (H.overview && P.overview) {
    const r = range(c.fy)
    const slice = { approved: 0n, consumed: 0n, committed: 0n }
    for (const d of H.scope?.limited ? [...mine] : []) {
      const o = (
        await api(
          PM,
          'GET',
          `/projects/${c.project}/fpna/overview?start=${r.start}&end=${r.end}&scope=project&as_of=${H.overview.as_of}&department_id=${d}`,
        )
      ).body
      for (const k of Object.keys(slice)) slice[k] += paise(o?.[k]) ?? 0n
    }
    if (H.scope?.limited) {
      const name = `${c.name} overview: the head's approved, consumed and committed equal the manager's Marketing slice`
      const note = `head ${Object.keys(slice)
        .map((k) => `${k} ${shown(H.overview[k])}`)
        .join(', ')}; manager Marketing ${Object.keys(slice)
        .map((k) => `${k} ${rupees(slice[k])}`)
        .join(', ')}; manager all departments approved ${shown(P.overview.approved)}`
      if (mixed.length)
        d09(name, note) // the manager's slice includes Marketing lines of a mixed budget
      else
        rec(
          name,
          Object.keys(slice).every((k) => (paise(H.overview[k]) ?? 0n) === slice[k]),
          note,
        )
    }
  }
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
const slim = Object.fromEntries(
  Object.entries(data).map(([k, v]) => [
    k,
    Object.fromEntries(
      Object.entries(v).map(([r, d]) => [
        r,
        {
          scope: d.scope,
          budgets: d.budgets.items.map((b) => ({ id: b.id, name: b.data.name, total: b.total })),
          utilization_rows: d.use.items.length,
          overview: d.overview,
        },
      ]),
    ),
  ]),
)
fs.writeFileSync(
  OUT,
  JSON.stringify({ at: new Date().toISOString(), cases: CASES, data: slim, results }, null, 1),
)
console.log(`results: ${OUT}`)
process.exit(results.some((r) => r.result === 'FAIL') ? 1 : 0)
