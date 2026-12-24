// F18 acceptance journey: the model boundary, with the real API only. No model provider is configured, so every insight must
// say generated_by "rules"; a provider timeout or failure cannot be produced live (the backend proves it with controlled doubles
// in test_fpna_acceptance_fixtures.py::test_f18_*), so the live check is that the rules path stands alone and says so.
// Checked: rules-only insights with limitations; hostile text shown as plain text, never as markup; expired recommendations and
// insights cannot be acted on; a converted recommendation or insight cannot be converted again; a person without the planning
// grants is refused (403) on listing.
//
// READ-ONLY by default: every request is a GET. The write steps (convert an open recommendation once, then try a second
// conversion, a stale conversion and a dismissal after conversion; try to convert an expired recommendation) run ONLY when
// F18_ALLOW_WRITES=1 AND a fixture file is used; the lead runs them on a disposable fixture, never on shared demo data.
//
// Project: never guessed. In order:
//   F18_FIXTURE=<fixture json> (default: ../Implementation_References/RC4_runtime/f18-synthetic.json when it exists). Fields read:
//     project_id (required); open_recommendation_id, expired_recommendation_id (optional, for the write steps); hostile_text
//     (optional: the exact hostile string the fixture planted in a source the rules cite, e.g. a reference or description).
//   F18_PROJECT=<project id> runs the read-only checks only (survey).
// Settings: F18_ROLE (reader, default pm), F18_ACTOR (writer for the fixture steps, default pm), F18_REFUSED (a person without the
// planning grants, default sales; set F18_REFUSED= to skip that sign-in), APP_URL, OUT (results json, default the OS temp dir).
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> F18_PROJECT=<id> node e2e/accept-f18.mjs
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { api, openSession, saveSessions } from './lib-live.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REFS = path.resolve(HERE, '../../Implementation_References/RC4_runtime')
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const ROLE = process.env.F18_ROLE ?? 'pm'
const ACTOR = process.env.F18_ACTOR ?? 'pm'
const REFUSED = process.env.F18_REFUSED ?? 'sales'
const OUT = process.env.OUT ?? `${os.tmpdir()}/fpna-live/accept-f18-results.json`

const fixtureFile = process.env.F18_FIXTURE ?? path.join(REFS, 'f18-synthetic.json')
const fixture = fs.existsSync(fixtureFile) ? JSON.parse(fs.readFileSync(fixtureFile, 'utf8')) : null
const PROJECT = fixture?.project_id ?? process.env.F18_PROJECT
const WRITES = Boolean(fixture) && process.env.F18_ALLOW_WRITES === '1'
if (!PROJECT) {
  console.log(`BLOCKED no F18 fixture at ${fixtureFile} and no F18_PROJECT given`)
  process.exit(2)
}
const F = `/projects/${PROJECT}/fpna`
const now = Date.now()

const results = []
const rec = (name, result, note = '') => {
  results.push({ name, result, note })
  console.log(result, name, note)
}
const check = (name, ok, note = '') => rec(name, ok ? 'PASS' : 'FAIL', note)
// a check over an empty set proves nothing: say so instead of passing
const checkSome = (name, n, ok, note) =>
  n ? check(name, ok, note) : rec(name, 'NOT EXERCISED', note)
const info = (name, note) => rec(name, 'INFO', note)
const notRun = (name, why) => rec(name, 'NOT RUN', why)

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
const recommendations = async (role = ROLE) => {
  const out = []
  for (const s of ['open', 'converted', 'dismissed', 'expired'])
    out.push(...(await all(`${F}/budget-recommendations?status=${s}`, role)).items)
  return out
}

info(
  'mode',
  `${fixture ? `fixture ${fixtureFile}` : 'survey'} on ${PROJECT}; writes ${WRITES ? 'ON' : 'off'}`,
)

// ---------------- 1. no provider: the rules stand alone and say so
const ins = (await all(`${F}/insights`)).items
const recs = await recommendations()
info('insights and recommendations', `${ins.length} insights, ${recs.length} recommendations`)
check(
  'every insight is generated_by "rules" (no provider is configured)',
  ins.every((i) => i.generated_by === 'rules'),
  [...new Set(ins.map((i) => `${i.generated_by}/${i.model_version}`))].join(', ') || 'no insights',
)
check(
  'every insight states its limitations (the fallback says what it is)',
  ins.every((i) => i.limitations.length > 0),
  [...new Set(ins.flatMap((i) => i.limitations))].slice(0, 4).join(' | '),
)
notRun(
  'provider timeout and provider failure fall back to the rules',
  'cannot be produced live: no provider exists; backend covers it with controlled doubles (test_f18_*: _Slow, _Broken). Live, the rules path is the only path (checked above).',
)

// ---------------- 2. untrusted text is stored and shown as plain text
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const texts = [
  ...ins.flatMap((i) => [
    i.title,
    i.rationale,
    ...i.limitations,
    ...i.evidence.map((e) => e.source.reference),
  ]),
  ...recs.flatMap((r) => [r.explanation]),
].filter(Boolean)
check(
  'no stored insight or recommendation text holds control characters',
  !texts.some((t) => CONTROL.test(t)),
  `${texts.length} texts`,
)
const markupLike = texts.filter((t) => /[<>]|^[=+\-@]/.test(t))
if (fixture?.hostile_text) markupLike.push(fixture.hostile_text)
info(
  'texts that look like markup or a formula',
  markupLike.length ? markupLike.slice(0, 5).join(' | ') : 'none in this data',
)

// ---------------- 3. expiry: an expired recommendation or insight cannot be acted on
const expiredRecs = recs.filter(
  (r) => r.status === 'expired' || new Date(r.expires_at).getTime() < now,
)
checkSome(
  'an expired recommendation offers no action (no convert, no dismiss)',
  expiredRecs.length,
  expiredRecs.every((r) => r.actions.length === 0),
  expiredRecs.length
    ? expiredRecs.map((r) => `${r.kind} ${r.month} ${r.status} actions [${r.actions}]`).join('; ')
    : 'no expired recommendation in this data',
)
const expiredIns = ins.filter((i) => new Date(i.expires_at).getTime() < now)
info(
  'expired insights',
  expiredIns.length
    ? `${expiredIns.length}`
    : `none (earliest expiry ${ins.map((i) => i.expires_at).sort()[0] ?? 'n/a'})`,
)

// ---------------- 4. duplicates: a converted one is never offered again
const convertedRecs = recs.filter((r) => r.status === 'converted')
checkSome(
  'a converted recommendation has its request and offers no second conversion',
  convertedRecs.length,
  convertedRecs.every((r) => r.linked_request_id && !r.actions.includes('convert')),
  convertedRecs.length
    ? `${convertedRecs.length} converted`
    : 'no converted recommendation in this data',
)
const linkedIns = ins.filter((i) => i.linked_request_id)
info('insights already turned into a request', `${linkedIns.length}`)

// ---------------- 5. refused without the planning grants (GET only)
if (REFUSED) {
  const a = await api(REFUSED, 'GET', `${F}/budget-recommendations?limit=1`)
  const b = await api(REFUSED, 'GET', `${F}/insights?limit=1`)
  check(
    `${REFUSED} (no planning grants) is refused recommendations and insights`,
    a.status === 403 && b.status === 403,
    `recommendations ${a.status}, insights ${b.status}`,
  )
}

// ---------------- 6. the browser: plain text, expiry and duplicate states as the server says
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
const { page, ctx, calls } = await session(browser, ROLE, { app: APP, project: PROJECT })
await ctx.addInitScript(() => {
  window.__hostile = 0 // a hostile payload such as <img src=x onerror="window.__hostile=1"> would set this
})
await page.goto(`${APP}/crm/finance/fpna/insights`, { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
for (let i = 0; i < 10; i += 1) {
  const more = page.getByRole('button', { name: /^Load more/ })
  if (!(await more.count()) || (await more.first().isDisabled())) break
  await more.first().click()
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(800)
}
const dom = await page.evaluate(() => {
  const main = document.querySelector('main')
  const cards = [...main.querySelectorAll('span,div')]
    .filter(
      (e) =>
        e.children.length === 0 &&
        /^(Calculated by rules|Restated by model)/.test(e.textContent.trim()),
    )
    .map((badge) => {
      let c = badge
      while (c && !c.querySelector('h3')) c = c.parentElement
      const buttons = [...(c?.querySelectorAll('button') ?? [])].map((b) => ({
        text: b.textContent.trim(),
        disabled: b.disabled,
      }))
      return {
        text: c?.innerText ?? '',
        buttons,
        expired: /\bExpired\b/.test(c?.innerText ?? ''),
        draftLink: /A draft already exists/.test(c?.innerText ?? ''),
      }
    })
  return {
    hostile: window.__hostile,
    scripts: main.querySelectorAll('script, iframe, object, embed').length,
    handlers: [...main.querySelectorAll('*')].filter((e) =>
      [...e.attributes].some((a) => a.name.startsWith('on')),
    ).length,
    text: main.innerText,
    cards,
  }
})
check(
  'no hostile handler ran and no script, frame or inline handler is in the page',
  dom.hostile === 0 && dom.scripts === 0 && dom.handlers === 0,
  `flag ${dom.hostile}, script-like ${dom.scripts}, on* attributes ${dom.handlers}`,
)
for (const t of markupLike.slice(0, 10))
  check(
    `markup-like text is shown literally: ${t.slice(0, 40)}`,
    dom.text.includes(t.trim()),
    dom.text.includes(t.trim()) ? 'found as text' : 'not on this screen',
  )
check(
  'every insight card says "Calculated by rules"',
  dom.cards.length === ins.length && dom.cards.every((c) => /Calculated by rules/.test(c.text)),
  `${dom.cards.length} cards, ${ins.length} insights`,
)
dom.cards.forEach((c, k) => {
  const i = ins[k] // the screen lists in the server's order
  if (!i) return
  const live = c.buttons.filter(
    (b) => /Mark reviewed|Dismiss|Create a budget proposal/.test(b.text) && !b.disabled,
  )
  if (new Date(i.expires_at).getTime() < now)
    check(
      `expired ${i.kind} insight: shown as Expired with every action disabled`,
      c.expired && live.length === 0,
      JSON.stringify(c.buttons),
    )
  if (i.linked_request_id)
    check(
      `converted ${i.kind} insight: "A draft already exists", no second "Create a budget proposal"`,
      c.draftLink && !c.buttons.some((b) => b.text === 'Create a budget proposal'),
      JSON.stringify(c.buttons),
    )
})
info(
  'recommendations panel (open filter)',
  /No recommendation/.test(dom.text) ? 'empty' : 'has rows',
)
check(
  'reading sent no change to the server (GET only)',
  calls.every((c) => c.startsWith('GET ')),
  calls.filter((c) => !c.startsWith('GET ')).join(', ') || `${calls.length} GETs`,
)
await page.screenshot({ path: `${os.tmpdir()}/fpna-live/accept-f18-insights.png`, fullPage: true })
await saveSessions()
await browser.close()

// ---------------- 7. fixture-only writes (the lead's run): duplicate conversion and expiry through the real actions
const act = (id, body) => api(ACTOR, 'POST', `${F}/budget-recommendations/${id}/actions`, body)
const one = async (id) => (await recommendations(ACTOR)).find((r) => r.id === id)
if (!WRITES) {
  notRun(
    'convert once, then a second conversion is refused (409)',
    'writes are off (needs a fixture and F18_ALLOW_WRITES=1)',
  )
  notRun(
    'an expired recommendation cannot be converted (409)',
    'writes are off (needs a fixture and F18_ALLOW_WRITES=1)',
  )
} else {
  if (fixture.open_recommendation_id) {
    const r0 = await one(fixture.open_recommendation_id)
    const target = ['carry_forward', 'retain', 'surrender', 'lapse'].includes(r0?.suggested_action)
      ? r0.suggested_action
      : 'carry_forward'
    const first = await act(r0.id, {
      expected_version: r0.version,
      action: 'convert',
      target_action: target,
      reason: 'F18 fixture: convert once',
    })
    check(
      'the first conversion prepares one request',
      first.status === 200 &&
        first.body?.status === 'converted' &&
        Boolean(first.body?.linked_request_id),
      `status ${first.status} ${first.body?.status}`,
    )
    const again = await act(r0.id, {
      expected_version: first.body?.version ?? r0.version,
      action: 'convert',
      target_action: target,
      reason: 'F18 fixture: second conversion',
    })
    check('a second conversion is refused (409)', again.status === 409, `status ${again.status}`)
    const stale = await act(r0.id, {
      expected_version: r0.version,
      action: 'convert',
      target_action: target,
      reason: 'F18 fixture: stale conversion',
    })
    check(
      'a conversion on the old version is refused (409)',
      stale.status === 409,
      `status ${stale.status}`,
    )
    const dismiss = await act(r0.id, {
      expected_version: first.body?.version ?? r0.version,
      action: 'dismiss',
      target_action: 'none',
      reason: 'F18 fixture: dismiss after conversion',
    })
    check(
      'a dismissal after conversion is refused',
      dismiss.status >= 400 && dismiss.status < 500,
      `status ${dismiss.status}`,
    )
    const after = await one(r0.id)
    check(
      'still one request, unchanged',
      after?.status === 'converted' && after?.linked_request_id === first.body?.linked_request_id,
      `${after?.status} ${after?.linked_request_id}`,
    )
    const req = await api(ACTOR, 'GET', `${F}/adjustments/${first.body?.linked_request_id}`)
    info(
      'the prepared request (needs a person to approve it)',
      `status ${req.status} ${req.body?.status ?? ''}`,
    )
  } else
    notRun(
      'convert once, then a second conversion is refused (409)',
      'the fixture has no open_recommendation_id',
    )
  if (fixture.expired_recommendation_id) {
    const r0 = await one(fixture.expired_recommendation_id)
    const t = await act(r0.id, {
      expected_version: r0.version,
      action: 'convert',
      target_action: 'carry_forward',
      reason: 'F18 fixture: expired',
    })
    check(
      'an expired recommendation cannot be converted (409)',
      t.status === 409,
      `status ${t.status}`,
    )
    const d = await act(r0.id, {
      expected_version: r0.version,
      action: 'dismiss',
      target_action: 'none',
      reason: 'F18 fixture: expired',
    })
    check(
      'an expired recommendation cannot be dismissed',
      d.status >= 400 && d.status < 500,
      `status ${d.status}`,
    )
    const after = await one(r0.id)
    check(
      'the expired recommendation is unchanged',
      after?.version === r0.version && !after?.linked_request_id,
      `v${after?.version} ${after?.status}`,
    )
  } else
    notRun(
      'an expired recommendation cannot be converted (409)',
      'the fixture has no expired_recommendation_id',
    )
}

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(
  OUT,
  JSON.stringify(
    { project: PROJECT, writes: WRITES, at: new Date().toISOString(), results },
    null,
    1,
  ),
)
console.log(`results: ${OUT}`)
process.exit(results.some((r) => r.result === 'FAIL') ? 1 : 0)
