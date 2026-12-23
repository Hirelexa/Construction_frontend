import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { bodyOf, headerOf, mockApi } from '../../../../test/mockApi'

/**
 * RC4 screens against schema-derived fixtures (typed with the generated contract types). They prove
 * screen behaviour, not a live backend: there is none for RC4 yet.
 */
const P = '/projects/pid/fpna'
const SRC: rc4.Rc4Source = {
  module: 'finance',
  entity_type: 'invoice',
  entity_id: 'i1',
  project_id: 'pid',
  version: 1,
  reference: 'INV-1',
}
const ALL = [
  'fpna_access:view',
  'fpna_dashboard:view',
  'fpna_budget:view',
  'fpna_budget:edit',
  'fpna_budget:act',
  'fpna_transfer:view',
  'fpna_cash:view',
  'fpna_close:view',
  'fpna_close:reopen',
  'fpna_approval:view',
  'fpna_insight:view',
  'fpna_insight:review',
  'fpna_reconcile:view',
  'fpna_audit:view',
  'fpna_report:export',
  'fpna_debt:view',
  'fpna_revenue:view',
  'fpna_forecast:view',
]
const context = (permissions: string[] = ALL): rc4.Rc4Context => ({
  project_id: 'pid',
  organization_id: 'org',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions,
  feeds: [],
})
const base = (permissions?: string[]) => ({
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/context`]: { body: context(permissions) },
})
const OPS = [
  'rc4GetContext',
  'rc4GetOverview',
  'rc4ListForecasts',
  'rc4GetForecast',
  'rc4ListUtilization',
  'rc4ListClosures',
  'rc4GetClosure',
  'rc4ListChecks',
  'rc4ListExceptions',
  'rc4ListApprovals',
  'rc4GetBudget',
  'rc4ActBudget',
  'rc4ListAudit',
  'rc4ListInsights',
  'rc4ListLookups',
  'rc4ListLookups',
  'rc4ReviewInsight',
  'rc4ListBudgets',
]
function renderAt(path: string, session = ALL) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'P',
      email: 'p@x',
      roleLabel: 'Administrator',
      organization: 'D',
      projects: 'All',
      permissions: session,
    },
    'tok',
    900,
  )
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  setVerifiedOperationsForTests(OPS)
})
afterEach(() => setVerifiedOperationsForTests(null))

describe('FP&A shell', () => {
  it('says it is waiting for the server, and makes no RC4 request, while the operations are not enabled', async () => {
    setVerifiedOperationsForTests([])
    const { calls } = mockApi(base())
    renderAt('/crm/finance/fpna/overview')
    expect(
      await screen.findByText(/Financial planning is waiting for the server/),
    ).toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/fpna'))).toHaveLength(0)
  })
  it('lists only the screens the server grants, and blocks a deep link to one it does not', async () => {
    mockApi(base(['fpna_access:view', 'fpna_budget:view']))
    renderAt('/crm/finance/fpna/close', ['fpna_access:view', 'fpna_budget:view'])
    expect(await screen.findByText('You do not have access to this screen')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Financial planning sections' })
    expect(within(nav).getByRole('link', { name: 'Annual planner' })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: 'Month close' })).toBeNull()
  })
})

describe('Navigation and titles', () => {
  it('shows a breadcrumb to the current screen and names the browser tab after it', async () => {
    mockApi({
      ...base(),
      [`${P}/overview?start=2027-04-01&end=2028-03-31&scope=project&as_of=${new Date().toISOString().slice(0, 10)}`]:
        {
          body: {
            as_of: '2027-04-10',
            scope: 'project',
            currency: 'INR',
            approved: '0.00',
            consumed: '0.00',
            committed: '0.00',
            collected: '0.00',
            recognized_revenue: null,
            financing_received: '0.00',
            actual_out: null,
            cleared_balance: null,
            forecast_id: null,
            coverage: [],
          },
        },
      [`${P}/forecasts?scope=project&limit=100`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/fpna/overview?fy=2027')
    const crumbs = await screen.findByRole('navigation', { name: 'Breadcrumb' })
    expect(within(crumbs).getByRole('link', { name: 'FP&A' })).toBeInTheDocument()
    expect(within(crumbs).getByText('CFO overview')).toHaveAttribute('aria-current', 'page')
    await waitFor(() => expect(document.title).toMatch(/^CFO overview · FP&A/))
  })
})

describe('CFO overview', () => {
  const overview = (over: Partial<rc4.Rc4Overview> = {}): rc4.Rc4Overview => ({
    as_of: '2027-04-10',
    scope: 'project',
    currency: 'INR',
    approved: '12000000.00',
    consumed: '700000.00',
    committed: '100000.00',
    collected: '0.00',
    recognized_revenue: null,
    financing_received: '20000000.00',
    actual_out: null,
    cleared_balance: '8500000.00',
    forecast_id: null,
    coverage: [{ source: 'payroll', status: 'missing', as_of: null, reason: 'No payroll feed' }],
    ...over,
  })
  it('shows unavailable (—), zero and incomplete separately, and links a card only where the role may open it', async () => {
    mockApi({
      ...base(['fpna_access:view', 'fpna_dashboard:view', 'fpna_budget:view']),
      [`${P}/overview?start=2027-04-01&end=2028-03-31&scope=project&as_of=${new Date().toISOString().slice(0, 10)}`]:
        { body: overview() },
      [`${P}/forecasts?scope=project&limit=100`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/fpna/overview?fy=2027', [
      'fpna_access:view',
      'fpna_dashboard:view',
      'fpna_budget:view',
    ])
    expect(await screen.findByText(/totals are incomplete/)).toBeInTheDocument()
    expect(screen.getAllByTitle('Not available').length).toBeGreaterThan(0) // recognized revenue and actual outflow
    expect(screen.getByRole('link', { name: /Approved budget/ })).toHaveAttribute(
      'href',
      expect.stringContaining('/fpna/budgets'),
    )
    expect(screen.queryByRole('link', { name: /^Collections/ })).toBeNull() // no fpna_cash:view
    expect(screen.getByText('Loans are not revenue')).toBeInTheDocument()
    expect(screen.getByText(/payroll/)).toBeInTheDocument()
  })
})

describe('Budget utilisation', () => {
  it('F03: consumed, committed, cleared and transferable are shown as given, and an overrun is named with its month', async () => {
    const row = (over: Partial<rc4.Rc4Use>): rc4.Rc4Use => ({
      plan_id: 'pl',
      line_key: 'L1',
      dimensions: { department_id: 'dep', cost_center_id: 'cc', category_id: 'cat' },
      month: '2027-04',
      baseline: '1000000.00',
      adjustment: '0.00',
      revised: '1000000.00',
      consumed: '700000.00',
      open_commitments: '100000.00',
      unpaid_in_consumed: '100000.00',
      cleared_cash: '600000.00',
      available: '200000.00',
      transferable: '200000.00',
      sources: [SRC],
      ...over,
    })
    mockApi({
      ...base(),
      [`${P}/utilization?start=2027-04-01&end=2028-03-31&scope=project&limit=50`]: {
        body: {
          items: [row({}), row({ month: '2027-05', available: '-50000.00', transferable: '0.00' })],
          next_cursor: null,
        },
      },
      [`${P}/lookups?kind=department&limit=100`]: {
        body: {
          items: [
            { id: 'dep', label: 'Marketing', kind: 'department', project_id: null, active: true },
          ],
          next_cursor: null,
        },
      },
      [`${P}/lookups?kind=category&limit=100`]: {
        body: {
          items: [
            { id: 'cat', label: 'Digital ads', kind: 'category', project_id: null, active: true },
          ],
          next_cursor: null,
        },
      },
    })
    renderAt('/crm/finance/fpna/utilization?fy=2027')
    expect((await screen.findAllByText('₹7,00,000')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('₹1,00,000').length).toBeGreaterThan(0)
    expect(screen.getByRole('alert', { name: '' }).textContent).toMatch(
      /Overrun: Digital ads in May 2027/,
    )
  })
})

describe('Month close', () => {
  const closure = (over: Partial<rc4.Rc4Closure> = {}): rc4.Rc4Closure => ({
    id: 'c1',
    project_id: 'pid',
    version: 2,
    status: 'draft',
    approval_id: null,
    month: '2027-04',
    blockers: ['Bank row 3 is unmatched'],
    checks: [],
    snapshot_id: null,
    actions: ['submit'],
    reopen_pending: false,
    ...over,
  })
  it('F20: lists blockers with a link to fix each, and does not offer approval while it is blocked', async () => {
    mockApi({
      ...base(),
      [`${P}/closures?start=2027-04-01&end=2028-03-31&limit=20`]: {
        body: { items: [closure()], next_cursor: null },
      },
      [`${P}/closures/c1`]: { body: closure() },
      [`${P}/exceptions?start=2027-04-01&end=2027-04-31&kind=bank`]: {
        body: { items: [], next_cursor: null },
      },
      [`${P}/exceptions?start=2027-04-01&end=2027-04-31&kind=budget`]: {
        body: { items: [], next_cursor: null },
      },
      [`${P}/exceptions?start=2027-04-01&end=2027-04-31&kind=forecast`]: {
        body: { items: [], next_cursor: null },
      },
    })
    renderAt('/crm/finance/fpna/close?fy=2027')
    fireEvent.click(await screen.findByRole('button', { name: 'Apr 2027' }))
    expect(await screen.findByText(/Cannot close yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'fix it here' })).toHaveAttribute(
      'href',
      expect.stringContaining('/fpna/matching'),
    )
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })
  it('keeps a month locked while reopening is pending', async () => {
    const c = closure({
      status: 'closed',
      blockers: [],
      reopen_pending: true,
      actions: [],
      snapshot_id: 's1',
    })
    mockApi({
      ...base(),
      [`${P}/closures?start=2027-04-01&end=2028-03-31&limit=20`]: {
        body: { items: [c], next_cursor: null },
      },
    })
    renderAt('/crm/finance/fpna/close?fy=2027')
    expect(await screen.findByText(/Reopening requested \(still locked\)/)).toBeInTheDocument()
  })
})

describe('Financial decisions', () => {
  const plan = (over: Partial<rc4.Rc4Plan> = {}): rc4.Rc4Plan => ({
    id: 'b1',
    project_id: 'pid',
    version: 3,
    status: 'submitted',
    approval_id: 'ap1',
    data: {
      name: 'FY27 marketing',
      fiscal_start: '2027-04-01',
      owner_id: 'u1',
      currency: 'INR',
      policy: 'approval',
      lines: [],
    },
    total: '12000000.00',
    previous_id: null,
    revision_reason: null,
    actions: ['approve', 'return'],
    ...over,
  })
  it('F19: sends the subject version and approval id, requires a reason, and shows a stale conflict', async () => {
    let stale = true
    const { calls } = mockApi({
      ...base(),
      [`${P}/budgets?fiscal_start=2027-04-01&limit=20`]: {
        body: { items: [plan()], next_cursor: null },
      },
      [`${P}/budgets/b1`]: { body: plan() },
      [`${P}/budgets/b1/actions`]: () =>
        stale
          ? {
              status: 409,
              body: {
                error: {
                  code: 'stale_version',
                  message: 'Changed',
                  details: null,
                  request_id: 'r1',
                },
              },
            }
          : { body: plan({ status: 'approved' }) },
    })
    renderAt('/crm/finance/fpna/budgets?fy=2027&plan=b1')
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: /Confirm/ })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: 'Within the plan' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(calls.some((c) => c.url.endsWith('/budgets/b1/actions'))).toBe(true))
    const act = calls.find((c) => c.url.endsWith('/budgets/b1/actions'))!
    expect(bodyOf(act)).toEqual({
      action: 'approve',
      expected_version: 3,
      reason: 'Within the plan',
      approval_id: 'ap1',
    })
    expect(headerOf(act, 'Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/)
    expect(await within(dialog).findByText(/changed on the server/)).toBeInTheDocument()
    // A saved (or refused) decision makes the screen read the budget and its list again.
    await waitFor(() =>
      expect(
        calls.filter(
          (c) =>
            c.url.includes('/budgets/b1') &&
            !c.url.includes('actions') &&
            (c.init.method ?? 'GET') === 'GET',
        ).length,
      ).toBeGreaterThan(1),
    )
    stale = false
  })
  it('offers no action to a role without fpna_budget:act, even if the server lists one', async () => {
    mockApi({
      ...base(ALL.filter((p) => p !== 'fpna_budget:act')),
      [`${P}/budgets?fiscal_start=2027-04-01&limit=20`]: {
        body: { items: [plan()], next_cursor: null },
      },
      [`${P}/budgets/b1`]: { body: plan() },
    })
    renderAt(
      '/crm/finance/fpna/budgets?fy=2027&plan=b1',
      ALL.filter((p) => p !== 'fpna_budget:act'),
    )
    // The decision is not shown at all to a role without the act grant (submit has its own grant).
    expect(await screen.findByText(/No action is open to you on this budget/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })
  it('shows Submit to a holder of fpna_budget:submit who cannot decide, and nothing else', async () => {
    const grants = [...ALL.filter((p) => p !== 'fpna_budget:act'), 'fpna_budget:submit']
    mockApi({
      ...base(grants),
      [`${P}/budgets?fiscal_start=2027-04-01&limit=20`]: {
        body: {
          items: [plan({ status: 'draft', actions: ['submit', 'approve'] })],
          next_cursor: null,
        },
      },
      [`${P}/budgets/b1`]: { body: plan({ status: 'draft', actions: ['submit', 'approve'] }) },
    })
    renderAt('/crm/finance/fpna/budgets?fy=2027&plan=b1', grants)
    expect(await screen.findByRole('button', { name: 'Submit' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
  })
  it('says a draft is a proposal, not spending authority', async () => {
    mockApi({
      ...base(),
      [`${P}/budgets?fiscal_start=2027-04-01&limit=20`]: {
        body: { items: [plan({ status: 'draft', actions: [] })], next_cursor: null },
      },
      [`${P}/budgets/b1`]: { body: plan({ status: 'draft', actions: [] }) },
    })
    renderAt('/crm/finance/fpna/budgets?fy=2027&plan=b1')
    expect(
      await screen.findByText(/is a draft proposal\. It is not spending authority/),
    ).toBeInTheDocument()
  })
})

describe('AI insights', () => {
  const insight = (over: Partial<rc4.Rc4Insight> = {}): rc4.Rc4Insight => ({
    id: 'in1',
    version: 1,
    kind: 'shortage',
    status: 'new',
    title: 'Cash falls short in June',
    rationale: 'Available cash is below the reserve from June.',
    evidence: [
      {
        metric: 'first_breach_available',
        value: '-200000.00',
        unit: 'INR',
        source: SRC,
        as_of: '2027-05-01',
      },
    ],
    confidence: null,
    limitations: ['Outflows feed missing'],
    generated_by: 'rules',
    model_version: 'rules-1',
    generated_at: '2027-05-01T00:00:00Z',
    expires_at: '2999-01-01T00:00:00Z',
    suggested: null,
    linked_request_id: null,
    ...over,
  })
  const mk = (i: rc4.Rc4Insight) => ({
    ...base(),
    [`${P}/insights?limit=20`]: { body: { items: [i], next_cursor: null } },
    [`${P}/forecasts?scope=project&limit=100`]: { body: { items: [], next_cursor: null } },
  })
  it('F17/F18: shows evidence, limits and that it is rule-based; never invents a confidence', async () => {
    mockApi(mk(insight()))
    renderAt('/crm/finance/fpna/insights?fy=2027')
    expect(await screen.findByText('Cash falls short in June')).toBeInTheDocument()
    expect(screen.getByText('Calculated by rules')).toBeInTheDocument()
    expect(screen.getByText(/confidence not stated/)).toBeInTheDocument()
    expect(screen.getByText('Outflows feed missing')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Invoice · INV-1/ })).toBeInTheDocument()
  })
  it('blocks review and conversion of an expired suggestion', async () => {
    mockApi(
      mk(
        insight({
          expires_at: '2020-01-01T00:00:00Z',
          suggested: {
            kind: 'carry_next',
            reason: 'r',
            legs: [],
            reserve_delta: '0.00',
            authority_delta: '0.00',
          },
        }),
      ),
    )
    renderAt('/crm/finance/fpna/insights?fy=2027')
    expect(await screen.findByText('Expired')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Mark reviewed' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Create a budget proposal' })).toBeDisabled()
  })
})
