// Shared helper for the live scripts: cached login tokens (logins are throttled), a JSON API caller. Credentials come from the
// local credentials file named by LIVE_CREDENTIALS_FILE; nothing is printed or stored in the repository.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
export const API =
  (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
const CACHE = process.env.TOKEN_CACHE ?? `${os.tmpdir()}/fpna-live/tokens.json`
export const creds = () => JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const readCache = () => {
  try {
    return JSON.parse(fs.readFileSync(CACHE, 'utf8'))
  } catch {
    return {}
  }
}
export async function token(role) {
  const cache = readCache()
  const hit = cache[role]
  if (hit && Date.now() - hit.at < 12 * 60 * 1000) return hit.token
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(creds()[role]),
  })
  const j = await r.json()
  if (!j.access_token) throw new Error(`login ${role}: ${r.status}`)
  cache[role] = { token: j.access_token, at: Date.now() }
  fs.mkdirSync(path.dirname(CACHE), { recursive: true })
  fs.writeFileSync(CACHE, JSON.stringify(cache), { mode: 0o600 })
  return j.access_token
}
export async function api(role, method, path, body, raw = false) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${await token(role)}`,
      'Content-Type': 'application/json',
      ...(method !== 'GET' ? { 'Idempotency-Key': crypto.randomUUID() } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await r.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    /* not json */
  }
  return { status: r.status, body: json, text: raw ? text : undefined, headers: r.headers }
}

// Browser sessions without a new sign-in each run: the refresh cookie of an earlier sign-in is kept in the scratchpad (never in
// the repository) and tried first. A person is signed in only when it is missing or rejected.
const STATE_DIR = process.env.STATE_DIR ?? `${os.tmpdir()}/fpna-live/browser-state`
const opened = []
export async function openSession(
  browser,
  role,
  { app = 'http://127.0.0.1:5173', project, width = 1440, height = 1500 } = {},
) {
  fs.mkdirSync(STATE_DIR, { recursive: true })
  const file = `${STATE_DIR}/${role}.json`
  // cookies only: the browser's remembered project and other page storage from an earlier run must not come back
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
  const ctx = await browser.newContext({
    viewport: { width, height },
    ...(saved ? { storageState: { cookies: saved.cookies, origins: [] } } : {}),
  })
  if (project)
    await ctx.addInitScript((x) => {
      localStorage.setItem('project:selected', x)
      localStorage.removeItem('project:last')
    }, project)
  const page = await ctx.newPage()
  const calls = []
  page.on('request', (r) => {
    if (r.url().includes('/api/v1/') && r.url().includes('/fpna/'))
      calls.push(`${r.method()} ${new URL(r.url()).pathname.split('/fpna/')[1]}`)
  })
  // The sign-in page first, as a person would: a saved session takes them straight on, otherwise they sign in.
  await page.goto(`${app}/sign-in`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  if (page.url().includes('sign-in')) {
    await page.locator('input[name=email]').fill(creds()[role].email)
    await page.locator('input[name=password]').fill(creds()[role].password)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await page.waitForURL((u) => !u.pathname.includes('sign-in'))
  }
  opened.push({ ctx, file })
  return { page, ctx, calls }
}
export async function saveSessions() {
  for (const { ctx, file } of opened) {
    if (ctx.noSave) continue
    try {
      await ctx.storageState({ path: file })
      fs.chmodSync(file, 0o600)
    } catch {
      /* context already closed */
    }
  }
}
