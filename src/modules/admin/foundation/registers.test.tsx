import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { apiError } from '../../../test/mockApi'
import type { FoundationSummary, Row } from './foundationApi'

const SUMMARY: FoundationSummary = {
  general: { status: 'complete', missing: [] },
  land: {
    status: 'in_progress',
    parcels: 12,
    total_area_sqm: '102000.00',
    developable_sqm: '90000.00',
    owners: 3,
    ownership_groups: 2,
    landowner_share_percent: '35.00',
    total_units: 200,
    landowner_units: 70,
    developer_units: 130,
    unreconciled_parcels: 1,
  },
  legal: {
    status: 'not_started',
    records: 0,
    verified: 0,
    under_review: 0,
    open_observations: 0,
    open_risks: 0,
  },
  approvals: {
    status: 'in_progress',
    applicable: 4,
    approved: 1,
    under_review: 1,
    pending: 2,
    percent_complete: 25,
  },
  area: {
    status: 'in_progress',
    towers: 2,
    approved_towers: 1,
    floors: 20,
    flats: 200,
    land_area_sqm: '18500.00',
    statement_rows: 2,
    approved_rows: 1,
    residential_floors: 12,
    built_up_sqm: '3361.00',
    floor_rows: 2,
    approved_floor_rows: 1,
    gross_plot_sqm: '18500.00',
    building_approvals: 2,
    building_approvals_approved: 1,
  },
  design: {
    status: 'not_started',
    deliverables: 0,
    approved_deliverables: 0,
    open_deliverables: 0,
    streams: 0,
    freezes: 0,
    approved_freezes: 0,
    unit_types: 0,
    flats: 0,
  },
  specifications: {
    status: 'not_started',
    groups: 0,
    items: 0,
    approved_items: 0,
    items_for_review: 0,
    mappings: 0,
    linked_mappings: 0,
  },
  schedules: {
    status: 'not_started',
    unit_types: 0,
    unit_types_with_rooms: 0,
    rooms: 0,
    approved_rooms: 0,
    openings: 0,
    approved_openings: 0,
    configurations: 0,
    approved_configurations: 0,
    mapped_flats: 0,
    flats: 0,
  },
  team: {
    status: 'not_started',
    roles: 0,
    required_roles: 0,
    filled_roles: 0,
    vacant_roles: [],
    members: 0,
    active_members: 0,
    responsibilities: 0,
    pending_responsibilities: 0,
    over_allocated: 0,
  },
}

type Fields = Record<string, unknown>

const parcel = (n: number, extra: Fields = {}): Row => ({
  id: `lp${n}`,
  code: `LP-${String(n).padStart(3, '0')}`,
  survey_number: `SY-${n}`,
  village: 'Kokapet',
  area_sqm: '8500.00',
  acquisition_type: 'purchase',
  registration_number: null,
  title_status: n % 2 ? 'verified' : 'pending',
  ...extra,
})

type Call = { method: string; path: string; query: URLSearchParams; body: unknown }

/** A server for the foundation registers: it filters, pages, and keeps what was added. */
function server(
  data: Record<string, Row[]>,
  options: {
    summary?: FoundationSummary
    refuse?: Record<string, { status: number; code: string; message: string }>
  } = {},
) {
  const calls: Call[] = []
  const send = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input))
      const method = init.method ?? 'GET'
      const path = url.pathname.replace('/api/v1', '')
      const body = init.body ? (JSON.parse(String(init.body)) as unknown) : undefined
      calls.push({ method, path, query: url.searchParams, body })

      if (path === '/projects')
        return send(200, {
          items: [{ id: 'p1', code: 'fernet', name: 'Fernet', status: 'planning', city: 'Hyd' }],
          total: 1,
          limit: 100,
          offset: 0,
        })
      if (path === '/projects/p1/general')
        return send(200, {
          id: 'p1',
          project_number: 1,
          code: 'fernet',
          name: 'Fernet',
          status: 'planning',
          missing: [],
        })
      if (path === '/projects/p1/foundation-summary') return send(200, options.summary ?? SUMMARY)
      if (path === '/projects/p1/land-allocation')
        return method === 'PUT' ? send(200, body) : send(200, { landowner_share_percent: '35.00' })

      const m = /^\/projects\/p1\/([a-z-]+)(?:\/(\w+))?$/.exec(path)
      const rows = m ? data[m[1]] : undefined
      if (!m || !rows) throw new Error(`Unexpected request: ${method} ${url.pathname}`)
      const refused = options.refuse?.[method]
      if (refused) return send(refused.status, apiError(refused.code, refused.message))
      if (method === 'POST') {
        const row = { id: `new${rows.length}`, code: 'NEW-001', ...(body as Fields) }
        rows.push(row)
        return send(201, row)
      }
      if (method === 'PUT') return send(200, { id: m[2], ...(body as Fields) })
      if (method === 'DELETE') return send(204, null)

      const q = (url.searchParams.get('q') ?? '').toLowerCase()
      const status = url.searchParams.get('status')
      const limit = Number(url.searchParams.get('limit') ?? 10)
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const found = rows.filter(
        (r) =>
          (!q || JSON.stringify(r).toLowerCase().includes(q)) &&
          (!status || [r.title_status, r.status, r.settlement_status].includes(status)),
      )
      return send(200, {
        items: found.slice(offset, offset + limit),
        total: found.length,
        limit,
        offset,
      })
    }),
  )
  return calls
}

const where = (calls: Call[], method: string, path: string) =>
  calls.filter((c) => method === c.method && c.path === path)

function signInWith(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme',
      projects: 'All projects',
      permissions,
    },
    'admin-token',
    900,
  )
}

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const twelveParcels = () => Array.from({ length: 12 }, (_, i) => parcel(i + 1))

beforeEach(() => {
  signInWith(['roles:manage'])
  URL.createObjectURL = vi.fn(() => 'blob:csv')
  URL.revokeObjectURL = vi.fn()
})

describe('Project foundation: the page list and its status dots', () => {
  it('shows the four pages with a dot for each, from the server summary', async () => {
    server({ 'land-parcels': [] })
    renderAt('/admin/projects/p1/land')
    const nav = await screen.findByRole('navigation', { name: 'Project foundation' })
    await waitFor(() => expect(within(nav).getAllByRole('img')).toHaveLength(4))
    expect(within(nav).getByRole('img', { name: 'Complete' })).toBeInTheDocument()
    expect(within(nav).getAllByRole('img', { name: 'In progress' })).toHaveLength(2)
    expect(within(nav).getByRole('img', { name: 'Not started' })).toBeInTheDocument()
    for (const name of [
      /General Information/,
      /Land & Ownership/,
      /Legal Documentation/,
      /Liaisoning/,
    ])
      expect(within(nav).getByRole('link', { name })).toBeInTheDocument()
  })

  it('keeps the address clean: the menu goes to each page, and a repeated or unknown path is sent back', async () => {
    server({ 'land-parcels': [] })
    renderAt('/admin/projects/p1/general/general/general')
    await screen.findByRole('heading', { name: 'General Information' })
    expect(window.location.pathname).toBe('/admin/projects/p1/general')

    const nav = await screen.findByRole('navigation', { name: 'Project foundation' })
    fireEvent.click(within(nav).getByRole('link', { name: /Land & Ownership/ }))
    await screen.findByRole('heading', { name: 'Land & Ownership' })
    expect(window.location.pathname).toBe('/admin/projects/p1/land')
    fireEvent.click(within(nav).getByRole('link', { name: /General Information/ }))
    await screen.findByRole('heading', { name: 'General Information' })
    expect(window.location.pathname).toBe('/admin/projects/p1/general')
  })

  it('is closed to people who do not manage projects and asks for no records', async () => {
    signInWith(['audit:view'])
    const calls = server({ 'land-parcels': [] })
    renderAt('/admin/projects/p1/land')
    expect(
      await screen.findByText(
        /Only the people who manage projects can open the project foundation/,
      ),
    ).toBeInTheDocument()
    expect(calls.filter((c) => c.path.includes('land-parcels'))).toHaveLength(0)
  })
})

describe('Project foundation: Land & Ownership', () => {
  it('shows the figures, the parcels and the page status', async () => {
    server({ 'land-parcels': twelveParcels() })
    renderAt('/admin/projects/p1/land')
    expect(await screen.findByRole('heading', { name: 'Land & Ownership' })).toBeInTheDocument()
    const table = await screen.findByRole('table', { name: 'Land parcels' })
    expect(within(table).getAllByRole('row')).toHaveLength(11) // header and ten parcels
    expect(within(table).getByText('LP-001')).toBeInTheDocument()
    expect(within(table).getAllByText('8,500')).toHaveLength(10)
    expect(screen.getByText('12 records')).toBeInTheDocument()
    expect(screen.getByText('Showing 1–10 of 12')).toBeInTheDocument()
    expect(screen.getByText('In progress', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('1,02,000 sq m')).toBeInTheDocument()
    expect(screen.getAllByText('35%').length).toBeGreaterThan(0)
  })

  it('pages ten at a time and asks the server for the next ten', async () => {
    const calls = server({ 'land-parcels': twelveParcels() })
    renderAt('/admin/projects/p1/land')
    await screen.findByRole('table', { name: 'Land parcels' })
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Showing 11–12 of 12')).toBeInTheDocument()
    expect(
      where(calls, 'GET', '/projects/p1/land-parcels').some(
        (c) => c.query.get('offset') === '10' && c.query.get('limit') === '10',
      ),
    ).toBe(true)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('searches and filters on the server, and clears both', async () => {
    const calls = server({ 'land-parcels': twelveParcels() })
    renderAt('/admin/projects/p1/land')
    await screen.findByRole('table', { name: 'Land parcels' })
    const clear = screen.getByRole('button', { name: 'Clear filters' })
    expect(clear).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Search land parcels'), { target: { value: 'SY-7' } })
    expect(await screen.findByText('1 record')).toBeInTheDocument()
    expect(
      where(calls, 'GET', '/projects/p1/land-parcels').some((c) => c.query.get('q') === 'SY-7'),
    ).toBe(true)

    fireEvent.change(screen.getByLabelText('Search land parcels'), { target: { value: 'zzz' } })
    expect(await screen.findByText('No records found')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await screen.findByText('12 records')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'Pending' } })
    expect(await screen.findByText('6 records')).toBeInTheDocument()
    expect(
      where(calls, 'GET', '/projects/p1/land-parcels').some(
        (c) => c.query.get('status') === 'pending',
      ),
    ).toBe(true)
  })

  it('shows the land in Settings without a way to add, change or remove it', async () => {
    const calls = server({ 'land-parcels': twelveParcels() })
    renderAt('/admin/projects/p1/land')
    const table = await screen.findByRole('table', { name: 'Land parcels' })
    expect(screen.queryByRole('button', { name: /Add parcel/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save share' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Landowner share (%)')).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Edit in Project setup' })).toHaveAttribute(
      'href',
      '/project-management/land',
    )

    fireEvent.click(within(table).getByRole('button', { name: 'View parcel LP-001' }))
    expect(await screen.findByLabelText(/Survey number/)).toBeDisabled()
    expect(screen.getByText('Close', { selector: 'button' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    expect(calls.filter((c) => c.method !== 'GET')).toHaveLength(0)
  })

  it('tells the person when a register is empty', async () => {
    server({ 'land-parcels': [] })
    renderAt('/project-management/land')
    expect(await screen.findByText('No land parcels yet')).toBeInTheDocument()
    expect(screen.getByText(/Use “Add parcel” to add the first one/)).toBeInTheDocument()
  })

  it('checks a new parcel before asking the server, then adds it with the usual defaults', async () => {
    const calls = server({ 'land-parcels': [] })
    renderAt('/project-management/land')
    await screen.findByText('No land parcels yet')
    fireEvent.click(screen.getByRole('button', { name: /Add parcel/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save parcel' }))
    expect(await screen.findByText('Enter survey number.')).toBeInTheDocument()
    expect(screen.getByText('Enter area (sq m).')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/land-parcels')).toHaveLength(0)

    fireEvent.change(screen.getByLabelText(/Survey number/), { target: { value: ' SY-9 ' } })
    fireEvent.change(screen.getByLabelText(/^Area \(sq m\)/), { target: { value: 'abc' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save parcel' }))
    expect(await screen.findByText('Enter a number, with up to two decimals.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Area \(sq m\)/), { target: { value: '8500.50' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save parcel' }))
    expect(await screen.findByText('Parcel added')).toBeInTheDocument()
    const sent = where(calls, 'POST', '/projects/p1/land-parcels')[0].body as Fields
    expect(sent).toMatchObject({
      survey_number: 'SY-9',
      area_sqm: '8500.50',
      acquisition_type: 'purchase',
      title_status: 'pending',
      village: null,
    })
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save parcel' })).not.toBeInTheDocument(),
    )
  })

  it('changes a parcel, sending an emptied box as null', async () => {
    const calls = server({ 'land-parcels': [parcel(1, { village: 'Gachibowli' })] })
    renderAt('/project-management/land')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit parcel LP-001' }))
    expect(await screen.findByLabelText(/Village/)).toHaveValue('Gachibowli')
    fireEvent.change(screen.getByLabelText(/Village/), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/Survey number/), { target: { value: 'SY-1A' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Parcel saved')).toBeInTheDocument()
    const put = where(calls, 'PUT', '/projects/p1/land-parcels/lp1')[0]
    expect(put.body).toMatchObject({ survey_number: 'SY-1A', village: null, area_sqm: '8500.00' })
  })

  it('removes a parcel only after a second confirmation', async () => {
    const calls = server({ 'land-parcels': [parcel(1)] })
    renderAt('/project-management/land')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit parcel LP-001' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    expect(where(calls, 'DELETE', '/projects/p1/land-parcels/lp1')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }))
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }))
    expect(await screen.findByText('Parcel removed')).toBeInTheDocument()
    expect(where(calls, 'DELETE', '/projects/p1/land-parcels/lp1')).toHaveLength(1)
  })

  it("shows the server's reason in the drawer when a removal is refused", async () => {
    server(
      { 'land-parcels': [parcel(1)] },
      {
        refuse: {
          DELETE: { status: 409, code: 'conflict', message: 'This parcel still has owners.' },
        },
      },
    )
    renderAt('/project-management/land')
    fireEvent.click(await screen.findByRole('button', { name: 'View or edit parcel LP-001' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Yes, remove' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This parcel still has owners.')
    expect(screen.getByRole('button', { name: 'Remove' })).toBeInTheDocument()
  })

  it('adds an owner against one of the project parcels', async () => {
    const calls = server({ 'land-parcels': [parcel(1)], 'land-owners': [] })
    renderAt('/project-management/land')
    await screen.findByRole('table', { name: 'Land parcels' })
    fireEvent.click(screen.getByRole('tab', { name: 'Ownership' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add owner/ }))
    fireEvent.change(await screen.findByLabelText(/Owner \/ entity/), { target: { value: 'Rao' } })
    fireEvent.change(screen.getByLabelText(/Parcel/), { target: { value: 'LP-001 • SY-1' } })
    fireEvent.change(screen.getByLabelText(/Share \(%\)/), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save owner' }))
    expect(await screen.findByText('Owner added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/land-owners')[0].body).toMatchObject({
      name: 'Rao',
      parcel_id: 'lp1',
      share_percent: '100',
      ownership_type: 'individual',
    })
  })

  it('exports the filtered records as CSV', async () => {
    server({ 'land-parcels': twelveParcels() })
    renderAt('/admin/projects/p1/land')
    await screen.findByRole('table', { name: 'Land parcels' })
    let csv = ''
    const Original = globalThis.Blob
    vi.stubGlobal(
      'Blob',
      class extends Original {
        constructor(parts: BlobPart[], opts?: BlobPropertyBag) {
          super(parts, opts)
          csv = String(parts[0])
        }
      },
    )
    fireEvent.click(screen.getByRole('button', { name: /Export CSV/ }))
    expect(await screen.findByText('CSV exported')).toBeInTheDocument()
    const lines = csv.split('\n')
    expect(lines).toHaveLength(13) // the head and all twelve, not only the ten on screen
    expect(lines[0]).toContain('"Parcel / survey no."')
    expect(lines[1]).toContain('"LP-001 — SY-1 • Kokapet"')
    vi.stubGlobal('Blob', Original)
  })

  it('saves the landowner share and refuses a share above 100', async () => {
    const calls = server({ 'land-parcels': [] })
    renderAt('/project-management/land')
    const share = await screen.findByLabelText('Landowner share (%)')
    await waitFor(() => expect(share).toHaveValue('35'))
    expect(
      await screen.findByText(/70 landowner flats · 130 developer flats of 200/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save share' })).toBeDisabled()

    fireEvent.change(share, { target: { value: '120' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save share' }))
    expect(await screen.findByText('Enter a share between 0 and 100.')).toBeInTheDocument()
    expect(where(calls, 'PUT', '/projects/p1/land-allocation')).toHaveLength(0)

    fireEvent.change(share, { target: { value: '40' } })
    expect(screen.getByRole('img', { name: 'Landowner 40%, developer 60%' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save share' }))
    expect(await screen.findByText('Landowner share saved')).toBeInTheDocument()
    expect(where(calls, 'PUT', '/projects/p1/land-allocation')[0].body).toEqual({
      landowner_share_percent: '40',
    })
  })
})

describe('Project foundation: Legal Documentation and Approvals', () => {
  it('shows the legal register and its other tabs', async () => {
    const calls = server({
      'legal-records': [
        {
          id: 'l1',
          code: 'LEG-001',
          title: 'Title deed review',
          category: 'title',
          status: 'verified',
        },
      ],
      'legal-risks': [],
      'legal-obligations': [],
    })
    renderAt('/admin/projects/p1/legal')
    expect(await screen.findByRole('heading', { name: 'Legal Documentation' })).toBeInTheDocument()
    expect(await screen.findByText('LEG-001')).toBeInTheDocument()
    expect(screen.getByText('Not started', { selector: 'span' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Contract obligations' }))
    expect(await screen.findByText(/No contract obligations yet/i)).toBeInTheDocument()
    expect(where(calls, 'GET', '/projects/p1/legal-obligations').length).toBeGreaterThan(0)
  })

  it('shows the clearance progress and adds a follow-up to an approval', async () => {
    const calls = server({
      approvals: [
        {
          id: 'a1',
          code: 'APP-001',
          name: 'RERA registration',
          authority: 'TS RERA',
          applicability: 'required',
          target_date: '2027-03-01',
          status: 'approved',
        },
      ],
      'approval-follow-ups': [],
    })
    renderAt('/project-management/approvals')
    expect(await screen.findByText('1 of 4 required approvals complete')).toBeInTheDocument()
    expect(await screen.findByText('RERA registration')).toBeInTheDocument()
    expect(screen.getByText('1 Mar 2027')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Follow-ups' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add follow-up/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Save follow-up' }))
    expect(await screen.findByText('Enter follow-up.')).toBeInTheDocument()
    expect(screen.getByText('Select approval.')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Follow-up/), {
      target: { value: 'Chase the officer' },
    })
    fireEvent.change(within(screen.getByRole('dialog')).getByLabelText(/^Approval/), {
      target: { value: 'APP-001 • RERA registration' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save follow-up' }))
    expect(await screen.findByText('Follow-up added')).toBeInTheDocument()
    expect(where(calls, 'POST', '/projects/p1/approval-follow-ups')[0].body).toMatchObject({
      title: 'Chase the officer',
      approval_id: 'a1',
      status: 'open',
    })
  })

  it('says so when the records cannot be loaded', async () => {
    server(
      { approvals: [] },
      { refuse: { GET: { status: 500, code: 'internal', message: 'Something broke.' } } },
    )
    renderAt('/admin/projects/p1/approvals')
    expect(await screen.findByText(/Could not load the records/)).toBeInTheDocument()
  })
})
