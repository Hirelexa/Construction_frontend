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
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [`${P}/units/stats?group_by=status`]: { body: stats({ not_released: 60, open: 30, booked: 10 }) },
  [`${P}/structure`]: {
    body: {
      towers: [
        { id: 't1', name: 'A' },
        { id: 't2', name: 'B' },
      ],
    },
  },
  [`${P}/units/stats?group_by=status&tower_id=t1`]: {
    body: stats({ not_released: 20, open: 20, booked: 10 }),
  },
  [`${P}/units/stats?group_by=status&tower_id=t2`]: { body: stats({ not_released: 40, open: 10 }) },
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
const posts = (all: Call[], suffix: string) =>
  all.filter((c) => c.url.endsWith(suffix) && c.init.method === 'POST')

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(ALL)
})

describe('Dashboard on live data', () => {
  it('shows the project numbers from the server', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    expect(await screen.findByText('10% sold, 40% collected.')).toBeInTheDocument()
    expect(
      screen.getByText(
        '10 of 100 flats are sold. Of the ₹1.00 Cr invoiced so far, ₹40.0 L is in the bank.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('₹4.96 Cr')).toBeInTheDocument() // cash in hand
    expect(screen.getByText('+₹15.0 L')).toBeInTheDocument() // net this month
    expect(screen.getByText('Tower A')).toBeInTheDocument()
    expect(screen.getByText('20 open · 50 flats')).toBeInTheDocument()
  })

  it('lists the overdue collections first, then what falls due soonest', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    const names = within(list)
      .getAllByRole('listitem')
      .map((li) => li.textContent ?? '')
    expect(names[0]).toContain('Asha Rao')
    expect(names[0]).toContain('10 days late')
    expect(names[1]).toContain('Vikram Shah')
    expect(names[1]).toContain('Due')
  })

  it('shows what is coming up: a site visit, a payment follow-up and the statement lines to review', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    const coming = await screen.findByLabelText('Coming up')
    expect(within(coming).getByText(/Meena Reddy · flat A-301/)).toBeInTheDocument()
    expect(within(coming).getByText(/Asha Rao · ₹25,00,000, 10 days overdue/)).toBeInTheDocument()
    expect(within(coming).getByText('3 statement lines to review')).toBeInTheDocument()
  })

  it('narrows the lead to booking funnel to physical or digital marketing', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await screen.findByText('10% sold, 40% collected.')
    expect(screen.getByText('56')).toBeInTheDocument() // all channels: 40 + 10 + 6 leads
    fireEvent.click(screen.getByRole('button', { name: /By channel/ }))
    fireEvent.click(await screen.findByText('Physical marketing'))
    await waitFor(() => expect(screen.queryByText('56')).not.toBeInTheDocument())
    expect(screen.getByText('10')).toBeInTheDocument() // hoardings only: partners are counted apart
  })

  it('draws the lead to booking bar at the real percentage, not a scaled one', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await screen.findByText('10% sold, 40% collected.')
    const note = await screen.findByText(/ of 56 this month/)
    const tile = note.parentElement as HTMLElement
    const shown = /(\d+(?:\.\d+)?)%/.exec(tile.textContent ?? '')?.[1]
    const bar = tile.querySelector<HTMLElement>('[style*="width"]')
    expect(shown).toBeDefined()
    expect(bar?.style.width).toBe(`${shown}%`)
  })

  it('has a channel partners choice that filters in place and never navigates', async () => {
    mockApi(routes())
    renderAt('/dashboard')
    await screen.findByText('10% sold, 40% collected.')
    fireEvent.click(screen.getByRole('button', { name: /By channel/ }))
    // The old "Open marketing" link is gone; Channel partners takes its place.
    expect(screen.queryByText('Open marketing')).not.toBeInTheDocument()
    fireEvent.click(await screen.findByText('Channel partners'))
    expect(await screen.findByRole('button', { name: /Channel partners/ })).toBeInTheDocument()
    const leads = screen.getByText('Leads').closest('div')
    const visits = screen.getByText('Site visits').closest('div')
    const bookings = screen.getByText('Bookings').closest('div')
    expect(leads).toHaveTextContent(/channel partners.*6$/)
    expect(visits).toHaveTextContent(/2$/)
    expect(bookings).toHaveTextContent(/1$/)
    // Still on the dashboard: nothing was navigated to.
    expect(window.location.pathname).toBe('/dashboard')
    expect(screen.getByText('10% sold, 40% collected.')).toBeInTheDocument()
  })

  it('logs a reminder through the server', async () => {
    const { calls } = mockApi(
      routes({
        [`${P}/invoices/actions`]: {
          body: { action: 'send_reminder', changed: 1, skipped: 0, skipped_items: [] },
        },
      }),
    )
    renderAt('/dashboard')
    const list = await screen.findByLabelText('Collections to chase')
    fireEvent.click(within(list).getAllByRole('button', { name: /Remind/ })[0])
    await waitFor(() => expect(posts(calls, `${P}/invoices/actions`)).toHaveLength(1))
    expect(bodyOf(posts(calls, `${P}/invoices/actions`)[0])).toMatchObject({
      action: 'send_reminder',
      invoice_ids: ['i1'],
    })
  })

  it('leaves out what the role may not see, and does not offer reminders', async () => {
    signInWith(['inventory:view'])
    const denied = { status: 403, body: apiError('forbidden', 'You do not have permission.') }
    mockApi(
      routes({
        [`${P}/invoices/stats?status=all`]: denied,
        [`${P}/invoices?status=open&limit=100`]: denied,
        [`${P}/invoices?status=overdue&limit=100`]: denied,
        [`${P}/cash-flow?granularity=month`]: denied,
        [`${P}/marketing/summary?from=${from}&to=${to}`]: denied,
        '&limit=20': denied,
        [`${P}/bank-accounts`]: denied,
      }),
    )
    renderAt('/dashboard')
    expect(
      await screen.findByText('Finance numbers are not available to your role.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Marketing numbers are not available to your role.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Tower A')).toBeInTheDocument() // the part they may see is still there
    expect(screen.queryByRole('button', { name: /Remind/ })).not.toBeInTheDocument()
  })

  it('says so when the project is not in the backend', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/dashboard')
    expect(await screen.findByText(/is not set up in the backend yet/)).toBeInTheDocument()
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

// Every page a dashboard card can open. Each is a route that really exists (checked below).
const KNOWN_ROUTES = [
  '/marketing',
  '/inventory',
  '/finance/invoices',
  '/finance/cash-flow',
  '/finance/reconciliation',
  '/sales/leads',
]

// Card heading, the link's name, and the page it opens.
const CARDS = [
  ['Lead to booking', 'Open Marketing', '/marketing'],
  ['Coming up', 'Open Sales leads', '/sales/leads'],
  ['Cash in hand', 'Open Cash flow', '/finance/cash-flow'],
  ['Availability by tower', 'Open Inventory', '/inventory'],
  ['Collections to chase', 'Open Invoices', '/finance/invoices'],
] as const

describe('Dashboard cards open their pages', () => {
  const load = async () => {
    const api = mockApi(
      routes({
        [`${P}/invoices/actions`]: {
          body: { action: 'send_reminder', changed: 1, skipped: 0, skipped_items: [] },
        },
      }),
    )
    renderAt('/dashboard')
    await screen.findByText('10% sold, 40% collected.')
    return api
  }
  const card = (heading: string) =>
    screen.getByRole('heading', { name: heading }).closest('.group') as HTMLElement
  const hero = () => screen.getByRole('heading', { level: 2 }).closest('section') as HTMLElement

  it.each(CARDS)('%s has one link %s to %s, with a hover title', async (heading, name, href) => {
    await load()
    const link = within(card(heading)).getByRole('link', { name })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveAttribute('title', name)
    expect(card(heading).querySelectorAll('a[data-card-link]')).toHaveLength(1)
  })

  it('never nests a link or a button inside a link', async () => {
    await load()
    expect(document.querySelectorAll('a a, a button, button a, button button')).toHaveLength(0)
  })

  it.each(CARDS)('clicking %s goes to its page without a reload', async (heading, name, href) => {
    await load()
    fireEvent.click(within(card(heading)).getByRole('link', { name }))
    await waitFor(() => expect(window.location.pathname).toBe(href))
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
  })

  it('has three hero tiles that open Inventory, Invoices and Marketing', async () => {
    await load()
    const tiles = within(hero())
    expect(tiles.getByRole('link', { name: 'Open Inventory' })).toHaveAttribute(
      'href',
      '/inventory',
    )
    expect(tiles.getByRole('link', { name: 'Open Invoices' })).toHaveAttribute(
      'href',
      '/finance/invoices',
    )
    expect(tiles.getByRole('link', { name: 'Open Marketing' })).toHaveAttribute(
      'href',
      '/marketing',
    )
    expect(tiles.getAllByRole('link')).toHaveLength(3)
  })

  it.each([
    ['Open Inventory', '/inventory'],
    ['Open Invoices', '/finance/invoices'],
    ['Open Marketing', '/marketing'],
  ])('clicking the hero tile %s goes to %s', async (name, href) => {
    await load()
    fireEvent.click(within(hero()).getByRole('link', { name }))
    await waitFor(() => expect(window.location.pathname).toBe(href))
  })

  it('keeps the small buttons and sends each to its page', async () => {
    await load()
    const buttons = [
      ['Cash in hand', 'Money map', '/finance/cash-flow'],
      ['Availability by tower', 'Elevations', '/inventory'],
      ['Collections to chase', 'All invoices', '/finance/invoices'],
    ]
    for (const [heading, label] of buttons) {
      expect(within(card(heading)).getByRole('button', { name: label })).toBeInTheDocument()
    }
    fireEvent.click(within(card('Cash in hand')).getByRole('button', { name: 'Money map' }))
    await waitFor(() => expect(window.location.pathname).toBe('/finance/cash-flow'))
  })

  it.each([
    ['Availability by tower', 'Elevations', '/inventory'],
    ['Collections to chase', 'All invoices', '/finance/invoices'],
  ])('the %s button %s goes to %s', async (heading, label, href) => {
    await load()
    fireEvent.click(within(card(heading)).getByRole('button', { name: label }))
    await waitFor(() => expect(window.location.pathname).toBe(href))
  })

  it('links each agenda row to the page it is about', async () => {
    await load()
    const coming = within(await screen.findByLabelText('Coming up'))
    expect(coming.getByRole('link', { name: 'Site visit' })).toHaveAttribute('href', '/sales/leads')
    expect(coming.getByRole('link', { name: 'Payment follow-up' })).toHaveAttribute(
      'href',
      '/finance/invoices',
    )
    fireEvent.click(coming.getByRole('link', { name: 'Reconcile escrow' }))
    await waitFor(() => expect(window.location.pathname).toBe('/finance/reconciliation'))
  })

  it('logs a reminder without leaving the dashboard', async () => {
    const { calls } = await load()
    const list = screen.getByLabelText('Collections to chase')
    fireEvent.click(within(list).getAllByRole('button', { name: /Remind/ })[0])
    await waitFor(() => expect(posts(calls, `${P}/invoices/actions`)).toHaveLength(1))
    expect(await screen.findByText('Reminder logged for Asha Rao')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('opens the By channel menu and filters in place without leaving the dashboard', async () => {
    await load()
    fireEvent.click(screen.getByRole('button', { name: /By channel/ }))
    expect(window.location.pathname).toBe('/dashboard')
    fireEvent.click(await screen.findByText('Digital marketing'))
    expect(await screen.findByRole('button', { name: /Digital marketing/ })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
    expect(screen.getByText('Leads').closest('div')).toHaveTextContent(/digital marketing.*40$/)
  })

  it('only links to pages that exist in the app', async () => {
    await load()
    const hrefs = [
      ...document.querySelectorAll('a[data-card-link], ul[aria-label="Coming up"] a'),
    ].map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.length).toBeGreaterThanOrEqual(9)
    for (const href of hrefs) expect(KNOWN_ROUTES).toContain(href)
  })

  it.each(KNOWN_ROUTES)('the page %s exists and is not "Page not found"', async (path) => {
    mockApi(routes())
    renderAt(path)
    // Routes are registered statically, so an unknown path shows "Page not found" straight away.
    expect(screen.queryByText('Page not found')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe(path)
  })
})
