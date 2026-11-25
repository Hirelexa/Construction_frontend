import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi } from '../../../test/mockApi'
import { lastSixMonths, rangeDates } from './api'

const M = '/projects/pid/marketing'
const PROJECTS = '/projects?limit=100&offset=0'

const metrics = (over: Record<string, unknown> = {}) => ({
  leads: 0,
  junk_leads: 0,
  qualified_leads: 0,
  site_visit_leads: 0,
  converted_leads: 0,
  booked_leads: 0,
  spend: '0.00',
  cost_per_lead: null,
  cost_per_qualified_lead: null,
  cost_per_site_visit: null,
  cost_per_booking: null,
  visit_rate: null,
  ...over,
})
const channelRow = (key: string, label: string, over: Record<string, unknown> = {}) => ({
  ...metrics(),
  key,
  label,
  kind: 'digital',
  state: 'Connected',
  is_active: true,
  low_volume: false,
  no_leads_yet: false,
  ...over,
})

const GOOGLE = {
  leads: 12,
  junk_leads: 2,
  qualified_leads: 8,
  site_visit_leads: 3,
  booked_leads: 2,
  spend: '30000.00',
  cost_per_lead: '2500.00',
  cost_per_booking: '15000.00',
  visit_rate: '0.2500',
}
const summary = (rows: unknown[], extra: Record<string, unknown> = {}) => ({
  date_from: '2026-11-01',
  date_to: '2026-11-26',
  rows,
  total: metrics(GOOGLE),
  ranking: [],
  best: null,
  worst: null,
  ...extra,
})

const search = (range: 'month' | 'quarter', rest: string) => {
  const { from, to } = rangeDates(range)
  return `${M}/summary?from=${from}&to=${to}${rest}&source_id=g1`
}
const months = lastSixMonths()
const monthSearch = () =>
  `${M}/summary?from=${months[0]}-01&to=${rangeDates('month').to}&group_by=month&source_id=g1`

const spendEntry = {
  id: 'e1',
  source_id: 'g1',
  source_name: 'Google Ads',
  spend_date: '2026-11-18',
  campaign: 'Search',
  amount: '20000.00',
  origin: 'manual',
  note: 'November burst',
  created_by_label: 'Praveena K',
  voided_at: null,
  void_reason: null,
  version: 1,
  attachment_count: 0,
}

function routes(range: 'month' | 'quarter' = 'month') {
  const { from, to } = rangeDates(range)
  return {
    [PROJECTS]: {
      body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
    },
    [search(range, '&compare=previous')]: {
      body: summary([channelRow('g1', 'Google Ads', GOOGLE), channelRow('h1', 'Hoarding')], {
        total: metrics(GOOGLE),
        previous: metrics({ leads: 9, spend: '24000.00', booked_leads: 1 }),
      }),
    },
    [search(range, '&group_by=campaign')]: {
      body: summary([
        {
          ...channelRow('search', 'Search', {
            leads: 10,
            spend: '25000.00',
            cost_per_lead: '2500.00',
          }),
        },
        { ...channelRow('', 'No campaign', { leads: 2 }), key: null },
      ]),
    },
    [monthSearch()]: {
      body: summary([
        channelRow(months[5], months[5], { leads: 12, spend: '30000.00' }),
        channelRow(months[4], months[4], { leads: 6 }),
      ]),
    },
    [`${M}/spend?from=${from}&to=${to}&source_id=g1&limit=10`]: {
      body: { items: [spendEntry], next_cursor: null, total_amount: '20000.00', entry_count: 1 },
    },
  }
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
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['marketing:view', 'marketing:spend'],
    },
    'test-access-token',
    900,
  )
})

describe('Channel page', () => {
  it('opens from a channel card on the Marketing page', async () => {
    const { from, to } = rangeDates('month')
    mockApi({
      ...routes(),
      [`${M}/summary?from=${from}&to=${to}`]: {
        body: summary([channelRow('g1', 'Google Ads', GOOGLE)]),
      },
      [`${M}/spend?from=${from}&to=${to}&limit=10`]: {
        body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
      },
    })
    renderAt('/marketing')
    const channels = await screen.findByRole('region', { name: 'Channels' })
    // The old "All channels" summary card is gone: only real channels are listed.
    expect(within(channels).queryByText('All channels')).not.toBeInTheDocument()
    fireEvent.click(within(channels).getByRole('link', { name: 'Google Ads' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Google Ads' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/marketing/channels/g1')
  })

  it("shows the channel's numbers, funnel, campaigns, months and spend", async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Google Ads' })).toBeInTheDocument()

    const numbers = screen.getByRole('region', { name: 'Numbers' })
    expect(within(numbers).getByText('12')).toBeInTheDocument() // leads
    expect(within(numbers).getByText('₹30,000')).toBeInTheDocument()
    expect(within(numbers).getByText('₹2,500')).toBeInTheDocument() // per lead
    expect(within(numbers).getByText('₹15,000')).toBeInTheDocument() // per booking
    expect(within(numbers).getByText('25%')).toBeInTheDocument() // visit rate
    expect(within(numbers).getByText('+3 vs last month')).toBeInTheDocument()
    expect(within(numbers).getByText('+₹6,000 vs last month')).toBeInTheDocument()

    const funnel = screen.getByRole('list', { name: 'Funnel' })
    expect(within(funnel).getByText('Qualified')).toBeInTheDocument()
    expect(within(funnel).getByText('67% of leads')).toBeInTheDocument() // 8 of 12
    expect(screen.getByText('2 leads were marked junk or invalid.')).toBeInTheDocument()

    expect(screen.getByRole('list', { name: 'Last six months' })).toBeInTheDocument()
    const campaigns = screen.getByRole('table')
    expect(within(campaigns).getByText('Search')).toBeInTheDocument()
    expect(within(campaigns).getByText('No campaign')).toBeInTheDocument()

    expect(await screen.findByText('November burst')).toBeInTheDocument()
    expect(screen.getByText('₹20,000')).toBeInTheDocument()
    expect(await screen.findByText('No leads from this channel yet.')).toBeInTheDocument()
  })

  it('uses the quarter when the link asks for it, and goes back with the same period', async () => {
    const { calls } = mockApi(routes('quarter'))
    renderAt('/marketing/channels/g1?range=quarter')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    expect(calls.some((c) => c.url.endsWith(search('quarter', '&compare=previous')))).toBe(true)
    expect(screen.getByRole('link', { name: /All channels/ })).toHaveAttribute(
      'href',
      '/marketing?range=quarter',
    )
    expect(screen.getByText('+3 vs last quarter')).toBeInTheDocument()
  })

  it('lists channel partners as their own group, not under physical marketing', async () => {
    const { from, to } = rangeDates('month')
    mockApi({
      ...routes(),
      [`${M}/summary?from=${from}&to=${to}`]: {
        body: summary([
          channelRow('h1', 'Hoardings', { kind: 'offline', state: 'Manual', leads: 4 }),
          channelRow('p1', 'Channel partners', { kind: 'offline', state: 'Manual', leads: 7 }),
          channelRow('g1', 'Google Ads', GOOGLE),
        ]),
      },
      [`${M}/spend?from=${from}&to=${to}&limit=10`]: {
        body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
      },
    })
    renderAt('/marketing')
    const physical = await screen.findByRole('region', { name: 'Physical marketing' })
    expect(within(physical).getByText('Hoardings')).toBeInTheDocument()
    expect(within(physical).queryByText('Channel partners')).not.toBeInTheDocument()
    const partners = screen.getByRole('region', { name: 'Channel partners' })
    expect(within(partners).getByRole('link', { name: 'Channel partners' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: 'Digital marketing' })).getByText('Google Ads'),
    ).toBeInTheDocument()
  })

  it('keeps the period in the address when it is changed', async () => {
    mockApi({ ...routes(), ...routes('quarter') })
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    fireEvent.click(screen.getByText('Quarter', { exact: true }))
    await waitFor(() => expect(window.location.search).toBe('?range=quarter'))
  })

  it('says so when the channel does not exist in this project', async () => {
    mockApi({
      ...routes(),
      [search('month', '&compare=previous')]: { body: summary([channelRow('h1', 'Hoarding')]) },
    })
    renderAt('/marketing/channels/g1')
    expect(await screen.findByText('Channel not found')).toBeInTheDocument()
  })

  it('adds spend with this channel already chosen', async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    fireEvent.click(screen.getByRole('button', { name: /Add spend/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Add spend' })
    expect(within(drawer).getByLabelText('Channel')).toHaveValue('g1')
  })

  it('does not let someone without the permission add spend', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Viewer',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['marketing:view'],
      },
      'test-access-token',
      900,
    )
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    expect(screen.getByRole('button', { name: /Add spend/ })).toBeDisabled()
  })
})
