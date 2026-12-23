// Milestone template application through the browser: refused on a tower that already has stages, safe to repeat with
// "add missing stages", and a fresh tower gets the whole schedule. Uses the dedicated UI project's template and towers.
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const S = JSON.parse(fs.readFileSync('e2e/fpna-workbook-ui-setup-ids.json', 'utf8'))
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1400 } })
await ctx.addInitScript((x) => {
  localStorage.setItem('project:selected', x)
  localStorage.removeItem('project:last')
}, S.project_id)
const p = await ctx.newPage()
const posts = []
p.on('response', async (r) => {
  if (
    r.request().method() === 'POST' &&
    /milestone-templates\/.*\/(apply|add-missing)$/.test(r.url())
  )
    posts.push({
      status: r.status(),
      body: r.request().postData(),
      reply: (await r.text()).slice(0, 240),
    })
})
await p.goto(`${APP}/sign-in`)
await p.locator('input[name=email]').fill(creds.admin.email)
await p.locator('input[name=password]').fill(creds.admin.password)
await p.getByRole('button', { name: 'Sign in' }).click()
await p.waitForURL((u) => !u.pathname.includes('sign-in'))
// A tower of its own for each run, with two flats, so "a fresh tower" is always true.
const token = (
  await (
    await fetch(`${APP.replace('5173', '8099')}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(creds.admin),
    })
  ).json()
).access_token
const api = (path, body) =>
  fetch(`${APP.replace('5173', '8099')}/api/v1/projects/${S.project_id}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).then((r) => r.json())
const stamp = String(Date.now()).slice(-5)
const TOWER = `T${stamp}`
const tw = await api('/towers', { name: TOWER, floors: 12 })
const unitType = (await api('/units?limit=1')).items[0].unit_type_id
for (const i of [1, 2])
  await api('/units', {
    tower_id: tw.id,
    unit_type_id: unitType,
    number: `${TOWER}-0${i}`,
    floor: i,
    position: 60 + i,
    facing: 'East',
    carpet_area: '1900',
    saleable_area: '2000',
    base_rate: '6000',
    floor_rise_amount: '0.00',
    view_charge_amount: '0.00',
  })
const results = []
const rec = (name, ok, note = '') => {
  results.push({ name, result: ok ? 'PASS' : 'FAIL', note })
  console.log(ok ? 'PASS' : 'FAIL', name, note)
}
async function apply(tower, mode) {
  await p.goto(`${APP}/crm/milestones?tab=templates`, { waitUntil: 'networkidle' })
  await p.waitForTimeout(1200)
  await p.getByRole('button', { name: 'Apply to tower' }).first().click()
  const d = p.getByRole('dialog')
  await d.locator('select').first().selectOption({ label: tower })
  await d.getByText('If the tower already has stages').waitFor()
  await d.locator('select').nth(1).selectOption({ label: mode })
  const before = posts.length
  await d.getByRole('button', { name: 'Apply schedule' }).click()
  for (let i = 0; i < 30 && posts.length === before; i += 1) await p.waitForTimeout(500)
  await p.waitForTimeout(800)
  return posts.at(-1)
}
const first = 'Refuse: apply only to a tower with no stages'
const add = 'Add only the missing stages (safe to repeat)'
const refused = await apply('A', first)
rec(
  'an existing tower is refused, not a server error',
  refused?.status === 409,
  `${refused?.status} ${refused?.reply}`,
)
const again = await apply('A', add)
rec(
  'adding only the missing stages is safe on a tower that has them all',
  again?.status === 200 || again?.status === 201,
  `${again?.status} ${again?.reply}`,
)
const twice = await apply('A', add)
rec('and safe to repeat', twice?.status === 200 || twice?.status === 201, `${twice?.status}`)
const fresh = await apply(TOWER, first)
rec(
  'a fresh tower gets the whole schedule',
  fresh?.status === 200 || fresh?.status === 201,
  `${fresh?.status} ${fresh?.reply}`,
)
const fresh2 = await apply(TOWER, first)
rec(
  'applying again to that tower is refused with a clear message',
  fresh2?.status === 409,
  `${fresh2?.status} ${fresh2?.reply}`,
)
fs.writeFileSync(
  'e2e/fpna-template-apply-results.json',
  JSON.stringify({ at: new Date().toISOString(), posts, results }, null, 1),
)
await browser.close()
