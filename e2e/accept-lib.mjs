// Shared helpers for the RC4 acceptance journeys (accept-f03/f11/f14/f22/f24). Credentials and sign-in come only from
// lib-live.mjs (LIVE_CREDENTIALS_FILE); nothing here prints or stores them. Every check is recorded with what the server said and
// what the screen showed; a check is never passed by assumption. A journey whose starting state does not match its documented
// starting figures stops with BLOCKED (exit code 2) before it changes anything.
//
// Exit codes: 0 every check passed, 1 at least one check failed, 2 BLOCKED (nothing was changed after the block was found).
// Mutating steps run only when the script is started with --execute; without it a journey runs its read-only part (preflight
// and screen reads) and stops before the first record is created.
import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

export const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
export const CHROME =
  process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export const EXECUTE = process.argv.includes('--execute')
export const RUNTIME = process.env.RC4_RUNTIME ?? '../Implementation_References/RC4_runtime'
export const SHOTS = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/acceptance'

/** Read a fixture file at run time (never cached), so a reseed by the backend is picked up. */
export const fixture = (file) => JSON.parse(fs.readFileSync(path.join(RUNTIME, file), 'utf8'))

// ---- money: integer paise, no floating point
export const paise = (s) => {
  if (s === null || s === undefined) return null
  const t = String(s)
    .replace(/[₹,\s]/g, '')
    .replace(/^[−–]/, '-')
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null
  const neg = t.startsWith('-')
  const [w, f = ''] = t.replace('-', '').split('.')
  const v = BigInt(w) * 100n + BigInt((f + '00').slice(0, 2))
  return neg ? -v : v
}
export const rupees = (p) => {
  if (p === null || p === undefined) return 'null'
  const n = p < 0n ? -p : p
  return `${p < 0n ? '-' : ''}${n / 100n}.${String(n % 100n).padStart(2, '0')}`
}
/** Indian grouping, as the screens show it (₹7,00,000). */
export const inr = (p) => {
  if (p === null || p === undefined) return 'null'
  const n = p < 0n ? -p : p
  const w = new Intl.NumberFormat('en-IN').format(n / 100n)
  const f = n % 100n
  return `${p < 0n ? '−' : ''}₹${w}${f === 0n ? '' : `.${String(f).padStart(2, '0')}`}`
}
export const eq = (a, b) => paise(a) !== null && paise(a) === paise(b)

// ---- the journey record
export function journey(id, title, { readOnly = false } = {}) {
  const results = []
  const evidence = {}
  const started = new Date().toISOString()
  const out = `e2e/accept-${id}-results.json`
  const write = (status) =>
    fs.writeFileSync(
      out,
      JSON.stringify(
        {
          journey: id,
          title,
          started,
          finished: new Date().toISOString(),
          mode: readOnly ? 'read-only journey' : EXECUTE ? 'execute' : 'read-only part',
          status,
          evidence,
          results,
        },
        null,
        1,
      ),
    )
  console.log(
    `== ${id.toUpperCase()} ${title} (${readOnly ? 'read-only journey' : EXECUTE ? 'execute' : 'read-only part'})`,
  )
  return {
    results,
    evidence,
    /** Record one check. `server` and `screen` are what was read; `note` explains a failure. */
    check(name, ok, detail = {}) {
      const r = { name, result: ok ? 'PASS' : 'FAIL', ...detail }
      results.push(r)
      const d = Object.entries(detail)
        .map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`)
        .join(' ')
      console.log(ok ? 'PASS' : 'FAIL', name, d)
      return ok
    },
    /** Stop before anything is changed: the starting state is not the documented one, or a dependency is missing. */
    blocked(reason, on, detail = {}) {
      results.push({ name: 'BLOCKED', result: 'BLOCKED', reason, on, ...detail })
      console.log('BLOCKED', reason, `(on ${on})`, JSON.stringify(detail))
      write('BLOCKED')
      process.exit(2)
    },
    /** End the run: writes the JSON and exits 0 or 1. */
    finish(extra = '') {
      const fail = results.filter((r) => r.result === 'FAIL').length
      const status = fail ? 'FAIL' : EXECUTE || readOnly ? 'PASS' : 'READ-ONLY PART PASS'
      write(status)
      console.log(
        `\n${results.length - fail} passed, ${fail} failed -> ${status}${extra ? ` (${extra})` : ''}; ${out}`,
      )
      process.exit(fail ? 1 : 0)
    },
  }
}

// ---- the browser
export async function launch() {
  fs.mkdirSync(SHOTS, { recursive: true })
  return chromium.launch({ executablePath: CHROME })
}
export async function shot(page, name) {
  const file = `${SHOTS}/${name}.png`
  await page.screenshot({ path: file, fullPage: true })
  return file
}
/** Switch the signed-in browser to a project the way the project picker does (local storage), then open a route. */
export async function gotoProject(page, projectId, route) {
  await page.evaluate((id) => {
    localStorage.setItem('project:selected', id)
    localStorage.removeItem('project:last')
  }, projectId)
  await page.goto(`${APP}${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)
}
/** Press "Load more" until every row is on screen (the totals line only covers loaded rows). */
export async function loadAll(page, max = 30) {
  for (let i = 0; i < max; i += 1) {
    const more = page.getByRole('button', { name: /^Load more/ })
    if ((await more.count()) === 0) return
    await more.first().click()
    await page.waitForTimeout(1200)
  }
}
/**
 * Every table under `root` whose header row contains `header`, as rows of {header text: cell text}. Row header cells (th in
 * tbody) are included, so the first column of the forecast table is its period.
 */
export async function tables(page, header, root = 'main') {
  const at = typeof root === 'string' ? page.locator(root) : root
  return at.evaluate((el, h) => {
    const out = []
    for (const t of el.querySelectorAll('table')) {
      const heads = [...t.querySelectorAll('thead th')].map((x) => x.innerText.trim())
      if (!heads.includes(h)) continue
      out.push(
        [...t.querySelectorAll('tbody tr')].map((tr) => {
          const cells = [...tr.querySelectorAll('th, td')].map((x) => x.innerText.trim())
          return Object.fromEntries(heads.map((k, i) => [k, cells[i] ?? '']))
        }),
      )
    }
    return out
  }, header)
}
/** The card under a heading (h2 or h3) whose text matches, for reading the table that belongs to it. */
export const cardOf = (page, heading) =>
  page.locator('h2, h3').filter({ hasText: heading }).first().locator('xpath=..')
export const mainText = async (page) =>
  (await page.locator('main').innerText()).replace(/\s+/g, ' ')

// ---- server reads
/** Every page of a cursor-paged list (items/next_cursor). */
export async function allPages(api, role, url, max = 40) {
  let items = []
  let cursor = ''
  for (let i = 0; i < max; i += 1) {
    const r = await api(
      role,
      'GET',
      `${url}${url.includes('?') ? '&' : '?'}limit=100${cursor ? `&cursor=${cursor}` : ''}`,
    )
    if (r.status !== 200) return { status: r.status, items, error: r.body }
    items = items.concat(r.body.items ?? [])
    cursor = r.body.next_cursor
    if (!cursor) break
  }
  return { status: 200, items }
}
export const sumOf = (items, k = 'amount') => items.reduce((a, c) => a + (paise(c[k]) ?? 0n), 0n)
