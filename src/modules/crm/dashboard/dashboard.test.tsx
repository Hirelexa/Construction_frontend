import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { rangeDates } from '../marketing/api'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const { from, to } = rangeDates('month')
const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const TODAY = iso(now)
const MONTH = TODAY.slice(0, 7)
const daysFromNow = (n: number) =>
  iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n))

const stats = (counts: Record<string, number>) => ({
  group_by: 'status',
  total: Object.values(counts).reduce((a, b) => a + b, 0),
  rows: Object.entries(counts).map(([key, count]) => ({ key, label: key, count })),
})
const invoice = (id: string, buyer: string, due: string, status: string, balance: string) => ({
  id,
  invoice_number: `INV/${id}`,
  booking_id: 'b1',
  booking_number: 7,
  billed_to_name: buyer,
  milestone_name: 'Foundation',
  issued_on: daysFromNow(-30),
  due_date: due,
  total_amount: balance,
  received_amount: '0.00',
  balance,
  percent_paid: '0.00',
  status,
})
const channel = (
  key: string,
  label: string,
  kind: string,
  leads: number,
  visits: number,
  booked: number,
) => ({
  key,
  label,
  kind,
  state: 'Connected',
  is_active: true,
  leads,
  site_visit_leads: visits,
  booked_leads: booked,
  junk_leads: 0,
  qualified_leads: 0,
  converted_leads: 0,
  spend: '0.00',
  cost_per_lead: null,
  cost_per_qualified_lead: null,
  cost_per_site_visit: null,
  cost_per_booking: null,
  visit_rate: null,
  low_volume: false,
  no_leads_yet: false,
})

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: {
    body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
  },
  [`${P}/units/stats?group_by=status`]: {
    body: stats({ not_released: 60, open: 30, booked: 10, hold: 0, registered: 0 }),
  },
  [`${P}/structure`]: {
    body: {
      towers: [
        { id: 't1', name: 'A' },
        { id: 't2', name: 'B' },
      ],
      unit_types: [],
    },
  },
  [`${P}/units/stats?group_by=status&tower_id=t1`]: {
    body: stats({ not_released: 20, open: 20, booked: 10 }),
  },
  [`${P}/units/stats?group_by=status&tower_id=t2`]: {
    body: stats({ not_released: 40, open: 10 }),
  },
  [`${P}/invoices/stats?status=all`]: {
    body: {
      invoiced: '10000000.00',
      received: '4000000.00',
      pending: '6000000.00',
      overdue: '2500000.00',
      invoice_count: 5,
      overdue_count: 1,
    },
  },
  [`${P}/invoices?status=open&limit=100`]: {
    body: {
      items: [invoice('i2', 'Vikram Shah', daysFromNow(5), 'open', '1500000.00')],
      next_cursor: null,
    },
  },
  [`${P}/invoices?status=overdue&limit=100`]: {
    body: {
      items: [invoice('i1', 'Asha Rao', daysFromNow(-10), 'overdue', '2500000.00')],
      next_cursor: null,
    },
  },
  [`${P}/cash-flow?granularity=month`]: {
    body: {
      invested: '60000000.00',
      inflow: '13615426.00',
      outflow: '24064000.00',
      cash_in_hand: '49551426.00',
      series: [
        {
          period: MONTH,
          invested: '0.00',
          inflow: '3000000.00',
          outflow: '1500000.00',
          net: '1500000.00',
          cash_in_hand: '49551426.00',
        },
      ],
    },
  },
  [`${P}/marketing/summary?from=${from}&to=${to}`]: {
    body: {
      date_from: from,
      date_to: to,
      rows: [
        channel('g1', 'Google Ads', 'digital', 40, 10, 4),
        channel('h1', 'Hoardings', 'offline', 10, 4, 2),
        channel('p1', 'Channel partners', 'offline', 6, 2, 1),
      ],
      total: {},
      ranking: [],
      best: null,
      worst: null,
    },
  },
  [`${P}/site-visits?status=scheduled&from=${encodeURIComponent(new Date().toISOString())}&limit=20`]: {
    body: {
      items: [
        {
          id: 'v1',
          lead_name: 'Meena Reddy',
          unit_number: 'A-301',
          host_name: 'Demo Admin',
          scheduled_at: `${daysFromNow(1)}T10:30:00`,
        },
      ],
      next_cursor: null,
    },
  },
  [`${P}/bank-accounts`]: { body: [{ id: 'a1', is_active: true }] },
  [`${P}/bank-accounts/a1/reconciliation?month=${MONTH}-01&tab=to_review`]: {
    body: { summary: { to_review_lines: 3 } },
  },
  [`${P}/units?view=grid&limit=1000&offset=0`]: {
    body: { items: [], next_cursor: null },
  },
  '&limit=20': {
    body: {
      items: [
        {
          id: 'v1',
          lead_name: 'Meena Reddy',
          unit_number: 'A-301',
          host_name: 'Demo Admin',
          scheduled_at: `${daysFromNow(1)}T10:30:00`,
        },
      ],
      next_cursor: null,
    },
  },
  ...over,
})

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const ALL = ['inventory:view', 'finance:view', 'finance:invoice', 'marketing:view', 'sales:view']
const posts = (all: Call[], suffix: string) =>
  all.filter((c) => c.url.endsWith(suffix) && c.init.method === 'POST')

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(ALL)
})

describe('Dashboard live data', () => {
  it('renders project headline, KPIs, inventory and cash position', async () => {
    mockApi(routes())
    renderAt('/dashboard')

    expect((await screen.findAllByText('₹4.96 Cr')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText('Units sold')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Collections').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Conversion rate').length).toBeGreaterThan(0)
    expect(screen.getByText('Inventory position')).toBeInTheDocument()
    expect(screen.getByText('Cash position')).toBeInTheDocument()
  })

  it('shows overdue collections and can log a reminder', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/invoices/actions`]: {
          body: { action: 'send_reminder', changed: 1, skipped: 0, skipped_items: [] },
        },
      }),
    )
    renderAt('/dashboard')

    const list = await screen.findByLabelText('Collections to chase')
    const names = within(list).getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(names[0]).toContain('Asha Rao')
    expect(names[0]).toContain('10 days late')

    fireEvent.click(within(list).getAllByRole('button', { name: /Remind/ })[0])
    await waitFor(() => expect(posts(calls, `${P}/invoices/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/invoices/actions`)[0])).toMatchObject({
      action: 'send_reminder',
      invoice_ids: ['i1'],
    })
  })

  it('shows the agenda and reconciliations', async () => {
    mockApi(routes())
    renderAt('/dashboard')

    const coming = await screen.findByLabelText('Coming up')
    expect(within(coming).getByText(/Meena Reddy/)).toBeInTheDocument()
    expect(within(coming).getByText(/Asha Rao/)).toBeInTheDocument()
    expect(within(coming).getByText(/3 statement lines to review/)).toBeInTheDocument()
  })

  it('filters the lead funnel in place', async () => {
    mockApi(routes())
    renderAt('/dashboard')

    await screen.findByText('Inventory position')
    fireEvent.click(screen.getByRole('button', { name: /By channel/ }))
    fireEvent.click(await screen.findByText('Physical marketing'))

    expect(await screen.findByRole('button', { name: /Physical marketing/ })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('preserves permissions and leaves unavailable sections out', async () => {
    signInWith(['inventory:view'])
    mockApi(
      routes({
        [`${P}/invoices/stats?status=all`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
        [`${P}/invoices?status=open&limit=100`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
        [`${P}/invoices?status=overdue&limit=100`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
        [`${P}/cash-flow?granularity=month`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
        [`${P}/marketing/summary?from=${from}&to=${to}`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
        [`${P}/bank-accounts`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission.'),
        },
      }),
    )
    renderAt('/dashboard')

    expect(
      (await screen.findAllByText('Finance numbers are not available to your role.')).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText('Marketing numbers are not available to your role.').length,
    ).toBeGreaterThan(0)
    expect(screen.getByText('Inventory position')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('handles missing projects', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/dashboard')
    expect(await screen.findByText(/is not set up in the backend yet/)).toBeInTheDocument()
  })

  it('shows a dashboard load failure', async () => {
    mockApi(
      routes({
        [`${P}/units/stats?group_by=status`]: {
          status: 500,
          body: apiError('server_error', 'The database is down.'),
        },
      }),
    )
    renderAt('/dashboard')
    expect(await screen.findByText('The database is down.')).toBeInTheDocument()
  })
})

describe('Dashboard navigation', () => {
  it('links the main cards and agenda rows to real pages', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await screen.findByText('Inventory position')

    expect(
      screen.getAllByRole('link', { name: 'Open inventory' }).some(
        (link) => link.getAttribute('href') === '/inventory',
      ),
    ).toBe(true)
    expect(screen.getByRole('link', { name: 'Open cash flow' })).toHaveAttribute(
      'href',
      '/finance/cash-flow',
    )
    expect(screen.getAllByRole('link', { name: 'Open inventory' }).length).toBeGreaterThan(0)

    const coming = within(await screen.findByLabelText('Coming up'))
    expect(coming.getByRole('link', { name: 'Site visit' })).toHaveAttribute(
      'href',
      '/sales/leads',
    )
    expect(coming.getByRole('link', { name: 'Payment follow-up' })).toHaveAttribute(
      'href',
      '/finance/invoices',
    )
  })

  it.each([
    '/marketing',
    '/inventory',
    '/finance/invoices',
    '/finance/cash-flow',
    '/finance/reconciliation',
    '/sales/leads',
  ])('route %s exists', (path) => {
    mockApi(routes())
    renderAt(path)
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })
})
