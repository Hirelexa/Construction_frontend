import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { setVerifiedOperationsForTests } from '../../shared/api/planning/capabilities'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { mockApi } from '../../test/mockApi'
import { localIso, tomorrowIso } from '@shared/utils/format'

/** RC3 screens: allocations, exclusions, refund linkage, dispute documents, clearance, latest forecast, cash reconciliation. Mocked transport. */
const P = '/projects/pid'
const PLAN = '33333333-3333-4333-8333-333333333333'
const BOOKING = '11111111-1111-4111-8111-111111111111'
const base = {
  '/projects?limit=20&offset=0': {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/planning-access`]: { status: 404, body: { code: 'not_found', message: 'x' } },
  [`${P}/bookings?limit=100`]: { body: { items: [], next_cursor: null } },
  [`${P}/planning-lookups/users?limit=100`]: { body: { items: [], next_cursor: null } },
}
const ALL = [
  'sales:view',
  'finance:view',
  'sales_planning:view',
  'sales_planning:edit',
  'planning:view',
  'refunds:view',
  'collections:view',
  'collections:action',
  'forecast:view',
  'payment_evidence:view',
]
function renderAt(path: string, permissions = ALL) {
  window.history.pushState({}, '', path)
  startSession(
    {
      id: 'u1',
      name: 'P',
      email: 'p@x',
      roleLabel: 'Administrator',
      organization: 'D',
      projects: 'All',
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

const plan = {
  id: PLAN,
  project_id: 'pid',
  version: 3,
  name: 'Plan',
  date_from: '2027-03-01',
  date_to: '2027-05-01',
  currency: 'INR',
  owner_id: 'u1',
  method: 'tower',
  status: 'draft',
  baseline_id: null,
  approval_id: null,
  allowed_actions: [],
  lines: [],
  totals: { units: 2, area_sqft: '1', sales_value: '100.00' },
}
const planRoutes = (extra: Record<string, unknown> = {}) => ({
  ...base,
  [`${P}/sales-plans/${PLAN}`]: { body: plan },
  [`${P}/sales-plans/${PLAN}/performance?limit=100`]: { body: { items: [], next_cursor: null } },
  [`${P}/planning-approvals?source_id=${PLAN}&limit=50`]: {
    body: { items: [], next_cursor: null },
  },
  [`${P}/sales-plans/${PLAN}/revisions?limit=100`]: {
    body: {
      family_id: 'f',
      plan_ids: [PLAN],
      next_cursor: null,
      items: [
        {
          action: 'revision_started',
          actor_id: null,
          occurred_at: '2027-01-01T00:00:00Z',
          plan_id: PLAN,
          reason: 'Rates updated',
          sales_value: '100.00',
          status: 'draft',
          units: 2,
          units_delta: null,
          value_delta: null,
          version: 3,
        },
      ],
    },
  },
  [`${P}/sales-plans/${PLAN}/allocations`]: {
    body: {
      editable: true,
      plan_id: PLAN,
      status: 'draft',
      version: 3,
      items: [
        {
          month: '2027-03-01',
          party_kind: 'salesperson',
          party_id: 's1',
          party_name: 'Sales Exec',
          units: 3,
          value: '50.00',
        },
      ],
      months: [
        {
          month: '2027-03-01',
          planned_units: 2,
          planned_value: '100.00',
          salesperson_units: 3,
          salesperson_value: '50.00',
          channel_partner_units: 0,
          channel_partner_value: '0.00',
          unallocated_salesperson_units: -1,
          unallocated_channel_partner_units: 2,
        },
      ],
    },
  },
  [`${P}/sales-plans/${PLAN}/inventory-exclusions`]: {
    body: {
      editable: true,
      plan_id: PLAN,
      status: 'draft',
      version: 3,
      reasons: ['owner_reserved', 'other'],
      items: [{ unit_id: 'u9', unit_number: 'A-0101', tower_id: 't', reason: 'other', note: null }],
    },
  },
  ...extra,
})

describe('Plan allocations, exclusions and revisions', () => {
  it('blocks saving allocations that exceed the planned units, and says so', async () => {
    mockApi(planRoutes())
    renderAt(`/crm/sales/planning/${PLAN}`)
    expect(
      await screen.findByText(/salesperson units \(3\) exceed the 2 planned/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save allocations' })).toBeDisabled()
  })
  it('requires a note for the reason "other" before exclusions can be saved', async () => {
    mockApi(planRoutes())
    renderAt(`/crm/sales/planning/${PLAN}`)
    expect(await screen.findByText(/a note is required for "other"/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save exclusions' })).toBeDisabled()
  })
  it('shows the revision history with its reasons', async () => {
    mockApi(planRoutes())
    renderAt(`/crm/sales/planning/${PLAN}`)
    expect(await screen.findByText('Rates updated')).toBeInTheDocument()
    expect(screen.getByText('revision started')).toBeInTheDocument()
  })
  it('makes allocations read-only for a role without sales_planning:edit', async () => {
    mockApi(planRoutes())
    renderAt(
      `/crm/sales/planning/${PLAN}`,
      ALL.filter((p) => p !== 'sales_planning:edit'),
    )
    expect(await screen.findByText('Your role cannot edit allocations.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save allocations' })).toBeNull()
  })
})

describe('Refund linkage, dispute documents, cash reconciliation, latest forecast', () => {
  it('shows the customer and unit on each refund', async () => {
    mockApi({
      ...base,
      [`${P}/refund-requests?limit=100`]: {
        body: {
          items: [
            {
              id: 'r1',
              project_id: 'pid',
              version: 1,
              settlement_id: 's',
              payment_id: 'p',
              currency: 'INR',
              amount: '90000.00',
              reason: 'Cancelled',
              status: 'requested',
              evidence_id: null,
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/refund-links?limit=100`]: {
        body: {
          items: [
            {
              refund_id: 'r1',
              amount: '90000.00',
              booking_id: BOOKING,
              currency: 'INR',
              customer_name: 'Chitra Iyer',
              payment_amount: '100000.00',
              payment_id: 'p',
              receipt_number: 'RC/1',
              received_on: '2026-12-19',
              settlement_id: 's',
              status: 'requested',
              unit_id: 'u',
              unit_number: 'B-0101',
            },
          ],
          next_cursor: null,
        },
      },
    })
    renderAt('/crm/finance/payments?tab=refunds')
    expect(await screen.findByText('Chitra Iyer')).toBeInTheDocument()
    expect(screen.getByText('B-0101')).toBeInTheDocument()
  })
  it('opens the latest calculated forecast without a choice', async () => {
    mockApi({
      ...base,
      [`${P}/cashflow-forecasts/latest`]: {
        body: {
          id: 'f1',
          project_id: 'pid',
          version: 1,
          scenario_id: 's',
          as_of: '2027-01-05',
          date_from: '2027-01-01',
          date_to: '2027-03-01',
          grain: 'month',
          currency: 'INR',
          computed_at: 'x',
          source_status: [],
          periods: [],
          totals: {
            total_in: '0.00',
            total_out: '0.00',
            net: '0.00',
            closing: '0.00',
            unscheduled_in: '0.00',
            unscheduled_out: '0.00',
            outside_range_in: '0.00',
            outside_range_out: '0.00',
          },
          exceptions: [],
        },
      },
      [`${P}/cashflow-forecasts/f1`]: {
        body: {
          id: 'f1',
          project_id: 'pid',
          version: 1,
          scenario_id: 's',
          as_of: '2027-01-05',
          date_from: '2027-01-01',
          date_to: '2027-03-01',
          grain: 'month',
          currency: 'INR',
          computed_at: 'x',
          source_status: [],
          periods: [],
          totals: {
            total_in: '0.00',
            total_out: '0.00',
            net: '0.00',
            closing: '0.00',
            unscheduled_in: '0.00',
            unscheduled_out: '0.00',
            outside_range_in: '0.00',
            outside_range_out: '0.00',
          },
          exceptions: [],
        },
      },
      [`${P}/funding-requirements?forecast_id=f1`]: {
        body: {
          forecast_id: 'f1',
          currency: 'INR',
          peak_gap: '0.00',
          first_breach: null,
          minimum_available: '0.00',
          computed_at: 'x',
          issues: [],
          periods: [],
        },
      },
      [`${P}/forecast-scenarios?limit=100`]: { body: { items: [], next_cursor: null } },
    })
    renderAt('/crm/finance/forecast')
    expect(await screen.findByText('Why these numbers')).toBeInTheDocument()
  })
  it('lists what explains the cash difference, and which report counts each item', async () => {
    mockApi({
      ...base,
      [`${P}/cash-reconciliation?date_from=${localIso(new Date(Date.now() - 90 * 86_400_000))}&date_to=${tomorrowIso()}`]:
        {
          body: {
            currency: 'INR',
            date_from: '2026-09-23',
            date_to: '2026-12-22',
            difference: '500000.00',
            unexplained: '0.00',
            legacy_cash_inflow: '800000.00',
            forecast_actual_inflow: '300000.00',
            issues: [],
            explained: [
              {
                key: 'uncleared',
                label: 'Receipts not yet cleared',
                amount: '500000.00',
                counted_by_legacy: true,
                counted_by_forecast: false,
              },
            ],
            measures: [{ key: 'm', label: 'Recorded receipts', amount: '800000.00' }],
          },
        },
    })
    renderAt('/crm/finance/cash-reconciliation')
    expect(await screen.findByText('Receipts not yet cleared')).toBeInTheDocument()
    expect(screen.getByText('Fully explained')).toBeInTheDocument()
  })
  it('shows dispute documents and keeps Download off until the scan is clean', async () => {
    const FU = 'fu1'
    mockApi({
      ...base,
      [`${P}/receivables/ageing?as_of=${new Date().toISOString().slice(0, 10)}&limit=100`]: {
        body: {
          items: [
            {
              invoice_id: 'i1',
              booking_id: BOOKING,
              currency: 'INR',
              outstanding: '1.00',
              bucket: '1-7',
              due_on: '2026-12-01',
              promise_on: null,
              expected_on: null,
              collector_id: null,
              disputed: true,
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/collection-followups?limit=100`]: {
        body: {
          items: [
            {
              id: FU,
              project_id: 'pid',
              version: 1,
              invoice_id: 'i1',
              owner_id: 'u1',
              next_on: '2027-01-01',
              reason: 'x',
              status: 'disputed',
              history: [],
            },
          ],
          next_cursor: null,
        },
      },
      [`${P}/collection-followups/${FU}/documents`]: {
        body: {
          followup_id: FU,
          items: [
            {
              document_id: 'd1',
              file_name: 'letter.pdf',
              media_type: 'application/pdf',
              scan_status: 'pending',
              size_bytes: 10,
              uploaded_at: '2027-01-01T00:00:00Z',
              uploaded_by: null,
            },
          ],
        },
      },
    })
    renderAt('/crm/finance/payments?tab=followups')
    fireEvent.click(await screen.findByRole('button', { name: 'Open' }))
    const docs = await screen.findByLabelText('Supporting documents')
    expect(await within(docs).findByText('letter.pdf')).toBeInTheDocument()
    expect(within(docs).getByRole('button', { name: /Download/ })).toBeDisabled()
  })
})
