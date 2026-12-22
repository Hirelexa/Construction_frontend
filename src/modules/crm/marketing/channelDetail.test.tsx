import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { bodyOf, headerOf, mockApi } from '../../../test/mockApi'
import { rangeDates } from './api'
import { channelLeadColumns } from './channelLeadColumns'

const M = '/projects/pid/marketing'
const PROJECTS = '/projects?limit=20&offset=0'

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
  booking_value: '120000.00',
  roi: '3.0000',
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
const COLUMNS = [
  'Name',
  'Lead ID',
  'Email',
  'Country Code',
  'Phone Number',
  'Phone Number With Country Code',
  'Source',
  'Sub Source',
  'Campaign',
  'Lead Owner',
  'Status',
  'Stage',
  'Qualification Status',
  'Created Date',
  'Notes Count',
  'Duplicate Count',
  'Opportunities Count',
  'Labels',
  'Rating',
  'Assigned Date',
  'Latest Note',
  'Latest Note Date',
  'Latest Opportunity Created Date',
  'Latest Opportunity Owner',
  'Latest Opportunity Status',
  'Tasks',
  'Description',
  'Call Log',
  'Referral Name',
  'Lost Reason',
  'Latest Call Log Description',
  'Ad ID',
  'Ad Name',
  'Ad Set ID',
  'Ad Set Name',
  'Ad Campaign ID',
  'Ad Campaign Name',
  'Ad Form ID',
  'Ad Form Name',
  'Ad Click ID',
  'Ad Device',
  'Ad Medium',
  'Ad Keyword',
  'Ad Placement',
  'Activity Date & Time',
  'Site Visit Completed Count',
  'CP Accompanied Customer',
  'Age',
  'Annual Income',
  'Company',
  'Designation',
  'Actions',
]

const LEAD_A = '11111111-1111-4111-8111-111111111111'
const LEAD_B = '22222222-2222-4222-8222-222222222222'
const leadRow = (id: string, number: string, first: string, last: string, source: string) => ({
  id,
  lead_number: number,
  first_name: first,
  last_name: last,
  email: `${first.toLowerCase()}@example.com`,
  phone: '+919876543210',
  status: 'Not Contacted',
  qualification_status: 'Qualification Pending',
  rating: null,
  source_name: source,
  sub_source_name: null,
  campaign: 'Search',
  owner_id: null,
  owner_name: null,
  next_follow_up_at: null,
  site_visit_count: 1,
  labels: [],
  duplicate_count: 2,
  is_favourite: false,
  created_at: '2026-11-20T05:00:00Z',
  activity_at: '2026-11-20T05:00:00Z',
})
const LEADS = [
  leadRow(LEAD_A, 'LD-000001', 'Asha', 'Rao', 'Google Ads'),
  leadRow(LEAD_B, 'LD-000002', 'Ravi', 'Kumar', 'Hoardings'),
]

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
    [`${M}/spend?from=${from}&to=${to}&source_id=g1&limit=10`]: {
      body: { items: [spendEntry], next_cursor: null, total_amount: '20000.00', entry_count: 1 },
    },
    '/auth/me': { body: { id: 'me1', name: 'Praveena K' } },
    '/admin/users?limit=20&offset=0': { body: { items: [{ id: 'me1', name: 'Praveena K' }] } },
    '/projects/pid/leads?limit=20': { body: { items: LEADS, next_cursor: null } },
    '/projects/pid/leads?source_id=g1&limit=20': {
      body: { items: LEADS.slice(0, 1), next_cursor: null },
    },
    '/projects/pid/leads/stats?source_id=g1&group_by=status': { body: { total: 1 } },
    '/projects/pid/leads?source_id=ai1&limit=20': { body: { items: LEADS, next_cursor: null } },
    '/projects/pid/leads/stats?source_id=ai1&group_by=status': { body: { total: LEADS.length } },
    '/projects/pid/leads?source_id=h1&limit=20': {
      body: { items: LEADS.slice(1, 2), next_cursor: null },
    },
    '/projects/pid/leads/stats?source_id=h1&group_by=status': { body: { total: 1 } },
    '/projects/pid/opportunities?view=board': { body: { columns: [] } },
    '/projects/pid/opportunities?limit=20': { body: { items: [], next_cursor: null } },
    '/projects/pid/bookings?limit=20': { body: { items: [], next_cursor: null } },
  }
}

function aiChannelRoutes() {
  const { from, to } = rangeDates('month')
  const aiSummary = (rest: string) => search('month', rest).replace('source_id=g1', 'source_id=ai1')
  return {
    ...routes(),
    [aiSummary('&compare=previous')]: {
      body: summary([channelRow('ai1', 'AI calling', { leads: 3 })]),
    },
    [`${M}/spend?from=${from}&to=${to}&source_id=ai1&limit=10`]: {
      body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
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
  it('starts a consent-confirmed AI call for an existing project lead', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['marketing:view', 'marketing:spend', 'sales:view', 'sales:edit'],
      },
      'test-access-token',
      900,
    )
    const { calls } = mockApi({
      ...aiChannelRoutes(),
      [`/projects/pid/leads/${LEAD_A}/ai-calls`]: {
        status: 201,
        body: {
          id: '44444444-4444-4444-8444-444444444444',
          status: 'ringing',
          outcome: null,
          disposition: null,
          duration_seconds: null,
          summary: null,
          callback_at: null,
          site_visit_at: null,
          created_at: '2026-11-25T06:00:00Z',
        },
      },
    })
    renderAt('/marketing/channels/ai1')

    const button = await screen.findByRole('button', { name: 'AI call' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    const dialog = screen.getByRole('dialog', { name: 'Initiate AI calling' })
    fireEvent.click(
      within(dialog).getByLabelText('I confirm this lead has consented to an AI voice call.'),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save and start call' }))

    await screen.findByText('AI call started')
    const sent = calls.find((call) => call.url.endsWith(`/leads/${LEAD_A}/ai-calls`))
    expect(sent).toBeDefined()
    expect(bodyOf(sent!)).toEqual({ consent_confirmed: true })
    expect(headerOf(sent!, 'Idempotency-Key')).toMatch(/^[A-Za-z0-9._:-]{16,100}$/)
    expect(calls.some((call) => call.url.endsWith('/projects/pid/leads'))).toBe(false)
  })

  it('saves a new lead to the AI calling source before starting its call', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['marketing:view', 'marketing:spend', 'sales:view', 'sales:edit'],
      },
      'test-access-token',
      900,
    )
    const newLeadId = '55555555-5555-4555-8555-555555555555'
    const { calls } = mockApi({
      ...aiChannelRoutes(),
      '/lead-sources': {
        body: {
          items: [{ id: 'source-ai', name: 'AI calling', is_active: true, sub_sources: [] }],
        },
      },
      '/projects/pid/leads': {
        status: 201,
        body: { outcome: 'created', lead_id: newLeadId, lead_number: 'LD-000003' },
      },
      [`/projects/pid/leads/${newLeadId}/ai-calls`]: {
        status: 201,
        body: {
          id: '66666666-6666-4666-8666-666666666666',
          status: 'ringing',
          outcome: null,
          disposition: null,
          duration_seconds: null,
          summary: null,
          callback_at: null,
          site_visit_at: null,
          created_at: '2026-11-25T06:00:00Z',
        },
      },
    })
    renderAt('/marketing/channels/ai1')

    const launcher = await screen.findByRole('button', { name: 'AI call' })
    await waitFor(() => expect(launcher).toBeEnabled())
    fireEvent.click(launcher)
    const dialog = screen.getByRole('dialog', { name: 'Initiate AI calling' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'New lead' }))
    fireEvent.change(within(dialog).getByLabelText(/First name/), {
      target: { value: 'Maya' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Last name/), {
      target: { value: 'Rao' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Mobile \(India\)/), {
      target: { value: '9876543210' },
    })
    fireEvent.click(
      within(dialog).getByLabelText('I confirm this lead has consented to an AI voice call.'),
    )
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save and start call' }))

    await screen.findByText('AI call started')
    const create = calls.find((call) => call.url.endsWith('/projects/pid/leads'))
    const start = calls.find((call) => call.url.endsWith(`/leads/${newLeadId}/ai-calls`))
    expect(create).toBeDefined()
    expect(bodyOf(create!)).toMatchObject({
      source_id: 'source-ai',
      first_name: 'Maya',
      last_name: 'Rao',
      phone: '+919876543210',
    })
    expect(start).toBeDefined()
    expect(calls.findIndex((call) => call === create)).toBeLessThan(
      calls.findIndex((call) => call === start),
    )
  })

  describe('a file imported from a physical channel', () => {
    const IMPORT = '/projects/pid/leads/import?dry_run=false'
    const physical = (over: NonNullable<Parameters<typeof mockApi>[0]>) => {
      const { from, to } = rangeDates('month')
      return {
        ...routes(),
        [search('month', '&compare=previous').replace('source_id=g1', 'source_id=h1')]: {
          body: summary([channelRow('h1', 'Hoardings', { kind: 'offline', state: 'Manual' })]),
        },
        [`${M}/spend?from=${from}&to=${to}&source_id=h1&limit=10`]: {
          body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
        },
        ...over,
      }
    }
    async function importFile(path: string, csv: string) {
      renderAt(path)
      const add = await screen.findByRole('button', { name: /Add lead/ })
      // The leads have arrived, so the page is talking to the server and not to demo data.
      await screen.findByText('Ravi Kumar (2)')
      fireEvent.click(add)
      fireEvent.click(screen.getByRole('button', { name: 'Bulk import' }))
      fireEvent.change(screen.getByTestId('file-input'), {
        target: { files: [new File([csv], 'leads.csv', { type: 'text/csv' })] },
      })
      await screen.findByText(/rows ready to import/)
      fireEvent.click(screen.getByRole('button', { name: 'Import' }))
    }

    it('is saved under that channel, also when rows are short and have no channel column', async () => {
      const sent: string[] = []
      mockApi(
        physical({
          [IMPORT]: async (init: RequestInit) => {
            sent.push(await (init.body as Blob).text())
            return { body: { created: 2, duplicates: 0, errors: [] } }
          },
        }),
      )
      await importFile(
        '/marketing/channels/h1',
        'firstName,lastName,mobile,email\nAsha,Rao,9876500301,a@example.com\nRavi,,9876500302',
      )
      expect(await screen.findByText('2 leads imported')).toBeInTheDocument()
      expect(sent[0]!.split('\n').slice(1)).toEqual([
        '"Asha","Rao","9876500301","a@example.com","Hoardings","","","","","","",""',
        '"Ravi","","9876500302","","Hoardings","","","","","","",""',
      ])
    })

    it('says which row names a channel that does not exist, and what to do', async () => {
      mockApi(
        physical({
          [IMPORT]: {
            body: {
              created: 0,
              duplicates: 0,
              errors: [{ row: 3, field: 'source', message: 'is not a known source' }],
            },
          },
        }),
      )
      await importFile(
        '/sales/leads',
        'firstName,lastName,mobile,email,channel\nAsha,,9876500301,,Hoardings\nRavi,,9876500302,,Hordings',
      )
      expect(
        await screen.findByText(
          'Nothing was imported. Row 3: the channel "Hordings" is not a known source. ' +
            'Correct the file, or add the channel on Marketing, under Manage sources.',
        ),
      ).toBeInTheDocument()
    })
  })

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
    expect(window.location.pathname).toBe('/crm/marketing/channels/g1')
  })

  it("shows the channel's numbers and spend, and no funnel, trend or campaign table", async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Google Ads' })).toBeInTheDocument()

    const numbers = screen.getByRole('region', { name: 'Numbers' })
    expect(within(numbers).getByText('Total spend')).toBeInTheDocument()
    expect(within(numbers).getByText('Leads generated')).toBeInTheDocument()
    expect(within(numbers).getByText('Bookings made')).toBeInTheDocument()
    expect(within(numbers).getByText('12')).toBeInTheDocument() // leads
    expect(within(numbers).getByText('₹30,000')).toBeInTheDocument()
    expect(within(numbers).getByText('300%')).toBeInTheDocument() // ROI
    expect(within(numbers).getByText('₹1,20,000 booked on ₹30,000 spent')).toBeInTheDocument()
    expect(within(numbers).getByText('25%')).toBeInTheDocument() // visit rate
    // Cost per lead and per booking are no longer shown.
    expect(within(numbers).queryByText('Per lead')).not.toBeInTheDocument()
    expect(within(numbers).queryByText('Per booking')).not.toBeInTheDocument()
    expect(within(numbers).queryByText('₹2,500')).not.toBeInTheDocument()
    expect(within(numbers).queryByText('₹15,000')).not.toBeInTheDocument()
    expect(within(numbers).getByText('+3 vs last month')).toBeInTheDocument()
    expect(within(numbers).getByText('+₹6,000 vs last month')).toBeInTheDocument()

    // The funnel and the six-month trend are gone from the page.
    expect(screen.queryByText('From lead to booking')).not.toBeInTheDocument()
    expect(screen.queryByText('Last six months')).not.toBeInTheDocument()

    // The per-campaign table is gone too.
    expect(screen.queryByText('What each campaign brought')).not.toBeInTheDocument()

    expect(await screen.findByText('November burst')).toBeInTheDocument()
    expect(screen.getByText('₹20,000')).toBeInTheDocument()
  })

  it("lists only this channel's leads, in the Sales table", async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    const leads = await screen.findByRole('region', { name: 'Leads from Google Ads' })
    expect(await within(leads).findByText('Asha Rao (2)')).toBeInTheDocument()
    expect(within(leads).queryByText(/Ravi Kumar/)).not.toBeInTheDocument() // a Hoardings lead
    expect(within(leads).getByRole('link', { name: 'Asha Rao (2)' })).toHaveAttribute(
      'href',
      `/crm/sales/leads/${LEAD_A}`,
    )
    // The same toolbar Sales has.
    for (const name of ['Filters', 'Export', /Columns/]) {
      expect(within(leads).getByRole('button', { name })).toBeInTheDocument()
    }
    expect(within(leads).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Leads from Google Ads',
    )
  })

  it('offers exactly these columns, in this order', () => {
    const headers = channelLeadColumns({ onCall: () => undefined }).map((c) => c.header)
    expect(headers).toEqual(COLUMNS)
    expect(new Set(channelLeadColumns({ onCall: () => undefined }).map((c) => c.id)).size).toBe(
      COLUMNS.length,
    )
  })

  it('shows every column to begin with, and every box in Columns is ticked', async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    const leads = await screen.findByRole('region', { name: 'Leads from Google Ads' })
    await within(leads).findByText('Asha Rao (2)')
    // All 53, in the order asked for, with nothing hidden.
    expect(
      within(leads)
        .getAllByRole('columnheader')
        .map((h) => h.textContent?.trim())
        .filter(Boolean),
    ).toEqual(COLUMNS)
    expect(within(leads).getByRole('button', { name: /Columns/ })).not.toHaveTextContent('hidden')
    fireEvent.click(within(leads).getByRole('button', { name: /Columns/ }))
    const boxes = within(leads)
      .getAllByRole('checkbox')
      .filter((b) => b.closest('label')?.textContent?.trim() !== 'Select all')
    // The table's own row boxes are in the table, not the chooser: take the chooser's.
    const chooser = boxes.filter((b) => !b.closest('table'))
    expect(chooser.length).toBeGreaterThanOrEqual(COLUMNS.length)
    for (const box of chooser) expect(box).toBeChecked()
  })

  it('ignores a choice saved by the earlier version of this table', async () => {
    window.localStorage.setItem('sales:cols:channel', JSON.stringify(['name', 'source']))
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    const leads = await screen.findByRole('region', { name: 'Leads from Google Ads' })
    await within(leads).findByText('Asha Rao (2)')
    expect(
      within(leads)
        .getAllByRole('columnheader')
        .filter((h) => h.textContent).length,
    ).toBe(COLUMNS.length)
  })

  it('shows a dash, not a made-up number, for what the server list does not carry', async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    const leads = await screen.findByRole('region', { name: 'Leads from Google Ads' })
    await within(leads).findByText('Asha Rao (2)')
    const headers = within(leads)
      .getAllByRole('columnheader')
      .map((h) => h.textContent?.trim())
    const row = within(leads).getAllByRole('row')[1]
    const cells = within(row).getAllByRole('cell')
    const at = (header: string) => cells[headers.indexOf(header)]?.textContent?.trim()
    expect(at('Notes Count')).toBe('0') // the server sends the real number of notes
    expect(at('Latest Note')).toBe('—')
    expect(at('Ad Name')).toBe('—')
    expect(at('Duplicate Count')).toBe('2') // the server's own number
    expect(at('Site Visit Completed Count')).toBe('1')
    expect(at('Country Code')).toBe('+91')
    expect(at('Phone Number')).toBe('9876543210')
  })

  it('has no Overview and Leads tabs on the Marketing page', async () => {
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
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('tablist', { name: 'Marketing sections' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Leads' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Overview' })).not.toBeInTheDocument()
    // What was the Overview is the page itself.
    expect(screen.getByText('How each source is doing')).toBeInTheDocument()
    expect(screen.getByText('Spend log')).toBeInTheDocument()
  })

  it('uses the quarter when the link asks for it, and goes back with the same period', async () => {
    const { calls } = mockApi(routes('quarter'))
    renderAt('/marketing/channels/g1?range=quarter')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    expect(calls.some((c) => c.url.endsWith(search('quarter', '&compare=previous')))).toBe(true)
    expect(screen.getByRole('link', { name: /All sources/ })).toHaveAttribute(
      'href',
      '/crm/marketing?range=quarter',
    )
    expect(screen.getByText('+3 vs last quarter')).toBeInTheDocument()
  })

  it('shows channel partners in their own section, separate from physical marketing', async () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Choose date range' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Filter by date' })).getByRole('button', {
        name: 'Quarter to date',
      }),
    )
    await waitFor(() => expect(window.location.search).toBe('?range=quarter'))
  })

  it('loads and preserves a custom date range on the channel page', async () => {
    const from = '2026-11-05'
    const to = '2026-11-16'
    const query = `from=${from}&to=${to}`
    const { calls } = mockApi({
      ...routes(),
      [`${M}/summary?${query}&compare=previous&source_id=g1`]: {
        body: summary([channelRow('g1', 'Google Ads', GOOGLE)], { date_from: from, date_to: to }),
      },
      [`${M}/spend?${query}&source_id=g1&limit=10`]: {
        body: { items: [], next_cursor: null, total_amount: '0.00', entry_count: 0 },
      },
    })
    renderAt(`/marketing/channels/g1?${query}`)
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    expect(
      calls.some((call) =>
        call.url.endsWith(`${M}/summary?${query}&compare=previous&source_id=g1`),
      ),
    ).toBe(true)
    expect(screen.getByRole('link', { name: /All sources/ })).toHaveAttribute(
      'href',
      `/crm/marketing?${query}`,
    )
    expect(screen.getByRole('button', { name: 'Choose date range' })).toHaveTextContent(
      '5 Nov – 15 Nov 2026',
    )
  })

  it('says so when the channel does not exist in this project', async () => {
    mockApi({
      ...routes(),
      [search('month', '&compare=previous')]: { body: summary([channelRow('h1', 'Hoarding')]) },
    })
    renderAt('/marketing/channels/g1')
    expect(await screen.findByText('Source not found')).toBeInTheDocument()
  })

  it('offers Add spend on the channel page for roles with spend permission', async () => {
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    const btn = screen.getByRole('button', { name: /Add spend/ })
    expect(btn).toBeInTheDocument()
    fireEvent.click(btn)
    expect(await screen.findByRole('dialog', { name: 'Add spend' })).toBeInTheDocument()
  })

  it("opens this channel's own assets, read-only without the asset permission", async () => {
    const { calls } = mockApi({
      ...routes(),
      [`${M}/assets?offset=0&limit=20&source_id=g1`]: { body: { items: [], total: 0 } },
    })
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    fireEvent.click(screen.getByRole('button', { name: 'Assets' }))
    const dialog = await screen.findByRole('dialog', { name: 'Marketing assets' })
    expect(within(dialog).getByText('Brochures and images for Google Ads.')).toBeInTheDocument()
    expect(
      await within(dialog).findByText('No assets have been uploaded for Google Ads.'),
    ).toBeInTheDocument()
    expect(within(dialog).queryByTestId('file-input')).not.toBeInTheDocument()
    expect(within(dialog).queryByRole('button', { name: 'Upload asset' })).not.toBeInTheDocument()
    // Only this channel's assets were asked for.
    expect(calls.some((c) => c.url.endsWith(`${M}/assets?offset=0&limit=20&source_id=g1`))).toBe(
      true,
    )
  })

  it('uploads a selected asset to this channel', async () => {
    const permissions = ['marketing:view', 'marketing:spend', 'marketing:campaign']
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Marketing',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions,
        modules: ['crm'],
        modulePermissions: { crm: permissions, hrms: [] },
      },
      'test-access-token',
      900,
    )
    let uploaded = false
    const asset = {
      id: 'asset-1',
      source_id: 'g1',
      file_name: 'brochure.pdf',
      content_type: 'application/pdf',
      size_bytes: 8,
      created_at: '2026-11-18T00:00:00Z',
    }
    const { calls } = mockApi({
      ...routes(),
      [`${M}/assets?offset=0&limit=20&source_id=g1`]: () => ({
        body: { items: uploaded ? [asset] : [], total: uploaded ? 1 : 0 },
      }),
      [`${M}/assets?source_id=g1`]: () => {
        uploaded = true
        return { status: 201, body: asset }
      },
    })

    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    fireEvent.click(screen.getByRole('button', { name: 'Assets' }))
    const dialog = await screen.findByRole('dialog', { name: 'Marketing assets' })
    const file = new File(['%PDF-1.4'], 'brochure.pdf', { type: 'application/pdf' })
    fireEvent.change(within(dialog).getByTestId('file-input'), { target: { files: [file] } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload asset' }))

    await screen.findByText('Asset uploaded.')
    expect(await within(dialog).findByText('brochure.pdf')).toBeInTheDocument()
    const uploadCall = calls.find(
      (call) => call.init.method === 'POST' && call.url.endsWith(`${M}/assets?source_id=g1`),
    )
    expect(uploadCall).toBeDefined()
    if (uploadCall) {
      expect(uploadCall.init.body).toBe(file)
      expect(headerOf(uploadCall, 'Content-Type')).toBe('application/pdf')
      expect(headerOf(uploadCall, 'X-File-Name')).toBe('brochure.pdf')
    }
  })

  it('previews, downloads, and removes an asset under this channel for asset managers', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Marketing',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['marketing:view', 'marketing:spend', 'marketing:campaign'],
        modules: ['crm'],
        modulePermissions: {
          crm: ['marketing:view', 'marketing:spend', 'marketing:campaign'],
          hrms: [],
        },
      },
      'test-access-token',
      900,
    )
    let removed = false
    const asset = {
      id: 'asset-1',
      source_id: 'g1',
      file_name: 'brochure.pdf',
      content_type: 'application/pdf',
      size_bytes: 8,
      created_at: '2026-11-18T00:00:00Z',
    }
    const { calls } = mockApi({
      ...routes(),
      [`${M}/assets?offset=0&limit=20&source_id=g1`]: () => ({
        body: { items: !removed ? [asset] : [], total: !removed ? 1 : 0 },
      }),
      [`${M}/assets/asset-1`]: () => {
        removed = true
        return { status: 204 }
      },
    })
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    fireEvent.click(screen.getByRole('button', { name: 'Assets' }))
    const dialog = await screen.findByRole('dialog', { name: 'Marketing assets' })
    expect(within(dialog).getByTestId('file-input')).toBeInTheDocument()

    expect(await screen.findByRole('button', { name: 'Download brochure.pdf' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove brochure.pdf' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(removed).toBe(true))
    expect(calls.filter((c) => c.url.endsWith(`${M}/assets/asset-1`))).toHaveLength(1)
  })

  it('hides Add spend for roles without spend permission', async () => {
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Viewer',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['marketing:view'],
        modules: ['crm'],
        modulePermissions: { crm: ['marketing:view'], hrms: [] },
      },
      'test-access-token',
      900,
    )
    mockApi(routes())
    renderAt('/marketing/channels/g1')
    await screen.findByRole('heading', { level: 1, name: 'Google Ads' })
    expect(screen.queryByRole('button', { name: /Add spend/ })).not.toBeInTheDocument()
  })
})
