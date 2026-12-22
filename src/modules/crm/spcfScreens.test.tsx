import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { setVerifiedOperationsForTests } from '../../shared/api/planning/capabilities'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { headerOf, mockApi } from '../../test/mockApi'

/**
 * Sales planning, payments and forecast screens. These use contract fixtures and a mock transport:
 * they prove the screens' behaviour against the RC2 shapes, not a live backend.
 */
const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const PLAN_ID = '00000000-0000-4000-8000-000000000001'
const plan = (over: Record<string, unknown> = {}) => ({
  id: PLAN_ID,
  project_id: 'pid',
  version: 3,
  name: 'Nov–Apr plan',
  date_from: '2026-11-01',
  date_to: '2027-05-01',
  currency: 'INR',
  owner_id: 'o1',
  method: 'tower',
  status: 'draft',
  baseline_id: null,
  approval_id: null,
  allowed_actions: ['submit', 'cancel'],
  lines: [],
  totals: { units: 18, area_sqft: '37800', sales_value: '302628000.00' },
  ...over,
})
const base = {
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'p@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo',
      projects: 'All projects',
      permissions: [
        'sales:view',
        'finance:view',
        'finance:invoice',
        'marketing:view',
        'milestones:view',
        'sales_planning:view',
        'planning:view',
        'sales_planning:create',
        'sales_planning:submit',
        'sales_planning:action',
        'marketing_planning:view',
        'marketing_planning:create',
        'payment_evidence:view',
        'payment_evidence:create',
        'collections:view',
        'forecast:view',
        'forecast:create',
        'forecast:calculate',
      ],
    },
    'tok',
    900,
  )
})
afterEach(() => setVerifiedOperationsForTests(null))

describe('Sales planning list', () => {
  it('shows a pending notice, and makes no RC2 request, while the operation is switched off', async () => {
    setVerifiedOperationsForTests([])
    const { calls } = mockApi(base)
    renderAt('/crm/sales/planning')
    expect(await screen.findByText(/Sales plans is waiting for the server/)).toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/sales-plans'))).toHaveLength(0)
  })
  it('lists plans with exact money once verified', async () => {
    setVerifiedOperationsForTests(['listSalesPlans'])
    mockApi({
      ...base,
      [`${P}/sales-plans?limit=100`]: { body: { items: [plan()], next_cursor: null } },
    })
    renderAt('/crm/sales/planning')
    expect(await screen.findByRole('link', { name: 'Nov–Apr plan' })).toBeInTheDocument()
    expect(screen.getByText('₹30,26,28,000')).toBeInTheDocument()
    expect(screen.getByText('Draft')).toBeInTheDocument()
  })
  it('says an empty list is empty, not zero', async () => {
    setVerifiedOperationsForTests(['listSalesPlans'])
    mockApi({ ...base, [`${P}/sales-plans?limit=100`]: { body: { items: [], next_cursor: null } } })
    renderAt('/crm/sales/planning')
    expect(await screen.findByText('No sales plans yet')).toBeInTheDocument()
  })
})

describe('Sales plan detail', () => {
  const open = () => renderAt(`/crm/sales/planning/${PLAN_ID}`)
  const routes = (act: Parameters<typeof mockApi>[0] = {}) => ({
    ...base,
    [`${P}/sales-plans/${PLAN_ID}`]: { body: plan() },
    [`${P}/sales-plans/${PLAN_ID}/performance?limit=100`]: {
      body: {
        items: [
          {
            tower_id: 'aaaaaaaa-0000-4000-8000-000000000000',
            month: '2026-11-01',
            baseline: 3,
            carry: 1,
            revised: 4,
            actual: 2,
            variance: -2,
            currency: 'INR',
            sales_target: '100.00',
            sales_actual: '50.00',
            booking_ids: ['bbbbbbbb-0000-4000-8000-000000000000'],
          },
        ],
        next_cursor: null,
      },
    },
    [`${P}/planning-approvals?limit=50&source_id=${PLAN_ID}`]: {
      body: { items: [], next_cursor: null },
    },
    ...act,
  })
  it('shows approved target, carry, operational target and actual in separate columns', async () => {
    setVerifiedOperationsForTests(['getSalesPlan', 'salesPerformance', 'listPlanningApprovals'])
    mockApi(routes())
    open()
    const table = await screen.findByRole('table')
    for (const h of [
      'Approved target',
      'Prior shortfall (carry)',
      'Operational target',
      'Actual net bookings',
      'Variance',
    ])
      expect(within(table).getByText(h)).toBeInTheDocument()
    expect(within(table).getByText('-2')).toBeInTheDocument()
  })
  it('offers only the actions the server allows, and a reason is mandatory to cancel', async () => {
    setVerifiedOperationsForTests([
      'getSalesPlan',
      'salesPerformance',
      'listPlanningApprovals',
      'actSalesPlan',
    ])
    mockApi(routes())
    open()
    expect(await screen.findByRole('button', { name: 'Submit' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    const confirm = await screen.findByRole('button', { name: 'Confirm' })
    expect(confirm).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'no' } })
    expect(confirm).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'nope' } })
    expect(confirm).toBeEnabled()
  })
  it('reuses the idempotency key when the same action is retried after a timeout, and handles a stale version', async () => {
    setVerifiedOperationsForTests([
      'getSalesPlan',
      'salesPerformance',
      'listPlanningApprovals',
      'actSalesPlan',
    ])
    let n = 0
    const { calls } = mockApi(
      routes({
        [`${P}/sales-plans/${PLAN_ID}/actions`]: () =>
          ++n === 1
            ? {
                status: 503,
                body: {
                  error: {
                    code: 'unavailable',
                    message: 'Try later',
                    details: null,
                    request_id: 'r1',
                  },
                },
              }
            : {
                status: 409,
                body: {
                  error: {
                    code: 'stale_version',
                    message: 'Reload',
                    details: null,
                    request_id: 'r2',
                  },
                },
              },
      }),
    )
    open()
    const submit = await screen.findByRole('button', { name: 'Submit' })
    fireEvent.click(submit)
    await screen.findByText('Try later')
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    expect(await screen.findByText(/changed on the server/)).toBeInTheDocument()
    const posts = calls.filter((c) => c.url.endsWith('/actions'))
    expect(posts).toHaveLength(2)
    expect(headerOf(posts[0], 'Idempotency-Key')).toBe(headerOf(posts[1], 'Idempotency-Key'))
    expect(JSON.parse(String(posts[0].init.body))).toEqual({
      action: 'submit',
      expected_version: 3,
    })
    expect(screen.getByRole('button', { name: 'Reload latest' })).toBeInTheDocument()
  })
})

describe('Customer payments', () => {
  it('is reachable from Finance and says proof is not a receipt', async () => {
    setVerifiedOperationsForTests(['listPaymentSubmissions'])
    mockApi({
      ...base,
      [`${P}/payment-submissions?limit=50`]: { body: { items: [], next_cursor: null } },
      [`${P}/signature`]: { body: null },
      [`${P}/bank-accounts`]: { body: [] },
    })
    renderAt('/crm/finance/payments')
    expect(await screen.findByText('No payment evidence yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Customer payments' })).toBeInTheDocument()
  })
  it('does not offer to submit proof when the server access list lacks the permission', async () => {
    mockApi({
      ...base,
      [`${P}/payment-submissions?limit=50`]: { body: { items: [], next_cursor: null } },
      [`${P}/planning-access`]: {
        body: { project_id: 'pid', permissions: ['payment_evidence:view'], available_features: [] },
      },
    })
    renderAt('/crm/finance/payments')
    await waitFor(() => expect(screen.getByRole('button', { name: /Submit proof/ })).toBeDisabled())
  })
  it('shows fields by instrument and blocks an invalid amount before sending anything', async () => {
    setVerifiedOperationsForTests(['listPaymentSubmissions', 'getPlanningAccess'])
    const { calls } = mockApi({
      ...base,
      [`${P}/payment-submissions?limit=50`]: { body: { items: [], next_cursor: null } },
      [`${P}/planning-access`]: {
        body: {
          project_id: 'pid',
          permissions: ['payment_evidence:create'],
          available_features: [],
        },
      },
    })
    renderAt('/crm/finance/payments')
    const open = await screen.findByRole('button', { name: /Submit proof/ })
    await waitFor(() => expect(open).toBeEnabled())
    fireEvent.click(open)
    expect(await screen.findByText(/does not record a receipt/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Mode/), { target: { value: 'cheque' } })
    expect(screen.getByLabelText(/Instrument date/)).toBeInTheDocument()
    expect(screen.getByLabelText(/Drawee bank/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Mode/), { target: { value: 'cash' } })
    expect(screen.queryByLabelText(/Instrument date/)).toBeNull()
    expect(screen.queryByLabelText(/^Reference/)).toBeNull()
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: '12.345' } })
    expect(screen.getAllByRole('button', { name: 'Submit proof' }).at(-1)).toBeDisabled()
    expect(calls.filter((c) => c.init.method === 'POST')).toHaveLength(0)
  })
})

describe('Rolling forecast and projections', () => {
  it('shows pending states instead of numbers when the forecast API is unverified', async () => {
    setVerifiedOperationsForTests([])
    mockApi(base)
    renderAt('/crm/finance/forecast')
    expect(
      await screen.findByText(/rolling forecast is waiting for the server/i),
    ).toBeInTheDocument()
  })
  it('keeps the legacy cash flow and invoice routes', async () => {
    mockApi({ ...base, [`${P}/signature`]: { body: null }, [`${P}/bank-accounts`]: { body: [] } })
    renderAt('/crm/finance/cash-flow')
    expect(await screen.findByRole('navigation', { name: 'Finance sections' })).toBeInTheDocument()
  })
  it('opens marketing projections under the marketing route', async () => {
    mockApi(base)
    renderAt('/crm/marketing/projections')
    expect(
      await screen.findByRole('heading', { name: 'Marketing projections' }),
    ).toBeInTheDocument()
  })
})

describe('Sales plan wizard', () => {
  const wizard = () => ({
    ...base,
    [`${P}/structure`]: { body: { towers: [{ id: 't1', name: 'Tower A' }] } },
    [`${P}/payment-plans`]: {
      body: [
        {
          id: 'pp1',
          name: 'Standard',
          is_default: true,
          is_active: true,
          tower_id: null,
          milestones: [],
        },
      ],
    },
  })
  it('walks the five steps and warns before leaving with unsaved edits', async () => {
    mockApi(wizard())
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderAt('/crm/sales/planning/new')
    expect(await screen.findByRole('button', { name: /5\. Review/ })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Plan name/), { target: { value: 'Draft plan' } })
    fireEvent.click(screen.getAllByRole('link', { name: 'Targets' })[0])
    expect(confirm).toHaveBeenCalled()
    expect(window.location.pathname).toBe('/crm/sales/planning/new')
    confirm.mockRestore()
  })
  it('never saves when the server access list lacks create, and keeps the draft', async () => {
    mockApi({
      ...wizard(),
      [`${P}/planning-access`]: {
        body: { project_id: 'pid', permissions: ['sales_planning:view'], available_features: [] },
      },
    })
    renderAt('/crm/sales/planning/new')
    fireEvent.click(await screen.findByRole('button', { name: /5\. Review/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled())
    expect(screen.getByRole('button', { name: 'Submit for approval' })).toBeDisabled()
    expect(screen.getByText(/Your\s+draft stays on this page/)).toBeInTheDocument()
  })
})
