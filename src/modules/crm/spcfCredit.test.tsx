import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { setVerifiedOperationsForTests } from '../../shared/api/planning/capabilities'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { mockApi } from '../../test/mockApi'

/** Follow-ups, loans, refunds, import/export, management overview and the action center. */
const P = '/projects/pid'
const BOOKING = '11111111-1111-4111-8111-111111111111'
const INVOICE = '22222222-2222-4222-8222-222222222222'
const today = new Date().toISOString().slice(0, 10)
const base = {
  '/projects?limit=100&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/planning-access`]: { status: 404, body: { code: 'not_found', message: 'x' } },
  [`${P}/bookings?limit=100`]: {
    body: {
      items: [
        {
          id: BOOKING,
          booking_number: 7,
          buyer_name: 'Asha Rao',
          unit_number: 'A-101',
          tower_name: 'A',
        },
      ],
      next_cursor: null,
    },
  },
}
const PERMS = [
  'sales:view',
  'finance:view',
  'collections:view',
  'collections:create',
  'collections:action',
  'loans:view',
  'loans:create',
  'refunds:view',
  'refunds:create',
  'payment_evidence:view',
  'planning:import',
  'planning:export',
  'planning:upload',
  'sales_planning:view',
  'forecast:view',
]
function renderAt(path: string, permissions = PERMS) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'p@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo',
      projects: 'All projects',
      permissions,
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
})
afterEach(() => setVerifiedOperationsForTests(null))

describe('Collection follow-ups', () => {
  const routes = () => ({
    ...base,
    [`${P}/receivables/ageing?as_of=${today}&limit=100`]: {
      body: {
        items: [
          {
            invoice_id: INVOICE,
            booking_id: BOOKING,
            currency: 'INR',
            outstanding: '825000.00',
            bucket: '8-15',
            due_on: '2026-12-01',
            promise_on: null,
            expected_on: null,
            collector_id: null,
            disputed: false,
          },
        ],
        next_cursor: null,
      },
    },
    [`${P}/collection-followups?limit=100`]: { body: { items: [], next_cursor: null } },
  })
  it('lists receivables with customer names and asks for the date and a comment before starting', async () => {
    mockApi(routes())
    renderAt('/crm/finance/payments?tab=followups')
    expect(await screen.findByRole('link', { name: 'Asha Rao' })).toBeInTheDocument()
    expect(screen.getAllByText('₹8,25,000').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Follow up' }))
    const start = await screen.findByRole('button', { name: 'Confirm' })
    expect(start).toBeDisabled()
    expect(screen.getByText('Set the next follow-up date.')).toBeInTheDocument()
  })
  it('hides the start button for a role without collections:create', async () => {
    mockApi(routes())
    renderAt(
      '/crm/finance/payments?tab=followups',
      PERMS.filter((p) => p !== 'collections:create'),
    )
    expect(await screen.findByRole('button', { name: 'Follow up' })).toBeDisabled()
  })
})

describe('Customer loans', () => {
  it('requires booking, bank and reference before a loan can be registered', async () => {
    mockApi({
      ...base,
      [`${P}/customer-loans?limit=100`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/payments?tab=loans')
    fireEvent.click(await screen.findByRole('button', { name: /New loan/ }))
    expect(await screen.findByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(screen.getByText('Choose the booking.')).toBeInTheDocument()
    expect(screen.getByText('Enter the bank or lender.')).toBeInTheDocument()
  })
  it('shows a sanction as outstanding, never as received', async () => {
    mockApi({
      ...base,
      [`${P}/customer-loans?limit=100`]: {
        body: {
          items: [
            {
              id: 'l1',
              project_id: 'pid',
              version: 1,
              booking_id: BOOKING,
              bank: 'HDFC',
              currency: 'INR',
              application_reference: 'APP-9',
              sanction_amount: '5000000.00',
              status: 'sanctioned',
              disbursed: '0.00',
              remaining: '5000000.00',
              requests: [],
            },
          ],
          next_cursor: null,
        },
      },
    })
    renderAt('/crm/finance/payments?tab=loans')
    expect(await screen.findByText('HDFC')).toBeInTheDocument()
    expect(screen.getAllByText('₹50,00,000').length).toBe(2)
    expect(screen.getByText('₹0')).toBeInTheDocument()
  })
})

describe('Refunds', () => {
  it('says a booking without a settlement cannot be refunded yet', async () => {
    mockApi({
      ...base,
      [`${P}/refund-requests?limit=100`]: { body: { items: [], next_cursor: null } },
      [`${P}/finance/bookings?limit=10`]: {
        body: [
          {
            id: BOOKING,
            booking_number: 7,
            buyer_name: 'Asha Rao',
            unit_number: 'A-101',
            status: 'cancelled',
          },
        ],
      },
      [`${P}/bookings/${BOOKING}/settlement`]: {
        status: 404,
        body: { code: 'not_found', message: 'none' },
      },
      [`${P}/bookings/${BOOKING}/finance`]: { body: { payments: [] } },
    })
    renderAt('/crm/finance/payments?tab=refunds')
    fireEvent.click(await screen.findByRole('button', { name: /New refund request/ }))
    const box = await screen.findByRole('combobox', { name: 'Cancelled booking' })
    fireEvent.focus(box)
    fireEvent.mouseDown(await screen.findByText('Booking #7 · Asha Rao'))
    expect(
      await screen.findByText('This booking has no cancellation settlement yet.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })
})

describe('Import and export', () => {
  it('offers the collection workbook import with its template and needs invoice_number and next_on', async () => {
    mockApi(base)
    renderAt('/crm/sales/planning/transfer')
    fireEvent.click(await screen.findByRole('button', { name: 'Collection follow-ups' }))
    expect(
      await screen.findByRole('heading', { name: 'Collection follow-ups' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/invoice_number and next_on are required/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Template/ })).toBeInTheDocument()
  })
  it('blocks an export whose end date is not after the start', async () => {
    mockApi(base)
    renderAt('/crm/sales/planning/transfer?tab=export&kind=ageing&from=2027-02-01&to=2027-01-01')
    expect(
      await screen.findByText('The end date must be after the start date.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Export XLSX/ })).toBeDisabled()
  })
})

describe('Management overview and action center', () => {
  it('links a card to its records only when the role may open them', async () => {
    mockApi({ ...base, [`${P}/sales-plans?limit=100`]: { body: { items: [], next_cursor: null } } })
    renderAt('/crm/executive', ['sales_planning:view', 'sales:view'])
    expect(await screen.findByRole('heading', { name: 'Management overview' })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Cancellation rate/ })).toHaveAttribute(
        'href',
        '/crm/sales/bookings',
      ),
    )
    expect(screen.queryByRole('link', { name: /Available inventory/ })).toBeNull()
  })
  it('marking a notification read never calls an action endpoint', async () => {
    const { calls } = mockApi({
      ...base,
      [`${P}/planning-exceptions?limit=100`]: { body: { items: [], next_cursor: null } },
      [`${P}/planning-approvals?limit=50`]: { body: { items: [], next_cursor: null } },
      '/notifications?limit=50&unread_only=false&project_id=pid': {
        body: {
          items: [
            {
              id: 'n1',
              kind: 'payment_verification',
              title: 'Verify a payment proof',
              body: null,
              link: '/finance/payments',
              project_id: 'pid',
              created_at: '2026-12-01T00:00:00Z',
              read_at: null,
            },
          ],
          next_cursor: null,
          unread_count: 1,
        },
      },
      '/notifications/n1/read': { body: { id: 'n1' } },
    })
    renderAt('/crm/action-center', ['payment_evidence:view'])
    fireEvent.click(await screen.findByRole('button', { name: 'Mark read' }))
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith('/notifications/n1/read'))).toBe(true),
    )
    expect(
      calls.some(
        (c) => /\/actions$|\/planning-exceptions\/.+/.test(c.url) && c.init.method === 'POST',
      ),
    ).toBe(false)
    expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute(
      'href',
      '/crm/finance/payments',
    )
  })
})

const PLAN_A = '33333333-3333-4333-8333-333333333333'
const PLAN_B = '44444444-4444-4444-8444-444444444444'
const mkPlan = (id: string, v: number, value: string) => ({
  id,
  project_id: 'pid',
  version: v,
  name: 'Nov–Apr plan',
  date_from: '2026-11-01',
  date_to: '2027-05-01',
  currency: 'INR',
  owner_id: 'u1',
  method: 'tower',
  status: 'active',
  baseline_id: null,
  approval_id: null,
  allowed_actions: [],
  lines: [],
  totals: { units: 1, area_sqft: '1', sales_value: value },
})

describe('Statements, scenarios, comparison, payment rules', () => {
  it('shows the customer statement for a backend booking and refuses a local ID', async () => {
    mockApi({
      ...base,
      [`${P}/bookings/${BOOKING}/financial-position?as_of=${today}`]: {
        body: {
          booking_id: BOOKING,
          as_of: today,
          currency: 'INR',
          contractual: '10000000.00',
          demanded: '2000000.00',
          allocated: '1500000.00',
          cleared: '1500000.00',
          unapplied: '0.00',
          overdue: '500000.00',
          outstanding: '8500000.00',
          future: '8000000.00',
          next_due: null,
          schedule: [],
          statement: null,
          issues: [],
        },
      },
    })
    const { unmount } = renderAt(`/crm/finance/statements/${BOOKING}`)
    expect(await screen.findByText('₹1,00,00,000')).toBeInTheDocument()
    expect(screen.getByText('None')).toBeInTheDocument()
    unmount()
    renderAt('/crm/finance/statements/bk-seed-1')
    expect(await screen.findByText('This booking is not on the server')).toBeInTheDocument()
  })
  it('lists scenarios and keeps New scenario off until a plan is chosen', async () => {
    mockApi({
      ...base,
      [`${P}/forecast-scenarios?limit=100`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/scenarios')
    expect(await screen.findByRole('button', { name: 'New scenario' })).toBeDisabled()
  })
  it('compares two revisions line by line', async () => {
    mockApi({
      ...base,
      [`${P}/sales-plans/${PLAN_A}`]: { body: mkPlan(PLAN_A, 2, '200.00') },
      [`${P}/sales-plans/${PLAN_B}`]: { body: mkPlan(PLAN_B, 1, '100.00') },
    })
    renderAt(`/crm/sales/planning/${PLAN_A}/compare?with=${PLAN_B}`)
    expect(await screen.findByText(/v1/)).toBeInTheDocument()
    expect(screen.getByText('Neither revision has lines.')).toBeInTheDocument()
  })
  it('blocks a route for a role without the permission, and opens it for one with it', async () => {
    mockApi(base)
    const { unmount } = renderAt('/crm/sales/planning', ['sales:view'])
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
    unmount()
    mockApi({ ...base, [`${P}/sales-plans?limit=100`]: { body: { items: [], next_cursor: null } } })
    renderAt('/crm/sales/planning', ['sales:view', 'sales_planning:view'])
    expect(await screen.findByText(/No sales plans yet|Sales plans/i)).toBeInTheDocument()
  })
})
