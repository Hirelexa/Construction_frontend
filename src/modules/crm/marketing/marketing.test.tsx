import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import {
  apiError,
  bodyOf,
  deferred,
  headerOf,
  mockApi,
  type Call,
  type Reply,
} from '../../../test/mockApi'
import { rangeDates } from './api'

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

const openDrawer = async () => {
  await screen.findByRole('region', { name: 'Channels' }) // the channels come with the summary
  fireEvent.click(screen.getAllByRole('button', { name: /Add spend/ })[0])
  return screen.findByRole('dialog', { name: 'Add spend' })
}
const fill = (drawer: HTMLElement, amount: string) => {
  fireEvent.change(within(drawer).getByLabelText('Channel'), { target: { value: 'g1' } })
  fireEvent.change(within(drawer).getByPlaceholderText(/25000/), { target: { value: amount } })
}
const submit = (drawer: HTMLElement) =>
  fireEvent.click(within(drawer).getByRole('button', { name: 'Add spend' }))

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
    expect(screen.getByText(/Google Ads is the best paid channel this month/)).toBeInTheDocument()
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

  it('adds spend with an idempotency key, the amount as typed, then attaches the invoice', async () => {
    const { calls: all } = mockApi(
      routes({
        [`${M}/spend/e9/attachments`]: { status: 201, body: { id: 'f1' } },
        [`${M}/spend`]: { status: 201, body: { id: 'e9' } },
      }),
    )
    renderAt('/marketing')
    const drawer = await openDrawer()
    fill(drawer, '25000.50')
    const pdf = new File(['%PDF-1.4'], 'Invoice #1 é.pdf', { type: 'application/pdf' })
    fireEvent.change(within(drawer).getByTestId('file-input'), { target: { files: [pdf] } })
    submit(drawer)
    await waitFor(() => expect(calls(all, '/spend/e9/attachments')).toHaveLength(1))
    const [create] = calls(all, `${M}/spend`).filter((c) => !c.url.includes('/attachments'))
    expect(bodyOf(create)).toMatchObject({ source_id: 'g1', amount: '25000.50' })
    expect(headerOf(create, 'Idempotency-Key')).toMatch(/^[A-Za-z0-9_-]{8,100}$/)
    const [attach] = calls(all, '/spend/e9/attachments')
    expect(headerOf(attach, 'Content-Type')).toBe('application/pdf')
    expect(headerOf(attach, 'X-File-Name')).toBe(encodeURIComponent('Invoice #1 é.pdf'))
    expect(attach.init.body).toBe(pdf)
    expect(await screen.findByText(/added/)).toBeInTheDocument()
    await waitFor(() => expect(calls(all, '/summary', 'GET').length).toBeGreaterThan(1)) // refreshed
  })

  it('reuses the same key when the person retries after a failure', async () => {
    let attempt = 0
    const { calls: all } = mockApi(
      routes({
        [`${M}/spend`]: () =>
          ++attempt === 1
            ? { status: 500, body: apiError('server_error', 'The database is down.') }
            : { status: 201, body: { id: 'e9' } },
      }),
    )
    renderAt('/marketing')
    const drawer = await openDrawer()
    fill(drawer, '100')
    submit(drawer)
    expect(await screen.findByText('The database is down.')).toBeInTheDocument()
    submit(drawer)
    await waitFor(() => expect(calls(all, `${M}/spend`)).toHaveLength(2))
    const [first, second] = calls(all, `${M}/spend`)
    expect(headerOf(second, 'Idempotency-Key')).toBe(headerOf(first, 'Idempotency-Key'))
  })

  it('shows the reason when the server refuses the spend, and keeps the drawer open', async () => {
    mockApi(
      routes({
        [`${M}/spend`]: {
          status: 422,
          body: apiError('unprocessable', 'The date cannot be in the future.'),
        },
      }),
    )
    renderAt('/marketing')
    const drawer = await openDrawer()
    fill(drawer, '100')
    submit(drawer)
    expect(await screen.findByText('The date cannot be in the future.')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Add spend' })).toBeInTheDocument()
  })

  it('checks the amount and the file before sending anything', async () => {
    const { calls: all } = mockApi(routes())
    renderAt('/marketing')
    const drawer = await openDrawer()
    fill(drawer, '12.345')
    expect(within(drawer).getByRole('button', { name: 'Add spend' })).toBeDisabled()
    fireEvent.change(within(drawer).getByPlaceholderText(/25000/), { target: { value: '0' } })
    expect(within(drawer).getByRole('button', { name: 'Add spend' })).toBeDisabled()
    const exe = new File(['MZ'], 'run.exe', { type: 'application/x-msdownload' })
    fireEvent.change(within(drawer).getByTestId('file-input'), { target: { files: [exe] } })
    expect(await within(drawer).findByText('Attach a PDF, PNG or JPEG file.')).toBeInTheDocument()
    expect(calls(all, `${M}/spend`)).toHaveLength(0)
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
    expect(screen.getAllByRole('button', { name: /Add spend|Add/ })[0]).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Void' })).not.toBeInTheDocument()
  })

  it('opens the project asset library and shows it read-only without asset permissions', async () => {
    mockApi(
      routes({
        [`${M}/assets?offset=0&limit=50`]: { body: { items: [], total: 0 } },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    expect(screen.queryByRole('button', { name: /Bulk send/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Assets' }))
    expect(await screen.findByRole('dialog', { name: 'Marketing assets' })).toBeInTheDocument()
    expect(
      screen.getByText('No marketing assets have been uploaded for this project.'),
    ).toBeInTheDocument()
    expect(screen.getByText(/Manage marketing assets permission/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Upload asset' })).not.toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Connect channel' }))

    expect(await screen.findByRole('dialog', { name: 'Connect lead channels' })).toBeInTheDocument()
    expect(screen.getByText('1 connected')).toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog', { name: 'Connect lead channels' })).getByText('Google Ads'),
    ).toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('button', { name: 'Connect channel' }))
    await screen.findByRole('dialog', { name: 'Connect lead channels' })
    expect(screen.queryByText('secret-intake-key')).not.toBeInTheDocument()
  })

  it('uploads and removes a project marketing asset', async () => {
    signInWith(['marketing:view', 'marketing:campaign'])
    let uploaded = false
    let removed = false
    const asset = {
      id: 'asset-1',
      file_name: 'brochure.pdf',
      content_type: 'application/pdf',
      size_bytes: 8,
      created_at: '2026-11-18T00:00:00Z',
    }
    const { calls: all } = mockApi(
      routes({
        [`${M}/assets?offset=0&limit=50`]: () => ({
          body: { items: uploaded && !removed ? [asset] : [], total: uploaded && !removed ? 1 : 0 },
        }),
        [`${M}/assets`]: (init) => {
          uploaded = true
          expect(init.method).toBe('POST')
          return { body: asset }
        },
        [`${M}/assets/asset-1`]: () => {
          removed = true
          return { status: 204 }
        },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    fireEvent.click(screen.getByRole('button', { name: 'Assets' }))
    await screen.findByRole('dialog', { name: 'Marketing assets' })
    const file = new File(['brochure'], 'brochure.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByTestId('file-input'), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'Upload asset' }))

    expect(await screen.findByRole('button', { name: 'Download brochure.pdf' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove brochure.pdf' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    await waitFor(() => expect(removed).toBe(true))
    expect(calls(all, '/projects/pid/marketing/assets', 'POST')).toHaveLength(1)
    expect(calls(all, '/projects/pid/marketing/assets/asset-1', 'DELETE')).toHaveLength(1)
  })

  it('says so when the project does not exist in the backend', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/marketing')
    expect(await screen.findByText(/is not set up in the backend yet/)).toBeInTheDocument()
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

  it('choosing quarter to date updates the summary and spend period', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }) // only the clock, so the page still loads normally
    try {
      vi.setSystemTime(new Date('2026-11-23T10:00:00'))
      const month = rangeDates('month')
      const quarter = rangeDates('quarter')
      expect(quarter.from).not.toBe(month.from)
      const gate = deferred<Reply>()
      const withRange = (r: { from: string; to: string }) => ({
        ...SUMMARY,
        date_from: r.from,
        date_to: r.to,
      })
      const { calls: all } = mockApi({
        [PROJECTS]: {
          body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
        },
        [`${M}/summary?from=${month.from}&to=${month.to}`]: { body: withRange(month) },
        [`${M}/spend?from=${month.from}&to=${month.to}&limit=10`]: { body: PAGE },
        [`${M}/summary?from=${quarter.from}&to=${quarter.to}`]: () => gate.promise,
        [`${M}/spend?from=${quarter.from}&to=${quarter.to}&limit=10`]: { body: PAGE },
      })
      renderAt('/marketing')
      expect(await screen.findByText(/This month · /)).toBeInTheDocument()
      await screen.findByText('Google Ads brings the most leads: 12 of 18.')
      expect(screen.queryByText(/Updating…/)).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Choose date range' }))
      const dateDialog = screen.getByRole('dialog', { name: 'Filter by date' })
      fireEvent.click(within(dateDialog).getByRole('button', { name: 'Quarter to date' }))
      // The numbers on screen stay until the new ones arrive, and the page says it is updating.
      expect(await screen.findByText(/Updating…/)).toBeInTheDocument()
      expect(
        all.some((c) => c.url.endsWith(`${M}/summary?from=${quarter.from}&to=${quarter.to}`)),
      ).toBe(true)

      gate.resolve({ body: withRange(quarter) })
      expect(await screen.findByText(/This quarter · .*Oct/)).toBeInTheDocument()
      await waitFor(() => expect(screen.queryByText(/Updating…/)).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: 'Choose date range' })).toHaveTextContent(
        '1 Oct – 23 Nov 2026',
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('applies a custom date range to every marketing query and channel link', async () => {
    const custom = { from: '2026-11-05', to: '2026-11-16' }
    const customSummary = { ...SUMMARY, date_from: custom.from, date_to: custom.to }
    const { calls: all } = mockApi(
      routes({
        [`${M}/summary?from=${custom.from}&to=${custom.to}`]: { body: customSummary },
        [`${M}/spend?from=${custom.from}&to=${custom.to}&limit=10`]: { body: PAGE },
      }),
    )
    renderAt('/marketing')
    await screen.findByRole('region', { name: 'Channels' })
    fireEvent.click(screen.getByRole('button', { name: 'Choose date range' }))
    const dialog = screen.getByRole('dialog', { name: 'Filter by date' })
    fireEvent.change(within(dialog).getByLabelText(/From/), {
      target: { value: '2026-11-05' },
    })
    fireEvent.change(within(dialog).getByLabelText(/Through/), {
      target: { value: '2026-11-15' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply dates' }))

    await screen.findByText(/in the selected date range/)
    expect(window.location.search).toBe(`?from=${custom.from}&to=${custom.to}`)
    expect(
      all.some((call) => call.url.endsWith(`${M}/summary?from=${custom.from}&to=${custom.to}`)),
    ).toBe(true)
    expect(
      all.some((call) =>
        call.url.endsWith(`${M}/spend?from=${custom.from}&to=${custom.to}&limit=10`),
      ),
    ).toBe(true)
    expect(screen.getByRole('link', { name: 'Google Ads' })).toHaveAttribute(
      'href',
      `/marketing/channels/g1?from=${custom.from}&to=${custom.to}`,
    )
  })
})
