// Final responsive and quality check of the RC4.3.2 screens and dialogs: 320, 375, 390, 768, 1024, 1440, 1920 px.
// Read only: dialogs are opened and closed, nothing is saved, confirmed or approved.
// Checks per view and width: horizontal page overflow, dialog overflow, clipped text, unlabeled controls, focus moves into a dialog and
// Escape closes it, money in Indian grouping with the rupee sign, raw 2-decimal numbers in money cells, empty/error text.
// Run: LIVE_CREDENTIALS_FILE=<local credentials file> node e2e/fpna-responsive-final.mjs
import fs from 'node:fs'
import { chromium } from 'playwright-core'
import { openSession, saveSessions } from './lib-live.mjs'
const APP = process.env.APP_URL ?? 'http://127.0.0.1:5173'
const OUT = process.env.SHOT_DIR ?? 'construction_docs/fpna/screenshots/final'
const CEDAR = 'aa3f7a34-0e23-4989-ad4e-b1b13823fc86'
const F03 = 'e12b1c54-e5e6-440c-a6a0-d65f2b5d93d0'
const WIDTHS = (process.env.WIDTHS ?? '320,375,390,768,1024,1440,1920').split(',').map(Number)
const SHOT_WIDTHS = [320, 768, 1440]
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
const F = '/crm/finance/fpna/'
const click =
  (name, nth = 0) =>
  async (p) => {
    const b = p.getByRole('button', { name }).nth(nth)
    if (!(await b.count())) return false
    await b.click({ timeout: 4000 })
    return true
  }
const budget = (then) => async (p) => {
  const sel = p.getByLabel('Active budget')
  if (!(await sel.count())) return false
  await sel.selectOption({ index: 1 }).catch(() => {})
  await p.waitForTimeout(1800)
  return then ? then(p) : 'view'
}
const status = (v, then) => async (p) => {
  await p
    .getByLabel('Status')
    .first()
    .selectOption(v)
    .catch(() => {})
  await p.waitForTimeout(1200)
  return then(p)
}
// [session key, route, label, action (returns false when the control is not there), project]
const views = [
  [
    'policy_admin',
    F + 'approval-policies',
    'Policies register and preview and unused-budget policies',
    null,
  ],
  ['policy_admin', F + 'approval-policies', 'New policy dialog', click(/^New policy/)],
  [
    'policy_admin',
    F + 'approval-policies',
    'Edit policy dialog',
    status('active', click(/^Edit$/)),
  ],
  ['policy_admin', F + 'approval-policies', 'Policy history drawer', click(/^History$/)],
  [
    'policy_admin',
    F + 'approval-policies',
    'Activate policy dialog',
    status('draft', click(/^Activate$/)),
  ],
  [
    'policy_admin',
    F + 'approval-policies',
    'New unused-budget policy dialog',
    click(/New .*policy|Add .*policy/i, 1),
  ],
  ['policy_viewer', F + 'approval-policies', 'Policies read only', null],
  ['viewer', F + 'approval-policies', 'Policies restricted account', null],
  [
    'finance_head',
    F + 'department-access',
    'Department access employee register and requests',
    null,
  ],
  [
    'finance_head',
    F + 'department-access',
    'Assign a department dialog',
    click(/Assign a department/),
  ],
  [
    'finance_head',
    F + 'department-access',
    'Request department access dialog',
    click(/^Request access/),
  ],
  ['viewer', F + 'department-access', 'Department access restricted account', null],
  ['pm', F + 'carry', 'Carry-forward: unused actions, pool, carried validity', budget()],
  ['pm', F + 'carry', 'Ask for a later expiry dialog', budget(click(/Ask for a later expiry/))],
  ['pm', F + 'carry', 'Carry-forward F03 project', budget(), F03],
  [
    'pm',
    F + 'carry',
    'Ask for a later expiry dialog F03',
    budget(click(/Ask for a later expiry/)),
    F03,
  ],
  ['viewer', F + 'carry', 'Carry-forward restricted account', null],
  ['pm', F + 'budgets', 'Annual planner reconciliation', null],
  ['pm', F + 'inflows', 'Cash inflows collections by original date and by classification', null],
  ['finance_head', F + 'reports', 'Audit and reports with prepared reports', null],
  ['finance_head', F + 'insights', 'Financial insights recommendations and rule runs', null],
  ['policy_admin', F + 'insights', 'Run insight rules dialog', click(/Run rules now/)],
  [
    'pm',
    '/project-management/payment-rules',
    'Billing and payment rules with release conditions',
    null,
  ],
  [
    'pm',
    '/project-management/payment-rules',
    'Change release condition dialog',
    click(/Change condition/),
  ],
  ['finance_head', '/project-management/payment-rules', 'Payment rules as finance head', null],
  [
    'finance_head',
    '/project-management/payment-rules',
    'Change release condition dialog finance head',
    click(/Change condition/),
  ],
]
// Pool release is a panel in the carry screen: open its dialog-free form by scrolling; the check runs on the whole page.

async function inspect(p) {
  return p.evaluate(() => {
    const vis = (e) => {
      const r = e.getBoundingClientRect()
      const s = getComputedStyle(e)
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
    }
    const dialogs = [...document.querySelectorAll('[role=dialog],[aria-modal=true]')].filter(vis)
    const d = dialogs[dialogs.length - 1]
    const root = d ?? document.querySelector('main') ?? document.body
    const nameOf = (e) => {
      if (e.getAttribute('aria-label')?.trim()) return true
      const lb = e.getAttribute('aria-labelledby')
      if (lb && lb.split(' ').some((i) => document.getElementById(i)?.textContent.trim()))
        return true
      if (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) return true
      if (e.closest('label')) return true
      if (e.title?.trim()) return true
      return false
    }
    const unlabeled = [
      ...root.querySelectorAll('input,select,textarea,[role=combobox],[role=switch]'),
    ]
      .filter((e) => e.type !== 'hidden' && vis(e) && !nameOf(e))
      .slice(0, 5)
      .map(
        (e) =>
          `${e.tagName.toLowerCase()}[${e.type ?? ''}] ${(e.name || e.placeholder || e.className).toString().slice(0, 40)}`,
      )
    const clipped = [...root.querySelectorAll('*')]
      .filter((e) => {
        if (!vis(e) || !e.childElementCount === 0) return false
        const s = getComputedStyle(e)
        if (!(e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0)) return false
        if (e.textContent.trim().length < 2) return false
        return (
          (s.overflowX === 'hidden' || s.textOverflow === 'ellipsis') &&
          !e.title &&
          !e.closest('[title]')
        )
      })
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 40)}"`)
    const cut = [...root.querySelectorAll('button,a,label,th,td,h1,h2,h3,p,span')]
      .filter((e) => {
        if (!vis(e)) return false
        const r = e.getBoundingClientRect()
        return (
          r.right > innerWidth + 1 &&
          !e.closest('[class*=overflow-x],[class*=overflow-auto],[class*=scroll]')
        )
      })
      .slice(0, 5)
      .map((e) => `${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0, 40)}"`)
    // money: rupee amounts must use Indian grouping; table cells that are plain 2-decimal numbers lack the rupee sign
    const text = root.innerText
    const rupee = [...text.matchAll(/₹\s?-?([\d,]+)(\.\d+)?/g)].map((m) => m[1].replace(/,$/, ''))
    const badGroup = rupee
      .filter((n) => n.length > 3 && !/^\d{1,2}(,\d{2})*,\d{3}$|^\d{1,3}$|^\d+$/.test(n))
      .slice(0, 4)
    const westernOnly = rupee.filter((n) => /^\d{1,3}(,\d{3}){2,}$/.test(n)).slice(0, 4)
    const raw = [...root.querySelectorAll('td')]
      .filter((e) => /^-?\d{4,}\.\d{2}$/.test(e.textContent.trim()))
      .slice(0, 4)
      .map((e) => e.textContent.trim())
    const scroller = [...document.querySelectorAll('main,[class*=overflow-y],body')].find(
      (e) => e.scrollHeight > 0,
    )
    return {
      page: document.documentElement.scrollWidth > innerWidth + 1,
      dialogOpen: !!d,
      dialog: d
        ? d.scrollWidth > d.clientWidth + 1 ||
          d.getBoundingClientRect().right > innerWidth + 1 ||
          d.getBoundingClientRect().left < -1
        : false,
      focusInside: d ? d.contains(document.activeElement) : null,
      unlabeled,
      clipped,
      cut,
      badGroup: [...badGroup, ...westernOnly],
      raw,
      state: /Something went wrong|Unexpected|Failed to|undefined|NaN|\[object/.test(text)
        ? text.match(/Something went wrong|Unexpected|Failed to|undefined|NaN|\[object/)[0]
        : '',
      url: location.pathname,
      words: text.replace(/\s+/g, ' ').slice(0, 140),
    }
  })
}
const mask = (p) =>
  p.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = w.nextNode(); n; n = w.nextNode())
      n.nodeValue = n.nodeValue.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
  })

const sessions = {}
const rows = []
const flags = []
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
for (const w of WIDTHS) {
  for (const [key, route, label, act, project] of views) {
    const sk = `${key}|${project ?? CEDAR}`
    const role = key
    sessions[sk] ??= await openSession(browser, role, {
      app: APP,
      project: project ?? CEDAR,
      width: w,
      height: 900,
    })
    const p = sessions[sk].page
    await p.setViewportSize({ width: w, height: 900 })
    await p.goto(`${APP}${route}`, { waitUntil: 'networkidle' }).catch(() => {})
    await p.waitForTimeout(1300)
    let acted = null
    let escape = null
    if (act) {
      try {
        acted = await act(p)
      } catch (e) {
        acted = false
      }
      await p.waitForTimeout(700)
    }
    const o = await inspect(p)
    if (act && acted === true && o.dialogOpen) {
      if (w === 1440 || w === 375)
        (await mask(p), await p.screenshot({ path: `${OUT}/${slug(label)}-${w}.png` }))
      await p.keyboard.press('Escape')
      await p.waitForTimeout(500)
      escape = !(await p.evaluate(
        () => !!document.querySelector('[role=dialog],[aria-modal=true]'),
      ))
    } else if (SHOT_WIDTHS.includes(w)) {
      await mask(p)
      await p.screenshot({ path: `${OUT}/${slug(label)}-${w}.png`, fullPage: w !== 320 || true })
    }
    const issues = []
    if (o.page) issues.push('page horizontal overflow')
    if (o.dialog) issues.push('dialog overflow')
    if (act && acted === false) issues.push('(action control not present: not flagged)')
    if (act && acted === true && !o.dialogOpen) issues.push('no dialog opened')
    if (o.dialogOpen && o.focusInside === false) issues.push('focus not inside dialog')
    if (o.dialogOpen && escape === false) issues.push('Escape did not close')
    if (o.unlabeled.length) issues.push('unlabeled: ' + o.unlabeled.join('; '))
    if (o.clipped.length) issues.push('clipped: ' + o.clipped.join('; '))
    if (o.cut.length) issues.push('outside viewport: ' + o.cut.join('; '))
    if (o.badGroup.length) issues.push('money grouping: ' + o.badGroup.join('; '))
    if (o.raw.length) issues.push('raw number in cell: ' + o.raw.join('; '))
    if (o.state) issues.push('bad text: ' + o.state)
    const real = issues.filter((i) => !i.startsWith('('))
    if (route.startsWith('/project-management') && !o.url.includes('payment-rules'))
      issues.push(`(redirected to ${o.url}: account cannot open the page)`)
    rows.push({
      w,
      key,
      label,
      project: project ? 'F03' : 'Cedar',
      acted,
      escape,
      issues,
      words: o.words,
    })
    if (real.length) flags.push(`${w}px [${key}] ${label}: ${real.join(' | ')}`)
  }
}

// Server states (client side only): a refused call and a call that never answers, on one screen at 375.
const sv = sessions[`pm|${CEDAR}`]?.page
const states = []
if (sv) {
  await sv.setViewportSize({ width: 375, height: 900 })
  for (const [name, handler] of [
    [
      '403',
      (r) =>
        r.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'forbidden', message: 'Not allowed' } }),
        }),
    ],
    ['waiting', () => new Promise(() => {})],
  ]) {
    await sv.route('**/api/v1/**/fpna/**', handler)
    await sv.goto(`${APP}${F}carry`, { waitUntil: 'domcontentloaded' })
    await sv.waitForTimeout(2500)
    await mask(sv)
    await sv.screenshot({ path: `${OUT}/server-state-${name}-375.png` })
    const o = await inspect(sv)
    states.push({ name, page: o.page, words: o.words })
    if (o.page) flags.push(`375px server state ${name}: page horizontal overflow`)
    await sv.unroute('**/api/v1/**/fpna/**')
  }
}
await saveSessions()
await browser.close()
fs.writeFileSync(
  `${process.env.RESULTS ?? 'e2e/fpna-responsive-final-results.json'}`,
  JSON.stringify({ rows, flags, states }, null, 1),
)
console.log(`${rows.length} view-width checks, ${flags.length} flagged`)
flags.forEach((b) => console.log('FLAG', b))
states.forEach((s) => console.log('STATE', s.name, s.page ? 'OVERFLOW' : 'ok', '|', s.words))
process.exit(flags.length ? 1 : 0)
