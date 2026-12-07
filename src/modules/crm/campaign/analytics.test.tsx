import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { presetPeriod, type Period } from '../../../shared/api/analytics'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid/analytics'
const PROJECTS = '/projects?limit=100&offset=0'
const q = (p: Period, extra = '') => `?from=${p.from}&to=${p.to}${extra}`

const funnel = (over: Record<string, unknown> = {}) => ({
  leads: 0,
  contacted: 0,
  qualified: 0,
  site_visits: 0,
  opportunities: 0,
  bookings: 0,
  spend: '0.00',
  cost_per_lead: null,
  cost_per_qualified_lead: null,
  cost_per_booking: null,
  lead_to_booking_rate: null,
  ...over,
})
const totals = (over: Record<string, unknown> = {}, response: Record<string, unknown> = {}) => ({
  ...funnel(over),
  first_response: {
    responded: 0,
    median_hours: null,
    average_hours: null,
    within_hour: 0,
    within_hour_rate: null,
    ...response,
  },
})
const overview = (p: Period, current = totals(), previous = totals()) => ({
  date_from: p.from,
  date_to: p.to,
  timezone: 'Asia/Kolkata',
  current,
  previous_from: '2026-05-01',
  previous_to: p.from,
  previous,
})
const BUSY = totals(
  {
    leads: 1240,
    contacted: 900,
    qualified: 310,
    site_visits: 96,
    opportunities: 30,
    bookings: 12,
    spend: '450000.00',
    cost_per_lead: '362.90',
    cost_per_qualified_lead: '1451.61',
    cost_per_booking: '37500.00',
    lead_to_booking_rate: '0.0097',
  },
  { responded: 1000, median_hours: '1.50', within_hour: 521, within_hour_rate: '0.4200' },
)
const BEFORE = totals(
  { leads: 1000, qualified: 310, bookings: 0, spend: '300000.00', lead_to_booking_rate: '0.0050' },
  { median_hours: '2.10' },
)
const row = (key: string | null, label: string, over: Record<string, unknown> = {}) => ({
  ...funnel(over),
  key,
  label,
})
const sources = (p: Period, rows: unknown[]) => ({
  date_from: p.from,
  date_to: p.to,
  timezone: 'Asia/Kolkata',
  attribution: 'first',
  group_by: 'source',
  rows,
  total: funnel({ leads: 1240 }),
  folded: 0,
})
const trend = { points: [] }
const campaignRow = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  name: 'Diwali ads',
  kind: 'acquisition',
  status: 'running',
  people_basis: 'tracking_name',
  people: 84,
  qualified: 20,
  site_visits: 9,
  converted: 4,
  booked: 2,
  spend: '120000.00',
  spend_basis: 'tracked',
  cost_per_qualified_lead: '6000.00',
  cost_per_booking: '60000.00',
  ...over,
})

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
function routes(p: Period, over: Routes = {}): Routes {
  return {
    [PROJECTS]: {
      body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
    },
    [`${P}/overview${q(p)}`]: { body: overview(p, BUSY, BEFORE) },
    [`${P}/sources${q(p, '&attribution=first&group_by=source')}`]: {
      body: sources(p, [row('s1', 'Google Ads', { leads: 1000, spend: '450000.00' })]),
    },
    [`${P}/trend${q(p, '&interval=week')}`]: { body: trend },
    [`${P}/campaigns?limit=100&offset=0`]: {
      body: {
        items: [
          campaignRow(),
          campaignRow({
            id: 'c2',
            name: 'Weekend visit',
            kind: 'engagement',
            status: 'draft',
            people_basis: 'not_started',
            people: 0,
            spend: null,
            spend_basis: null,
            cost_per_qualified_lead: null,
            cost_per_booking: null,
          }),
        ],
        total: 2,
        limit: 100,
        offset: 0,
      },
    },
    ...over,
  }
}

const requested = (calls: Call[], part: string) => calls.some((c) => c.url.includes(part))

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
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['marketing:view', 'sales:view'],
    },
    'test-access-token',
    900,
  )
})

describe('Campaign analytics', () => {
  it('shows the key figures for the last 90 days, formatted, with the change since before', async () => {
    const p = presetPeriod('90d')
    mockApi(routes(p))
    renderAt('/campaign/analytics')
    expect(await screen.findByRole('heading', { level: 1, name: 'Analytics' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analytics' })).toHaveAttribute(
      'href',
      '/crm/campaign/analytics',
    )
    const tiles = await screen.findByRole('region', { name: 'Key figures' })
    const tile = (label: string) => within(tiles).getByText(label).parentElement as HTMLElement
    expect(within(tile('Leads')).getByText('1,240')).toBeInTheDocument()
    expect(within(tile('Leads')).getByText('+24% vs previous period')).toBeInTheDocument()
    expect(within(tile('Qualified')).getByText('Same as previous period')).toBeInTheDocument()
    expect(within(tile('Bookings')).getByText('None in previous period')).toBeInTheDocument()
    expect(within(tile('Spend')).getByText('₹4.5 L')).toBeInTheDocument()
    expect(within(tile('Spend')).getByText('+50% vs previous period')).toBeInTheDocument()
    expect(within(tile('Cost per lead')).getByText('₹363')).toBeInTheDocument()
    expect(within(tile('Cost per booking')).getByText('₹37,500')).toBeInTheDocument()
    expect(within(tile('Lead to booking')).getByText('0.97%')).toBeInTheDocument()
    expect(
      within(tile('Lead to booking')).getByText('+0.5 pts vs previous period'),
    ).toBeInTheDocument()
    const response = tile('First response (median)')
    expect(within(response).getByText('1.5 h')).toBeInTheDocument()
    expect(within(response).getByText('42% within 1 hour · was 2.1 h')).toBeInTheDocument()
    // The funnel shows each step's share of the step before.
    const steps = screen.getByRole('list', { name: 'Funnel' })
    expect(within(steps).getByText('34.4% of contacted')).toBeInTheDocument()
    expect(within(steps).getByRole('img', { name: 'Bookings: 12' })).toBeInTheDocument()
  })

  it('asks again with attribution=last when last touch is picked', async () => {
    const p = presetPeriod('90d')
    const last = `${P}/sources${q(p, '&attribution=last&group_by=source')}`
    const { calls } = mockApi(
      routes(p, {
        [last]: { body: sources(p, [row('s2', 'Walk-in', { leads: 700 })]) },
      }),
    )
    renderAt('/campaign/analytics')
    const table = await screen.findByRole('region', { name: 'Where leads come from' })
    expect(await within(table).findByText('Google Ads')).toBeInTheDocument()
    expect(within(table).getByText(/First touch credits each lead/)).toBeInTheDocument()
    fireEvent.click(within(table).getByRole('button', { name: 'Last touch' }))
    expect(await within(table).findByText('Walk-in')).toBeInTheDocument()
    expect(requested(calls, 'attribution=last&group_by=source')).toBe(true)
    expect(within(table).queryByText('Google Ads')).not.toBeInTheDocument()
  })

  it('loads every section again for a new period', async () => {
    const p90 = presetPeriod('90d')
    const p30 = presetPeriod('30d')
    const { calls } = mockApi({
      ...routes(p90),
      ...routes(p30, {
        [`${P}/overview${q(p30)}`]: { body: overview(p30, totals({ leads: 7 })) },
      }),
    })
    renderAt('/campaign/analytics')
    const tiles = await screen.findByRole('region', { name: 'Key figures' })
    expect(within(tiles).getByText('1,240')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Last 30 days' }))
    await waitFor(() => expect(within(tiles).getByText('7')).toBeInTheDocument())
    expect(requested(calls, `/overview${q(p30)}`)).toBe(true)
    expect(requested(calls, `/sources${q(p30)}`)).toBe(true)
    expect(requested(calls, `/trend${q(p30)}`)).toBe(true)
  })

  it('takes a custom period and refuses one that ends before it starts', async () => {
    const p90 = presetPeriod('90d')
    const custom = { from: '2026-10-01', to: '2026-11-01' }
    const { calls } = mockApi({ ...routes(p90), ...routes(custom) })
    renderAt('/campaign/analytics')
    await screen.findByRole('region', { name: 'Key figures' })
    fireEvent.click(screen.getByRole('button', { name: 'Custom' }))
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2000-01-31' } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The end date is before the start date.',
    )
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-10-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-10-31' } })
    // The last day picked is included: the request ends the day after it.
    await waitFor(() => expect(requested(calls, `/overview${q(custom)}`)).toBe(true))
    expect(requested(calls, 'to=2000-02-01')).toBe(false)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('links each campaign to its page and says which have not started', async () => {
    mockApi(routes(presetPeriod('90d')))
    renderAt('/campaign/analytics')
    const table = await screen.findByRole('region', { name: 'Campaigns' })
    expect(await within(table).findByRole('link', { name: 'Diwali ads' })).toHaveAttribute(
      'href',
      '/crm/campaign/campaigns/c1',
    )
    expect(within(table).getByRole('link', { name: 'Weekend visit' })).toHaveAttribute(
      'href',
      '/crm/campaign/campaigns/c2',
    )
    expect(within(table).getByText('Not started')).toBeInTheDocument()
    expect(within(table).getByText('₹60,000')).toBeInTheDocument()
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/campaign/analytics')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('says so when nothing happened in the period', async () => {
    const p = presetPeriod('90d')
    mockApi(routes(p, { [`${P}/overview${q(p)}`]: { body: overview(p) } }))
    renderAt('/campaign/analytics')
    expect(await screen.findByText('Nothing in this period')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Key figures' })).not.toBeInTheDocument()
    // Campaigns are over their whole life, so they still show.
    expect(await screen.findByRole('link', { name: 'Diwali ads' })).toBeInTheDocument()
  })
})

describe('Revenue, rates and linear attribution', () => {
  const RICH = {
    ...BUSY,
    revenue: '24000000.00',
    roas: '53.3333',
    contact_rate: '0.7258',
    qualification_rate: '0.2500',
    visits: { planned: 120, no_shows: 24, no_show_rate: '0.2000' },
  }
  const RICH_BEFORE = {
    ...BEFORE,
    revenue: '12000000.00',
    roas: '40.0000',
    contact_rate: '0.7000',
    qualification_rate: '0.3100',
    visits: { planned: 50, no_shows: 5, no_show_rate: '0.1000' },
  }

  it('shows revenue, ROAS, contact, qualification and no-show rates', async () => {
    const p = presetPeriod('90d')
    mockApi(routes(p, { [`${P}/overview${q(p)}`]: { body: overview(p, RICH, RICH_BEFORE) } }))
    renderAt('/campaign/analytics')
    const tiles = await screen.findByRole('region', { name: 'Key figures' })
    const tile = (label: string) => within(tiles).getByText(label).parentElement as HTMLElement
    expect(within(tile('Revenue')).getByText('₹2.40 Cr')).toBeInTheDocument()
    expect(within(tile('Revenue')).getByText('+100% vs previous period')).toBeInTheDocument()
    expect(within(tile('ROAS')).getByText('53.33×')).toBeInTheDocument()
    expect(within(tile('Contact rate')).getByText('72.6%')).toBeInTheDocument()
    expect(
      within(tile('Contact rate')).getByText('+2.6 pts vs previous period'),
    ).toBeInTheDocument()
    expect(within(tile('Qualification rate')).getByText('25%')).toBeInTheDocument()
    expect(
      within(tile('Qualification rate')).getByText('−6 pts vs previous period'),
    ).toBeInTheDocument()
    expect(within(tile('No-show rate')).getByText('20%')).toBeInTheDocument()
    expect(
      within(tile('No-show rate')).getByText('24 of 120 visits · +10 pts vs previous period'),
    ).toBeInTheDocument()
  })

  it('asks for linear attribution and shows its fractional counts', async () => {
    const p = presetPeriod('90d')
    const linear = `${P}/sources${q(p, '&attribution=linear&group_by=source')}`
    const { calls } = mockApi(
      routes(p, {
        [linear]: { body: sources(p, [row('s3', 'Housing portal', { leads: 12.5 })]) },
      }),
    )
    renderAt('/campaign/analytics')
    const table = await screen.findByRole('region', { name: 'Where leads come from' })
    expect(await within(table).findByText('Google Ads')).toBeInTheDocument()
    fireEvent.click(within(table).getByRole('button', { name: 'Linear' }))
    expect(await within(table).findByText('Housing portal')).toBeInTheDocument()
    expect(within(table).getByText('12.5')).toBeInTheDocument()
    expect(requested(calls, 'attribution=linear&group_by=source')).toBe(true)
  })

  it('shows each campaign’s revenue, ROAS, messages and response rate', async () => {
    const p = presetPeriod('90d')
    mockApi(
      routes(p, {
        [`${P}/campaigns?limit=100&offset=0`]: {
          body: {
            items: [
              campaignRow({
                revenue: '9000000.00',
                roas: '75.0000',
                sent: 1500,
                delivered: 1420,
                responded: 71,
                response_rate: '0.0500',
              }),
            ],
            total: 1,
            limit: 100,
            offset: 0,
          },
        },
      }),
    )
    renderAt('/campaign/analytics')
    const table = await screen.findByRole('region', { name: 'Campaigns' })
    await within(table).findByRole('link', { name: 'Diwali ads' })
    for (const header of ['Revenue', 'ROAS', 'Sent', 'Delivered', 'Response rate'])
      expect(within(table).getByRole('separator', { name: `Resize ${header}` })).toBeInTheDocument()
    expect(within(table).getByText('₹90.0 L')).toBeInTheDocument()
    expect(within(table).getByText('75×')).toBeInTheDocument()
    expect(within(table).getByText('1,500')).toBeInTheDocument()
    expect(within(table).getByText('1,420')).toBeInTheDocument()
    expect(within(table).getByText('5%')).toBeInTheDocument()
  })
})
