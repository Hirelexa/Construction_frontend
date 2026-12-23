import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../../../app/App'
import AppProviders from '../../../../app/AppProviders'
import type { rc4 } from '../../../../shared/api/planning'
import { setVerifiedOperationsForTests } from '../../../../shared/api/planning/capabilities'
import { startSession } from '../../../../shared/auth/session'
import { resetProject } from '../../../../shared/project/project'
import { mockApi } from '../../../../test/mockApi'

/** The collections basis on Cash inflows, against fixtures shaped by the RC2 and RC4 contracts. */
const P = '/projects/pid'
const BOOKING = '3b1d1d1a-0000-4000-8000-000000000001'
const PERMS = [
  'fpna_access:view',
  'fpna_cash:view',
  'fpna_dashboard:view',
  'fpna_forecast:view',
  'sales:view',
]
const today = new Date().toISOString().slice(0, 10)
const ctx: rc4.Rc4Context = {
  project_id: 'pid',
  organization_id: 'o',
  fiscal_start_month: 4,
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  permissions: PERMS,
  feeds: [],
}

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  setVerifiedOperationsForTests([
    'rc4GetContext',
    'rc4ListCash',
    'rc4GetOverview',
    'rc4ListForecasts',
    'rc4GetForecast',
    'ageing',
    'financialPosition',
    'listSalesPlans',
    'previewSalesPlan',
  ])
})
afterEach(() => setVerifiedOperationsForTests(null))

describe('Collections basis', () => {
  it('shows the stages the server reports, each booking schedule, and what the server does not supply', async () => {
    const routes = {
      '/projects?limit=20&offset=0': {
        body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 20, offset: 0 },
      },
      [`${P}/fpna/context`]: { body: ctx },
      [`${P}/receivables/ageing?as_of=${today}&limit=50`]: {
        body: {
          items: [
            {
              invoice_id: 'i1',
              booking_id: BOOKING,
              currency: 'INR',
              outstanding: '2450000.00',
              bucket: 'current',
              due_on: '2000-01-01',
              promise_on: null,
              expected_on: null,
              collector_id: null,
              disputed: false,
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/bookings/${BOOKING}/financial-position?as_of=${today}`]: {
        body: {
          booking_id: BOOKING,
          as_of: today,
          currency: 'INR',
          contractual: '7000000.00',
          demanded: '2450000.00',
          allocated: '0.00',
          cleared: '0.00',
          unapplied: '0.00',
          overdue: '700000.00',
          outstanding: '2450000.00',
          future: '4550000.00',
          next_due: null,
          schedule: [
            {
              id: 's1',
              stage: 'booking',
              amount: '700000.00',
              due_on: '2026-12-21',
              invoice_id: 'i1',
              paid: '0.00',
            },
            {
              id: 's2',
              stage: 'aos',
              amount: '700000.00',
              due_on: null,
              invoice_id: null,
              paid: '0.00',
            },
            {
              id: 's3',
              stage: 'clp',
              amount: '5600000.00',
              due_on: null,
              invoice_id: null,
              paid: '0.00',
            },
          ],
          statement: null,
          issues: [],
        },
      },
    }
    const { fetchMock } = mockApi({
      ...routes,
      [`${P}/sales-plans?status=active&limit=20`]: {
        body: {
          items: [
            {
              id: 'sp1',
              project_id: 'pid',
              version: 2,
              name: 'Workbook plan',
              date_from: '2026-11-01',
              date_to: '2027-07-01',
              currency: 'INR',
              owner_id: 'o',
              method: 'tower',
              status: 'active',
              baseline_id: null,
              approval_id: null,
              allowed_actions: [],
              totals: { units: 1, area_sqft: '2450', sales_value: '19355000.00' },
              lines: [
                {
                  id: 'l1',
                  month: '2026-11-01',
                  tower_id: 't1',
                  quantity: 1,
                  area_per_unit_sqft: '2450',
                  rate_per_sqft: '7900',
                  premium_per_unit: '0.00',
                  discount_per_unit: '0.00',
                  payment_plan_id: 'pp1',
                  sales_value: '19355000.00',
                },
              ],
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/sales-plans/preview`]: {
        body: {
          lines: [
            {
              id: 'l1',
              month: '2026-11-01',
              tower_id: 't1',
              quantity: 1,
              area_per_unit_sqft: '2450',
              rate_per_sqft: '7900',
              premium_per_unit: '0.00',
              discount_per_unit: '0.00',
              payment_plan_id: 'pp1',
              sales_value: '19355000.00',
            },
          ],
          totals: { units: 1, area_sqft: '2450', sales_value: '19355000.00' },
          currency: 'INR',
          conflicts: [],
          warnings: [],
          receipts: [
            {
              month: '2026-11-01',
              booking: '1935500.00',
              aos: '0.00',
              clp: '0.00',
              total: '1935500.00',
            },
            {
              month: '2026-12-01',
              booking: '0.00',
              aos: '1935500.00',
              clp: '0.00',
              total: '1935500.00',
            },
          ],
        },
      },
      [`${P}/payment-plans`]: {
        body: [
          {
            id: 'pp1',
            name: 'Construction linked',
            is_default: true,
            milestones: [
              { name: 'Booking', percent: '10.00', trigger: 'on_booking', due_in_days: 0 },
              { name: 'Agreement', percent: '10.00', trigger: 'on_agreement', due_in_days: 30 },
            ],
          },
        ],
      },
      [`${P}/structure`]: { body: { towers: [{ id: 't1', name: 'A' }] } },
      [`${P}/bookings?limit=20`]: {
        body: {
          items: [
            {
              id: BOOKING,
              booking_number: 'BK-000002',
              buyer_name: 'Bharat Rao',
              unit_number: 'A-0102',
              tower_name: 'A',
            },
          ],
          next_cursor: null,
        },
      },
    })
    void fetchMock
    window.history.pushState({}, '', '/crm/finance/fpna/inflows?fy=2026')
    startSession(
      {
        id: 'u1',
        name: 'P',
        email: 'p@x',
        roleLabel: 'Administrator',
        organization: 'D',
        projects: 'All',
        permissions: [...PERMS, 'finance:view'],
      },
      'tok',
      900,
    )
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const panel = await screen.findByText('How collections are calculated')
    expect(panel).toBeInTheDocument()
    // The plan's stages and triggers, as the server reports them.
    expect(await screen.findByText(/Booking 10.00% on booking/)).toBeInTheDocument()
    // Receipts by stage and month.
    expect(await screen.findByText(/Plan total: booking/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nov 2026' })).toBeInTheDocument()
    // Drill down: month → the sales lines behind it, with the tower named.
    fireEvent.click(screen.getByRole('button', { name: 'Nov 2026' }))
    expect(await screen.findByText(/Sales planned in Nov 2026/)).toBeInTheDocument()
    expect(screen.getByText('2450 sq ft × ₹7900')).toBeInTheDocument()
    // Drill down: booking → its schedule with the stage names.
    fireEvent.click(await screen.findByRole('button', { name: /Bharat Rao/ }))
    const sched = (await screen.findByText(/payment schedule/)).closest('div') as HTMLElement
    await waitFor(() => expect(within(sched).getByText('Agreement (AOS)')).toBeInTheDocument())
    expect(within(sched).getByText('Construction-linked')).toBeInTheDocument()
    expect(within(sched).getAllByText('Not yet raised')).toHaveLength(2)
    // What the contract does not supply is said, not estimated.
    expect(
      screen.getByText(/construction-progress percentage and a cumulative collection-eligibility/),
    ).toBeInTheDocument()
  })
})
