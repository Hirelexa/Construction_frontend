// Role preflight for the business walkthrough: are dedicated Marketing Head and Finance Head accounts available,
// and what may each synthetic account do in FP&A? Prints the grants that matter; changes nothing.
import fs from 'node:fs'
const API = (process.env.VITE_API_URL ?? 'http://127.0.0.1:8099').replace(/\/$/, '') + '/api/v1'
if (!['localhost', '127.0.0.1'].includes(new URL(API).hostname))
  throw new Error('local backends only')
const creds = JSON.parse(fs.readFileSync(process.env.LIVE_CREDENTIALS_FILE, 'utf8'))
const ids = JSON.parse(fs.readFileSync(process.env.SYNTHETIC_IDS, 'utf8'))
console.log('accounts in the credentials file:', Object.keys(creds).join(', '))
for (const want of ['marketing_head', 'finance_head'])
  console.log(
    want.padEnd(15),
    creds[want] ? 'available' : 'NOT AVAILABLE (the walkthrough will not substitute admin)',
  )
const KEYS = [
  'fpna_budget:edit',
  'fpna_budget:act',
  'fpna_transfer:create',
  'fpna_transfer:act',
  'fpna_close:prepare',
  'fpna_close:act',
  'fpna_bank:match',
  'fpna_bank:act',
  'fpna_debt:record',
  'fpna_debt:act',
]
for (const [role, c] of Object.entries(creds)) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(c),
  })
  if (!r.ok) {
    console.log(role.padEnd(17), 'sign-in refused', r.status)
    continue
  }
  const t = (await r.json()).access_token
  const ctx = await fetch(`${API}/projects/${ids.project_id}/fpna/context`, {
    headers: { Authorization: `Bearer ${t}` },
  })
  if (!ctx.ok) {
    console.log(role.padEnd(17), 'no FP&A access', ctx.status)
    continue
  }
  const perms = (await ctx.json()).permissions
  const u = await fetch(
    `${API}/projects/${ids.project_id}/fpna/utilization?start=2026-04-01&end=2027-03-31&scope=project&limit=100`,
    { headers: { Authorization: `Bearer ${t}` } },
  )
  const depts = new Set((await u.json()).items?.map((x) => x.dimensions.department_id))
  console.log(
    role.padEnd(17),
    KEYS.map((k) => `${k.replace('fpna_', '')}=${perms.includes(k) ? 'Y' : '-'}`).join(' '),
    `| departments visible: ${depts.size}`,
  )
}
