import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { periodLabel, rangeDates } from './api'

const M = '/projects/pid/marketing'
const PROJECTS = '/projects?limit=100&offset=0'
const { from, to } = rangeDates('month')
const RANGE = `from=${from}&to=${to}`

const metrics = {
  junk_leads: 0,
  qualified_leads: 0,
  converted_leads: 0,
  cost_per_qualified_lead: null,
  cost_per_site_visit: null,
}
const row = (over: Record<string, unknown>) => ({
  ...metrics,
  kind: 'digital',
  is_active: true,
  low_volume: false,
  no_leads_yet: false,
  site_visit_leads: 0,
  booked_leads: 0,
  cost_per_booking: null,
  visit_rate: null,
  ...over,
})
const SUMMARY = {
  date_from: from,
  date_to: to,
  rows: [
    row({
      key: 'g1',
      label: 'Google Ads',
      state: 'Connected',
      leads: 12,
      spend: '30000.00',
      cost_per_lead: '2500.00',
      booked_leads: 2,
      site_visit_leads: 3,
      cost_per_booking: '15000.00',
      visit_rate: '0.2500',
    }),
    row({
      key: 'h1',
      label: 'Hoarding',
      kind: 'offline',
      state: 'Manual',
      leads: 0,
      spend: '5000.00',
      cost_per_lead: null,
      no_leads_yet: true,
      low_volume: true,
    }),
    row({
      key: 'a1',
      label: 'AI calling',
      kind: 'built_in',
      state: 'Built in',
      leads: 6,
      spend: '0.00',
      cost_per_lead: null,
    }),
    row({
      key: 'y1',
      label: 'YouTube ads',
      state: 'Not connected',
      leads: 0,
      spend: '0.00',
      cost_per_lead: null,
      low_volume: true,
    }),
  ],
  total: {
    ...metrics,
    leads: 18,
    site_visit_leads: 3,
    booked_leads: 2,
    spend: '35000.00',
    cost_per_lead: '1944.44',
    cost_per_booking: '17500.00',
    visit_rate: '0.1667',
  },
  ranking: ['g1', 'h1'],
  best: 'g1',
  worst: 'h1',
}
const entry = (over: Record<string, unknown>) => ({
  source_id: 'g1',
  source_name: 'Google Ads',
  campaign: 'Search',
  origin: 'manual',
  note: null,
  created_by_label: 'Praveena K',
  voided_at: null,
  void_reason: null,
  version: 1,
  attachment_count: 0,
  ...over,
})
const PAGE = {
  items: [
    entry({
      id: 'e1',
      spend_date: '2026-11-18',
      amount: '20000.00',
      attachment_count: 1,
      origin: 'invoice',
    }),
    entry({
      id: 'e2',
      spend_date: '2026-11-10',
      amount: '9999.00',
      voided_at: '2026-11-11T05:00:00Z',
      void_reason: 'Typed the wrong amount',
    }),
  ],
  next_cursor: null,
  total_amount: '20000.00',
  entry_count: 1,
}

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [`${M}/summary?${RANGE}`]: { body: SUMMARY },
  [`${M}/spend?${RANGE}&limit=10`]: { body: PAGE },
  ...over,
})

const calls = (all: Call[], suffix: string, method = 'POST') =>
  all.filter((c) => c.url.includes(suffix) && (c.init.method ?? 'GET') === method)

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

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

beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(['marketing:view', 'marketing:spend'])
})

describe('Marketing page', () => {
  it('shows a card per channel with the server numbers, and never hides spend with no leads', async () => {
    mockApi(routes())
    renderAt('/marketing')
    const channels = await screen.findByRole('region', { name: 'Channels' })
    expect(within(channels).getByText('Google Ads')).toBeInTheDocument()
    expect(within(channels).getByText('₹30,000')).toBeInTheDocument()
    // Each card shows three things: what was spent, the leads it generated and the bookings made.
    expect(within(channels).getAllByText('Spend').length).toBeGreaterThan(0)
    expect(within(channels).getAllByText('Leads generated').length).toBeGreaterThan(0)
    expect(within(channels).getAllByText('Bookings made').length).toBeGreaterThan(0)
    expect(within(channels).queryByText('Per lead')).not.toBeInTheDocument()
    expect(within(channels).getByText('No leads yet')).toBeInTheDocument() // Hoarding
    expect(within(channels).queryByText('YouTube ads')).not.toBeInTheDocument() // not connected, no data
    expect(screen.getByText(/Google Ads is the best paid source this month/)).toBeInTheDocument()
    expect(screen.getByText(/Hoarding has spent ₹5,000 with no bookings yet/)).toBeInTheDocument()
  })

  it('lists the spend log with the total of the entries that count, and marks voided ones', async () => {
    mockApi(routes())
    renderAt('/marketing')
    expect(await screen.findByText('1 entries · ₹20,000')).toBeInTheDocument()
    expect(screen.getByText('Voided: Typed the wrong amount')).toBeInTheDocument()
    expect(screen.getAllByText('Voided').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Void' })).toHaveLength(1) // not on the voided one
  })

  it('does not offer operational Add spend from the Marketing page (Finance owns spend entry)', async () => {
    mockApi(routes())
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
  })

  it('voids an entry with a reason, then reloads', async () => {
    const { calls: all } = mockApi(routes({ [`${M}/spend/e1/void`]: { body: { id: 'e1' } } }))
    renderAt('/marketing')
    fireEvent.click(await screen.findByRole('button', { name: 'Void' }))
    const dialog = await screen.findByRole('dialog', { name: 'Void this spend entry' })
    const confirm = within(dialog).getByRole('button', { name: 'Void entry' })
    expect(confirm).toBeDisabled() // a reason is required
    fireEvent.change(within(dialog).getByPlaceholderText(/wrong amount/), {
      target: { value: 'Entered twice' },
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(calls(all, '/spend/e1/void')).toHaveLength(1))
    expect(bodyOf(calls(all, '/spend/e1/void')[0])).toEqual({ reason: 'Entered twice' })
    await waitFor(() => expect(calls(all, '/summary', 'GET').length).toBeGreaterThan(1))
  })

  it('shows more entries with the cursor the server gave', async () => {
    mockApi(
      routes({
        [`${M}/spend?${RANGE}&cursor=c1&limit=10`]: {
          body: {
            ...PAGE,
            items: [
              entry({ id: 'e3', spend_date: '2026-11-02', amount: '1.00', campaign: 'Older' }),
            ],
            next_cursor: null,
          },
        },
        [`${M}/spend?${RANGE}&limit=10`]: { body: { ...PAGE, next_cursor: 'c1' } },
      }),
    )
    renderAt('/marketing')
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }))
    expect(await screen.findByText(/Older/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument()
  })

  it('filters the log by channel', async () => {
    const { calls: all } = mockApi(
      routes({
        [`${M}/spend?${RANGE}&source_id=g1&limit=10`]: { body: { ...PAGE, items: [] } },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' }) // the log's chips come with the summary
    // The log's chips come before the sample-leads chips on the page.
    fireEvent.click(screen.getAllByRole('button', { name: 'Google Ads' })[0])
    expect(
      await screen.findByText('No spend in this range.', {}, { timeout: 4000 }),
    ).toBeInTheDocument()
    expect(all.some((c) => c.url.includes('source_id=g1'))).toBe(true)
  })

  it('exports the filtered log as a file', async () => {
    const created = vi.fn(() => 'blob:csv')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: created, revokeObjectURL: vi.fn() }))
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const { calls: all } = mockApi(routes({ [`${M}/spend/export?${RANGE}`]: { body: {} } }))
    renderAt('/marketing')
    fireEvent.click(await screen.findByRole('button', { name: 'Export spend' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(created).toHaveBeenCalled()
    expect(all.some((c) => c.url.endsWith(`/spend/export?${RANGE}`))).toBe(true)
    click.mockRestore()
  })

  it('offers no changes without the spend permission', async () => {
    signInWith(['marketing:view'])
    mockApi(routes())
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Void' })).not.toBeInTheDocument()
  })

  it('has no shared Assets button: assets belong to each channel', async () => {
    mockApi(routes())
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('button', { name: /Bulk send/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Assets' })).not.toBeInTheDocument()
  })

  it('connects digital channels individually and displays the generated key once', async () => {
    signInWith(['marketing:view', 'marketing:spend', 'marketing:connect'])
    const { calls: all } = mockApi(
      routes({
        '/projects/pid/lead-sources/y1/intake-keys': {
          body: {
            id: 'key-1',
            name: 'YouTube web form',
            key_prefix: 'intake_',
            key: 'secret-intake-key',
          },
        },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    // There is no shared Connect channel button: each card that can be connected has its own.
    expect(screen.queryByRole('button', { name: 'Connect channel' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))

    const dialog = await screen.findByRole('dialog', { name: 'Connect lead channels' })
    // The window is for this one channel only.
    expect(within(dialog).getByText('YouTube ads')).toBeInTheDocument()
    expect(within(dialog).queryByText('Google Ads')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Intake key name for YouTube ads'), {
      target: { value: 'YouTube web form' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create intake key' }))

    expect(await screen.findByText('secret-intake-key')).toBeInTheDocument()
    expect(screen.getByText('/api/v1/intake/leads')).toBeInTheDocument()
    const createCall = calls(all, '/projects/pid/lead-sources/y1/intake-keys')[0]
    expect(bodyOf(createCall)).toEqual({ name: 'YouTube web form' })
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Connect lead channels' })).getByTitle('Close'),
    )
    expect(screen.queryByText('secret-intake-key')).not.toBeInTheDocument()
  })

  it('has a Connect button only on a digital channel that is not connected yet', async () => {
    signInWith(['marketing:view', 'marketing:connect'])
    mockApi(routes())
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.getAllByRole('button', { name: 'Connect' })).toHaveLength(1) // YouTube ads
    expect(screen.queryByRole('button', { name: 'Add channel partner' })).not.toBeInTheDocument()
  })

  it('keeps partners on their own tab: no partner section or button among the channels', async () => {
    signInWith(['marketing:view', 'partners:view', 'partners:manage'])
    mockApi(routes())
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('region', { name: 'Channel partners' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add channel partner' })).not.toBeInTheDocument()
    const areas = screen.getByRole('navigation', { name: 'Marketing areas' })
    expect(within(areas).getByRole('link', { name: 'Channel partners' })).toHaveAttribute(
      'href',
      '/crm/marketing/partners',
    )
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/marketing')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('shows the server message when loading fails', async () => {
    mockApi(
      routes({
        [`${M}/summary?${RANGE}`]: {
          status: 403,
          body: apiError('forbidden', 'You do not have permission to do this.'),
        },
      }),
    )
    renderAt('/marketing')
    expect(await screen.findByText('You do not have permission to do this.')).toBeInTheDocument()
  })

  it('draws a bar per source with a plain sentence, and the buttons change what the bars show', async () => {
    mockApi(routes())
    renderAt('/marketing')
    expect(
      await screen.findByText('Google Ads brings the most leads: 12 of 18.'),
    ).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Source results' })
    const bars = () =>
      within(screen.getByRole('list', { name: 'Source results' }))
        .getAllByRole('img')
        .map((bar) => bar.getAttribute('aria-label'))
    const show = (name: string) =>
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Show' })).getByRole('button', { name }),
      )

    expect(screen.getByText('Google Ads brings the most leads: 12 of 18.')).toBeInTheDocument()
    expect(bars()).toEqual(['Google Ads: 12', 'AI calling: 6'])
    expect(within(list).getByText('Best')).toBeInTheDocument()
    expect(screen.getByText('Nothing to show here for: Hoarding.')).toBeInTheDocument()

    show('Spend')
    expect(
      screen.getByText('Most of the money goes to Google Ads: ₹30,000 of ₹35,000.'),
    ).toBeInTheDocument()
    expect(bars()).toEqual(['Google Ads: ₹30,000', 'Hoarding: ₹5,000'])

    show('Cost per lead')
    expect(screen.getByText('Google Ads costs ₹2,500 a lead.')).toBeInTheDocument()
    expect(bars()).toEqual(['Google Ads: ₹2,500'])

    show('Bookings')
    expect(screen.getByText('Google Ads is the only source with bookings: 2.')).toBeInTheDocument()
    show('Site visits')
    expect(
      screen.getByText('Google Ads is the only source with site visits: 3.'),
    ).toBeInTheDocument()
    // The old bubble chart is gone.
    expect(screen.queryByText(/Cheap and converting/)).not.toBeInTheDocument()
  })

  it('shows this month, says so, and changes the period with the date filter', async () => {
    const last12 = rangeDates('year')
    const year = new URLSearchParams(last12).toString()
    const { calls: all } = mockApi(
      routes({
        [`${M}/summary?${year}`]: {
          body: { ...SUMMARY, date_from: last12.from, date_to: last12.to },
        },
        [`${M}/spend?${year}&limit=10`]: { body: PAGE },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.getByText(/^This month · /)).toBeInTheDocument()
    expect(screen.getByText(/^Counting leads added /)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Choose date range' }))
    fireEvent.click(screen.getByRole('button', { name: 'Last 12 months' }))
    expect(await screen.findByText(/^Last 12 months · /)).toBeInTheDocument()
    expect(calls(all, `/summary?${year}`, 'GET')).toHaveLength(1)
    // In the address, so a reload and the channel pages keep it.
    expect(window.location.search).toBe('?range=year')
    expect(screen.getByRole('link', { name: 'Google Ads' })).toHaveAttribute(
      'href',
      '/crm/marketing/channels/g1?range=year',
    )
  })

  it('writes both years when a period crosses the new year', () => {
    const last12 = rangeDates('year', new Date(2026, 11, 15))
    expect(last12).toEqual({ from: '2025-12-16', to: '2026-12-16' })
    expect(periodLabel(last12)).toBe('16 Dec 2025 – 15 Dec 2026')
    expect(periodLabel({ from: '2026-12-01', to: '2026-12-16' })).toBe('1 Dec – 15 Dec 2026')
  })

  it('counts leads with no channel on their own, never as digital marketing', async () => {
    signInWith(['marketing:view', 'marketing:spend', 'marketing:connect'])
    const source = (key: string | null, label: string, over: Record<string, unknown>) =>
      row({ key, label, state: 'Not connected', spend: '0.00', cost_per_lead: null, ...over })
    mockApi(
      routes({
        [`${M}/summary?${RANGE}`]: {
          body: {
            ...SUMMARY,
            rows: [
              source('w1', 'Walk-in & referral', { kind: 'offline', state: 'Manual', leads: 4 }),
              source('g1', 'Google Ads', { leads: 1 }),
              source('n1', '99acres', { leads: 1 }),
              source('b1', 'Bulk Data Upload', { leads: 20 }),
              source(null, 'Unattributed', { kind: null, state: null, is_active: null, leads: 1 }),
            ],
            ranking: [],
            best: null,
            worst: null,
          },
        },
      }),
    )
    renderAt('/marketing')
    const group = async (name: string) => within(await screen.findByRole('region', { name }))
    expect((await group('Physical marketing')).getByText('1 source · 4 leads')).toBeInTheDocument()
    expect((await group('Digital marketing')).getByText('2 sources · 2 leads')).toBeInTheDocument()
    const unknown = await group('Channel not recorded')
    expect(unknown.getByText('21 leads')).toBeInTheDocument()
    expect(unknown.getByRole('link', { name: 'Bulk Data Upload' })).toBeInTheDocument()
    // It is not a channel, so there is nothing to connect.
    expect(unknown.queryByRole('button', { name: /Connect/ })).not.toBeInTheDocument()
    expect(unknown.queryByText('Not connected')).not.toBeInTheDocument()
    // And it cannot be the best source.
    expect(
      screen.getByText('Walk-in & referral brings the most leads: 4 of 6.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Not compared here: 21 leads with no channel recorded.'),
    ).toBeInTheDocument()
  })

  it('does not show the file import source while it has no leads', async () => {
    signInWith(['marketing:view', 'marketing:connect'])
    mockApi(
      routes({
        [`${M}/summary?${RANGE}`]: {
          body: {
            ...SUMMARY,
            rows: [
              ...SUMMARY.rows,
              row({
                key: 'b1',
                label: 'Bulk Data Upload',
                state: 'Not connected',
                leads: 0,
                spend: '0.00',
                cost_per_lead: null,
              }),
            ],
          },
        },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByText('Bulk Data Upload')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Channel not recorded' })).not.toBeInTheDocument()
  })

  it('still honours a period carried by a link, and passes it on to the channel pages', async () => {
    const custom = { from: '2026-11-05', to: '2026-11-16' }
    const customSummary = { ...SUMMARY, date_from: custom.from, date_to: custom.to }
    const { calls: all } = mockApi(
      routes({
        [`${M}/summary?from=${custom.from}&to=${custom.to}`]: { body: customSummary },
        [`${M}/spend?from=${custom.from}&to=${custom.to}&limit=10`]: { body: PAGE },
      }),
    )
    renderAt(`/marketing?from=${custom.from}&to=${custom.to}`)
    await screen.findByRole('region', { name: 'Channels' })
    expect(
      all.some((call) => call.url.endsWith(`${M}/summary?from=${custom.from}&to=${custom.to}`)),
    ).toBe(true)
    expect(screen.getByRole('link', { name: 'Google Ads' })).toHaveAttribute(
      'href',
      `/crm/marketing/channels/g1?from=${custom.from}&to=${custom.to}`,
    )
  })
})
