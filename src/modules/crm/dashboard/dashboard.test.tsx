import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { presetPeriod } from '../../../shared/api/analytics'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { rangeDates } from '../marketing/api'
import { stockByType } from './dashboardApi'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=20&offset=0'
const { from, to } = rangeDates('month')
const analyticsPeriod = presetPeriod('90d')
const pad = (n: number) => String(n).padStart(2, '0')
const now = new Date()
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const previousAnalyticsFrom = iso(
  new Date(new Date(`${analyticsPeriod.from}T00:00:00`).getTime() - 90 * 86_400_000),
)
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
const unit = (
  id: string,
  number: string,
  tower: string,
  type: string,
  floor: number,
  position: number,
  status: string,
  price: string,
) => ({
  id,
  number,
  tower_id: tower,
  unit_type_id: type,
  floor,
  position,
  facing: 'East',
  status,
  saleable_area: '1200.00',
  price,
})

/** Two flat types: 2 BHK has two open flats (cheapest 45 L), 3 BHK one open and one booked. */
const UNITS = [
  unit('u1', 'A-101', 't1', 'ty2', 1, 1, 'open', '5000000.00'),
  unit('u2', 'A-102', 't1', 'ty2', 1, 2, 'open', '4500000.00'),
  unit('u3', 'A-201', 't1', 'ty3', 2, 1, 'open', '7000000.00'),
  unit('u4', 'A-202', 't1', 'ty3', 2, 2, 'booked', '6800000.00'),
]

const leadAnalytics = {
  date_from: analyticsPeriod.from,
  date_to: analyticsPeriod.to,
  current: {
    leads: 100,
    contacted: 80,
    qualified: 60,
    site_visits: 30,
    opportunities: 20,
    bookings: 10,
    spend: '200000.00',
    cost_per_lead: '2000.00',
    cost_per_qualified_lead: '3333.33',
    cost_per_booking: '20000.00',
    lead_to_booking_rate: '0.1000',
    revenue: '10000000.00',
    roas: '171000.00',
    contact_rate: '0.8000',
    qualification_rate: '0.6000',
    first_response: {
      responded: 80,
      median_hours: '2.50',
      average_hours: '4.00',
      within_hour: 40,
      within_hour_rate: '0.4000',
    },
    visits: { planned: 30, no_shows: 3, no_show_rate: '0.1000' },
  },
  previous_from: previousAnalyticsFrom,
  previous_to: analyticsPeriod.from,
  previous: {
    leads: 90,
    contacted: 60,
    qualified: 45,
    site_visits: 25,
    opportunities: 15,
    bookings: 9,
    spend: '150000.00',
    cost_per_lead: '1666.67',
    cost_per_qualified_lead: '3333.33',
    cost_per_booking: '16666.67',
    lead_to_booking_rate: '0.1000',
    revenue: '6750000.00',
    roas: '150000.00',
    contact_rate: '0.6667',
    qualification_rate: '0.5000',
    first_response: {
      responded: 60,
      median_hours: '3.00',
      average_hours: '5.00',
      within_hour: 27,
      within_hour_rate: '0.3000',
    },
    visits: { planned: 25, no_shows: 5, no_show_rate: '0.2000' },
  },
}

const leadTrend = {
  points: [
    {
      start: '2026-11-02',
      end: '2026-11-09',
      leads: 45,
      qualified: 25,
      site_visits: 13,
      bookings: 4,
      spend: '90000.00',
    },
    {
      start: '2026-11-09',
      end: '2026-11-16',
      leads: 55,
      qualified: 35,
      site_visits: 17,
      bookings: 6,
      spend: '110000.00',
    },
  ],
}

describe('Dashboard inventory data', () => {
  it('keeps stock grouped by unit type ID instead of merging matching labels', () => {
    const stock = stockByType([
      {
        status: 'open',
        typeId: 'type-a',
        type: '2 BHK',
        price: 4500000,
      },
      {
        status: 'booked',
        typeId: 'type-b',
        type: '2 BHK',
        price: 5000000,
      },
    ])

    expect(stock).toEqual([
      { id: 'type-a', type: '2 BHK', total: 1, open: 1, from: 4500000 },
      { id: 'type-b', type: '2 BHK', total: 1, open: 0, from: 0 },
    ])
  })
})

const VISITS = (items: unknown[]) => ({ body: { items, next_cursor: null } })
const visit = (id: string, who: string, unitNumber: string | null, at: string) => ({
  id,
  lead_name: who,
  unit_number: unitNumber,
  host_name: 'Demo Admin',
  scheduled_at: at,
})

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [`${P}/units/stats?group_by=status`]: {
    body: stats({ not_released: 60, open: 30, booked: 10, hold: 0, registered: 0 }),
  },
  [`${P}/structure`]: {
    body: {
      towers: [
        { id: 't1', name: 'A' },
        { id: 't2', name: 'B' },
      ],
      unit_types: [
        { id: 'ty2', name: '2 BHK' },
        { id: 'ty3', name: '3 BHK' },
      ],
    },
  },
  [`${P}/units?view=grid&limit=1000&offset=0`]: {
    body: { items: UNITS, total: UNITS.length, limit: 1000, offset: 0 },
  },
  [`${P}/analytics/overview?from=${analyticsPeriod.from}&to=${analyticsPeriod.to}`]: {
    body: leadAnalytics,
  },
  [`${P}/analytics/trend?from=${analyticsPeriod.from}&to=${analyticsPeriod.to}&interval=week`]: {
    body: leadTrend,
  },
  [`${P}/analytics/sources?from=${analyticsPeriod.from}&to=${analyticsPeriod.to}&attribution=first&group_by=source`]:
    {
      body: {
        date_from: analyticsPeriod.from,
        date_to: analyticsPeriod.to,
        rows: [],
        total: leadAnalytics.current,
        folded: 0,
      },
    },
  [`${P}/analytics/campaigns?limit=20&offset=0`]: { body: { items: [], total: 0 } },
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
  [`${P}/invoices?status=open&limit=20&offset=0`]: {
    body: {
      items: [invoice('i2', 'Vikram Shah', daysFromNow(5), 'open', '1500000.00')],
      next_cursor: null,
    },
  },
  [`${P}/invoices?status=overdue&limit=20&offset=0`]: {
    body: {
      items: [invoice('i1', 'Asha Rao', daysFromNow(-10), 'overdue', '2500000.00')],
      next_cursor: null,
    },
  },
  [`${P}/invoices?status=all&limit=20`]: { body: { items: [], next_cursor: null } },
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
  '&limit=20': VISITS([
    visit('v1', 'Vikram Chowdary', null, `${TODAY}T16:30:00`),
    visit('v2', 'Meena Reddy', 'A-301', `${daysFromNow(1)}T10:30:00`),
  ]),
  [`${P}/bank-accounts`]: { body: [{ id: 'a1', is_active: true }] },
  [`${P}/bank-accounts/a1/reconciliation?month=${MONTH}-01&tab=to_review`]: {
    body: { summary: { to_review_lines: 3 } },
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
const REMINDER = {
  [`${P}/invoices/actions`]: {
    body: { action: 'send_reminder', changed: 1, skipped: 0, skipped_items: [] },
  },
}
const denied = { status: 403, body: apiError('forbidden', 'You do not have permission.') }
const posts = (all: Call[], suffix: string) =>
  all.filter((c) => c.url.endsWith(suffix) && c.init.method === 'POST')

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(ALL)
})

/** Wait for the dashboard's live data and analytics panel to appear. */
const loaded = async () => {
  await screen.findByRole('region', { name: 'Lead analytics' })
}
const kpi = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).parentElement as HTMLElement
const stage = (label: string) =>
  within(screen.getByRole('heading', { name: 'Lead conversion' }).closest('div[class*="rounded"]')!)
    .getByText(label, { selector: 'div' })
    .closest('li') as HTMLElement

describe('Dashboard on live data: the header', () => {
  it('shows the header at once, while the numbers are still on their way', async () => {
    // One figure never answers, so the dashboard stays loading.
    const { calls } = mockApi(
      routes({ [`${P}/units/stats?group_by=status`]: () => new Promise(() => {}) }),
    )
    renderAt('/dashboard')
    // Once the numbers are being asked for, the project is found and the header is in place.
    await waitFor(() => expect(calls.some((c) => c.url.includes('/units/stats'))).toBe(true))
    expect(screen.getByRole('heading', { level: 1, name: 'Cedar' })).toBeInTheDocument()
    expect(screen.getByText(/Here is where Cedar stands today/)).toBeInTheDocument()
    expect(screen.getByRole('status', { busy: true })).toHaveTextContent('Loading the dashboard…')
  })

  it('shows the headline and the three header figures from the server', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Sales are steady, receivables need follow-up',
      }),
    ).toBeInTheDocument()
    expect(kpi('Units sold')).toHaveTextContent('10')
    expect(kpi('Units sold')).toHaveTextContent('/ 100')
    expect(kpi('Units sold')).toHaveTextContent('10.0% sold · 90 remaining')
    expect(kpi('Collections')).toHaveTextContent('40%')
    expect(kpi('Collections')).toHaveTextContent('₹60.0 L pending')
    expect(kpi('Conversion rate')).toHaveTextContent('12.5%') // 7 bookings of 56 leads
    expect(kpi('Conversion rate')).toHaveTextContent('7 of 56 leads this month')
  })

  it('says collections are current when nothing is overdue, and sales are strong past half sold', async () => {
    mockApi(
      routes({
        [`${P}/units/stats?group_by=status`]: {
          body: stats({ open: 30, booked: 60, registered: 10 }),
        },
        [`${P}/invoices/stats?status=all`]: {
          body: {
            invoiced: '10000000.00',
            received: '9000000.00',
            pending: '1000000.00',
            overdue: '0.00',
            invoice_count: 5,
            overdue_count: 0,
          },
        },
        [`${P}/invoices?status=overdue&limit=20&offset=0`]: {
          body: { items: [], next_cursor: null },
        },
      }),
    )
    renderAt('/dashboard')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Sales are strong and collections are current',
      }),
    ).toBeInTheDocument()
  })

  it('draws the conversion rate bar at the real percentage, not a scaled one', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    const bar = kpi('Conversion rate').querySelector<HTMLElement>('[style*="width"]')
    expect(bar?.style.width).toBe('12.5%')
  })
})

describe('Dashboard unit availability', () => {
  it('shows unit availability with counts and shares, and the open stock by flat type', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    expect(screen.queryByRole('region', { name: 'Inventory position' })).not.toBeInTheDocument()
    const avail = within(
      screen.getByRole('heading', { name: 'Unit availability' }).closest('div[class*="rounded"]')!,
    )
    expect(avail.getByText('All 100 units by sales status')).toBeInTheDocument()
    const row = (label: string) => avail.getByText(label).closest('li') as HTMLElement
    expect(row('Open for booking')).toHaveTextContent('30%')
    expect(row('Open for booking')).toHaveTextContent('30')
    expect(row('Booked')).toHaveTextContent('10%')
    expect(row('Not released')).toHaveTextContent('60%')
    expect(row('On hold')).toHaveTextContent('0%')
    // from the units list: 2 BHK has two open flats, the cheapest 45 L; 3 BHK one open at 70 L
    expect(avail.getByText('Open stock by type')).toBeInTheDocument()
    const bhk2 = avail.getByText('2 BHK').closest('li') as HTMLElement
    expect(bhk2).toHaveTextContent('2 of 2 open · from ₹45.0 L')
    const bhk3 = avail.getByText('3 BHK').closest('li') as HTMLElement
    expect(bhk3).toHaveTextContent('1 of 2 open · from ₹70.0 L')
  })

  it('shows no open stock by type when the unit list is unavailable', async () => {
    mockApi(routes({ [`${P}/units?view=grid&limit=1000&offset=0`]: denied }))
    renderAt('/dashboard')
    await loaded()
    expect(screen.queryByText('Open stock by type')).not.toBeInTheDocument()
    expect(screen.getByText('All 100 units by sales status')).toBeInTheDocument()
  })
})

describe('Dashboard lead analytics', () => {
  it('shows real 90-day conversion, quality, cost and return metrics with a weekly trend', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()

    const analytics = within(screen.getByRole('region', { name: 'Lead analytics' }))
    const tile = (label: string) => analytics.getByText(label).parentElement as HTMLElement
    expect(await analytics.findByText('60%')).toBeInTheDocument()
    expect(analytics.getByText('+10 pts vs previous period')).toBeInTheDocument()
    expect(tile('Contact rate')).toHaveTextContent('80%')
    expect(tile('Contact rate')).toHaveTextContent('+13.3 pts vs previous period')
    expect(tile('Lead-to-booking rate')).toHaveTextContent('10%')
    expect(tile('Lead-to-booking rate')).toHaveTextContent('Same as previous period')
    expect(analytics.getByText('2.5 h')).toBeInTheDocument()
    expect(analytics.getByText('40% of leads answered within 1 hour')).toBeInTheDocument()
    expect(tile('Visit no-show rate')).toHaveTextContent('10%')
    expect(analytics.getByText('3 of 30 planned · −10 pts vs previous period')).toBeInTheDocument()
    expect(tile('Cost per qualified lead')).toHaveTextContent('Same as previous period')
    expect(tile('Cost per booking')).toHaveTextContent('+20% vs previous period')
    expect(analytics.queryByText('Booked value / spend')).not.toBeInTheDocument()
    expect(
      analytics.getByText(/Leads grouped by creation week; qualification, visits and bookings/),
    ).toBeInTheDocument()
    expect(analytics.getByRole('img', { name: /2 weeks, 100 leads in all/ })).toBeInTheDocument()
    expect(analytics.getByRole('link', { name: 'Full analytics' })).toHaveAttribute(
      'href',
      '/crm/campaign/analytics',
    )
  })

  it('shows analytics API errors instead of hiding them', async () => {
    mockApi(
      routes({
        [`${P}/analytics/overview?from=${analyticsPeriod.from}&to=${analyticsPeriod.to}`]: {
          status: 500,
          body: apiError('server_error', 'Lead analytics are temporarily unavailable.'),
        },
      }),
    )
    renderAt('/dashboard')
    expect(
      await screen.findByText('Lead analytics are temporarily unavailable.'),
    ).toBeInTheDocument()
  })
})

describe('Dashboard on live data: cash, agenda and collections', () => {
  it('shows the cash position, the net movement and the projected cash', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    const cash = within(
      screen.getByRole('heading', { name: 'Cash position' }).closest('div[class*="rounded"]')!,
    )
    expect(cash.getByText('₹4.96 Cr', { selector: 'div' })).toBeInTheDocument() // cash in hand
    expect(cash.getByText('+₹15.0 L')).toBeInTheDocument() // net this month
    expect(cash.getByText('Receivable, open invoices').nextElementSibling).toHaveTextContent(
      '₹60.0 L',
    )
    expect(cash.getByText('Projected cash').nextElementSibling).toHaveTextContent('₹5.56 Cr')
    expect(
      cash.getByRole('img', {
        name: /Invested ₹6.00 Cr, plus inflow ₹1.36 Cr, minus outflow ₹2.41 Cr/,
      }),
    ).toBeInTheDocument()
  })

  it('shows a falling month in red with a minus sign', async () => {
    mockApi(
      routes({
        [`${P}/cash-flow?granularity=month`]: {
          body: {
            invested: '60000000.00',
            inflow: '1000000.00',
            outflow: '4000000.00',
            cash_in_hand: '57000000.00',
            series: [
              {
                period: MONTH,
                invested: '0.00',
                inflow: '1000000.00',
                outflow: '4000000.00',
                net: '-3000000.00',
                cash_in_hand: '57000000.00',
              },
            ],
          },
        },
      }),
    )
    renderAt('/dashboard')
    await loaded()
    expect(screen.getByText('−₹30.0 L')).toHaveClass('text-danger')
  })

  it('lists the overdue collections first, then what falls due soonest', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    const rows = within(list)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '')
    expect(rows[0]).toContain('Asha Rao')
    expect(rows[0]).toContain('10 days late')
    expect(rows[0]).toContain('₹25,00,000')
    expect(rows[1]).toContain('Vikram Shah')
    expect(rows[1]).toContain('Due')
    expect(rows[1]).not.toContain('days late')
    expect(screen.getByText('1 invoices past due · ₹25.0 L outstanding')).toBeInTheDocument()
  })

  it('shows what is coming up: today by time, later with its date, a payment follow-up and the statement lines', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    const coming = within(await screen.findByLabelText('Coming up'))
    const rows = coming.getAllByRole('listitem').map((li) => li.textContent ?? '')
    expect(rows[0]).toContain('16:30') // today: the time
    expect(rows[0]).toContain('Vikram Chowdary · flat to be chosen')
    expect(rows[1]).toContain('Meena Reddy · flat A-301, 10:30') // another day: the date, then the time
    expect(rows[1]).not.toContain('16:30')
    expect(coming.getByText(/Asha Rao · ₹25,00,000, 10 days overdue/)).toBeInTheDocument()
    expect(coming.getByText('3 statement lines to review')).toBeInTheDocument()
    expect(screen.getByText('4 items')).toBeInTheDocument()
  })

  it('says nothing is planned when there is nothing to do', async () => {
    mockApi(
      routes({
        '&limit=20': VISITS([]),
        [`${P}/invoices?status=overdue&limit=20&offset=0`]: {
          body: { items: [], next_cursor: null },
        },
        [`${P}/invoices?status=open&limit=20&offset=0`]: { body: { items: [], next_cursor: null } },
        [`${P}/bank-accounts/a1/reconciliation?month=${MONTH}-01&tab=to_review`]: {
          body: { summary: { to_review_lines: 0 } },
        },
      }),
    )
    renderAt('/dashboard')
    expect(await screen.findByText('Nothing planned')).toBeInTheDocument()
    expect(screen.getByText('No receivables outstanding')).toBeInTheDocument()
  })

  it('lists what else needs attention, each linking to its page', async () => {
    mockApi(
      routes({
        [`${P}/units/stats?group_by=status`]: {
          body: stats({ not_released: 60, open: 25, hold: 5, booked: 10 }),
        },
      }),
    )
    renderAt('/dashboard')
    await loaded()
    const also = within(screen.getByText('Also needs attention').parentElement as HTMLElement)
    expect(also.getByRole('link', { name: /1 invoices past due/ })).toHaveAttribute(
      'href',
      '/crm/finance/invoices',
    )
    expect(also.getByRole('link', { name: /3 bank entries to reconcile/ })).toHaveAttribute(
      'href',
      '/crm/finance/reconciliation',
    )
    expect(also.getByRole('link', { name: /5 units on hold/ })).toHaveAttribute(
      'href',
      '/crm/inventory',
    )
  })
})

describe('Dashboard on live data: lead conversion', () => {
  it('starts on all channels: 56 enquiries, 16 site visits, 7 bookings', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    expect(stage('Enquiries')).toHaveTextContent('56')
    expect(stage('Site visits')).toHaveTextContent('16')
    expect(stage('Bookings')).toHaveTextContent('7')
    expect(screen.getByText('Top sources · all sources')).toBeInTheDocument()
  })

  it.each([
    ['Physical marketing', '10', '4', '2', ['Hoardings']],
    ['Digital marketing', '40', '10', '4', ['Google Ads']],
    ['Channel partners', '6', '2', '1', ['Channel partners']],
  ])(
    '%s narrows the funnel and the top channels in place, and never navigates',
    async (choice, leads, visits, bookings, names) => {
      mockApi(routes())
      renderAt('/dashboard')
      await loaded()
      fireEvent.click(screen.getByRole('button', { name: /By source/ }))
      fireEvent.click(await screen.findByRole('button', { name: choice }))
      expect(await screen.findByRole('button', { name: new RegExp(choice) })).toBeInTheDocument()
      expect(stage('Enquiries')).toHaveTextContent(leads)
      expect(stage('Site visits')).toHaveTextContent(visits)
      expect(stage('Bookings')).toHaveTextContent(bookings)
      const top = screen.getByText(/^Top sources ·/).parentElement as HTMLElement
      expect(
        within(top)
          .getAllByRole('link')
          .map((a) => a.textContent),
      ).toEqual(names)
      // Still on the dashboard: nothing was navigated to, and the rest of the page is there.
      expect(window.location.pathname).toBe('/crm/dashboard')
      expect(screen.queryByRole('region', { name: 'Inventory position' })).not.toBeInTheDocument()
    },
  )

  it('does not call a file import a digital channel, and says how many have no channel', async () => {
    const url = `${P}/marketing/summary?from=${from}&to=${to}`
    const base = (routes()[url] as { body: { rows: unknown[] } }).body
    const imported = channel('b1', 'Bulk Data Upload', 'digital', 20, 0, 0)
    mockApi(routes({ [url]: { body: { ...base, rows: [...base.rows, imported] } } }))
    renderAt('/dashboard')
    await loaded()
    expect(stage('Enquiries')).toHaveTextContent('76')
    expect(screen.queryByRole('link', { name: 'Bulk Data Upload' })).not.toBeInTheDocument()
    expect(screen.getByText('20 enquiries have no channel recorded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /By source/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Digital marketing' }))
    expect(stage('Enquiries')).toHaveTextContent('40')
  })

  it('lists the top channels by enquiries, each linking to its own page', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    const top = within(screen.getByText(/^Top sources ·/).parentElement as HTMLElement)
    const links = top.getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(['Google Ads', 'Hoardings', 'Channel partners'])
    expect(links[0]).toHaveAttribute('href', '/crm/marketing/channels/g1')
    expect(links[1]).toHaveAttribute('href', '/crm/marketing/channels/h1')
    expect(links[2]).toHaveAttribute('href', '/crm/marketing/channels/p1')
    expect(top.getByText('40 enquiries · 10 site visits')).toBeInTheDocument()
  })

  it('has no Open channel performance in the menu', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    fireEvent.click(screen.getByRole('button', { name: /By source/ }))
    expect(await screen.findByText('All sources')).toBeInTheDocument()
    expect(screen.queryByText('Open channel performance')).not.toBeInTheDocument()
  })
})

describe('Dashboard on live data: reminders and permissions', () => {
  it('logs a reminder through the server and says so, without leaving the dashboard', async () => {
    const { calls } = mockApi(routes(REMINDER))
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    fireEvent.click(within(list).getAllByRole('button', { name: /Remind/ })[0])
    await waitFor(() => expect(posts(calls, `${P}/invoices/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/invoices/actions`)[0])).toMatchObject({
      action: 'send_reminder',
      invoice_ids: ['i1'],
    })
    expect(await screen.findByText('Reminder logged for Asha Rao')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/dashboard')
  })

  it('shows the server message when a reminder is refused', async () => {
    mockApi(
      routes({
        [`${P}/invoices/actions`]: {
          status: 409,
          body: apiError('conflict', 'A reminder was already logged today.'),
        },
      }),
    )
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    fireEvent.click(within(list).getAllByRole('button', { name: /Remind/ })[0])
    expect(await screen.findByText('A reminder was already logged today.')).toBeInTheDocument()
  })

  it('does not offer reminders without the right to raise invoices', async () => {
    signInWith(['inventory:view', 'finance:view', 'marketing:view'])
    mockApi(routes())
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('leaves out what the role may not see and keeps what it may', async () => {
    signInWith(['inventory:view'])
    const { calls } = mockApi(
      routes({
        [`${P}/invoices/stats?status=all`]: denied,
        [`${P}/invoices?status=open&limit=20&offset=0`]: denied,
        [`${P}/invoices?status=overdue&limit=20&offset=0`]: denied,
        [`${P}/cash-flow?granularity=month`]: denied,
        [`${P}/marketing/summary?from=${from}&to=${to}`]: denied,
        '&limit=20': denied,
        [`${P}/bank-accounts`]: denied,
      }),
    )
    renderAt('/dashboard')
    expect(
      (await screen.findAllByText('Finance numbers are not available to your role.')).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getByText('Marketing numbers are not available to your role.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Marketing analytics are not available to your role.'),
    ).toBeInTheDocument()
    expect(calls.some((call) => call.url.includes('/analytics/'))).toBe(false)
    // the part they may see is still there, and the headline does not talk about receivables
    expect(screen.getByText('Unit availability')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Sales are steady' })).toBeInTheDocument()
    expect(screen.queryByText('Collections', { selector: 'dt' })).not.toBeInTheDocument()
    expect(screen.queryByText('Conversion rate', { selector: 'dt' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('says unit availability is not available to a role without inventory access', async () => {
    signInWith(['finance:view'])
    mockApi(
      routes({
        [`${P}/units/stats?group_by=status`]: denied,
      }),
    )
    renderAt('/dashboard')
    expect(
      (await screen.findAllByText('Inventory is not available to your role.')).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText('Cash position')).toBeInTheDocument()
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/dashboard')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('shows the server message when the dashboard cannot be loaded', async () => {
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

// Every page a dashboard link can open. Each is a route that really exists (checked below).
const KNOWN_ROUTES = [
  '/crm/marketing',
  '/crm/inventory',
  '/crm/finance/invoices',
  '/crm/finance/cash-flow',
  '/crm/finance/reconciliation',
  '/crm/sales/leads',
  '/crm/campaign/analytics',
]

describe('Dashboard links open real pages', () => {
  it('has a link to each page from its card', async () => {
    mockApi(routes())
    renderAt('/crm/dashboard')
    await loaded()
    const hrefs = (name: string) =>
      screen.getAllByRole('link', { name }).map((link) => link.getAttribute('href'))
    expect(hrefs('Open inventory')).toEqual(['/crm/inventory'])
    expect(hrefs('Open cash flow')).toEqual(['/crm/finance/cash-flow'])
    expect(hrefs('All invoices')).toEqual(['/crm/finance/invoices'])
    expect(hrefs('Full analytics')).toEqual(['/crm/campaign/analytics'])
  })

  it('links each agenda row to the page it is about', async () => {
    mockApi(routes())
    renderAt('/crm/dashboard')
    const coming = within(await screen.findByLabelText('Coming up'))
    expect(coming.getAllByRole('link', { name: 'Site visit' })[0]).toHaveAttribute(
      'href',
      '/crm/sales/leads',
    )
    expect(coming.getByRole('link', { name: 'Payment follow-up' })).toHaveAttribute(
      'href',
      '/crm/finance/invoices',
    )
    fireEvent.click(coming.getByRole('link', { name: 'Reconcile escrow' }))
    await waitFor(() => expect(window.location.pathname).toBe('/crm/finance/reconciliation'))
  })

  it.each([
    ['Open inventory', '/crm/inventory'],
    ['Open cash flow', '/crm/finance/cash-flow'],
    ['All invoices', '/crm/finance/invoices'],
  ])('clicking %s goes to %s without a reload', async (name, href) => {
    mockApi(routes())
    renderAt('/crm/dashboard')
    await loaded()
    fireEvent.click(screen.getAllByRole('link', { name })[0])
    await waitFor(() => expect(window.location.pathname).toBe(href))
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('only links to pages that exist in the app', async () => {
    mockApi(routes())
    renderAt('/crm/dashboard')
    await loaded()
    const main = document.querySelector('main') as HTMLElement
    const paths = [...main.querySelectorAll('a[href]')]
      .map((a) => (a.getAttribute('href') ?? '').split('?')[0])
      .filter((href) => href.startsWith('/'))
    expect(paths.length).toBeGreaterThan(5)
    for (const path of paths) {
      const ok = KNOWN_ROUTES.includes(path) || /^\/crm\/marketing\/channels\/[\w-]+$/.test(path)
      expect(ok, `${path} is not a known page`).toBe(true)
    }
  })

  it('never nests a link or a button inside a link or a button', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await loaded()
    expect(document.querySelectorAll('a a, a button, button a, button button')).toHaveLength(0)
  })

  it.each(KNOWN_ROUTES)('route %s exists', (path) => {
    mockApi(routes())
    renderAt(path)
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })
})
