import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { apiError, bodyOf, headerOf, mockApi, type Call } from '../../../test/mockApi'

const P = '/projects/pid'
const PROJECTS = '/projects?limit=100&offset=0'
const BOOKINGS = `${P}/owner-bookings?limit=50`
const BOOKING_STATS = `${P}/owner-bookings/stats`
const CUSTOMERS = '/customers?project_id=pid&limit=30'
const CUSTOMER_STATS = '/customers/stats?project_id=pid'

const EXTENDED = {
  agreement_no: 'AG-17',
  agreement_date: '2026-10-10',
  registration_no: null,
  stamp_duty: '405000.00',
  loan_status: 'sanctioned',
  loan_bank: 'HDFC Bank',
  loan_sanctioned_amount: '5000000.00',
  corpus_fund: '100000.00',
  maintenance_deposit: '50000.00',
  caution_deposit: '25000.00',
  relationship_manager_id: null,
  relationship_manager: 'Meena S',
  possession_date: '2028-12-01',
  parking_slots: ['Basement 1 · bay 12'],
  lead_source: 'Google Ads',
}

const booking = (extended: boolean) => ({
  id: 'b1',
  project_id: 'pid',
  booking_number: 1001,
  status: 'booked',
  booked_on: '2026-10-02',
  registered_on: null,
  unit: {
    id: 'u1',
    number: 'A-0101',
    tower_id: 't1',
    tower: 'A',
    floor: 1,
    unit_type: '2 BHK',
    saleable_area: '1100.00',
  },
  buyer_name: 'Asha Rao',
  buyer_phone: '+919876543210',
  primary_customer_id: 'c1',
  co_owners: ['Ravi Rao'],
  agreement_value: '6750000.00',
  kyc_status: 'submitted',
  ...(extended ? EXTENDED : {}),
})

const party = (id: string, name: string, role: string) => ({
  customer_id: id,
  full_name: name,
  phone: '+919876543210',
  email: null,
  kyc_status: 'submitted',
  pan_last4: '234F',
  role,
  share_percent: '50.00',
})

const ownerDetails = (extended: boolean) => ({
  booking: booking(false),
  parties: [party('c1', 'Asha Rao', 'primary'), party('c2', 'Ravi Rao', 'co_owner')],
  contracts: [],
  documents: [],
  ...(extended ? { details: { ...EXTENDED, version: 2 } } : {}),
})

const customer = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  salutation: 'Ms',
  full_name: 'Asha Rao',
  relation_type: 'daughter_of',
  relative_name: 'Mohan Rao',
  email: 'asha@example.com',
  phone: '+919876543210',
  alternate_phone: null,
  date_of_birth: '1985-04-02',
  address_line: '12 MG Road',
  landmark: 'Near the park',
  city: 'Pune',
  state: 'MH',
  postal_code: '411001',
  country_code: 'IN',
  is_nri: false,
  has_pan: true,
  pan_last4: '234F',
  aadhaar_last4: '4321',
  kyc_status: 'submitted',
  kyc_reviewed_by: null,
  kyc_reviewed_at: null,
  kyc_note: null,
  source_lead_id: null,
  archived: false,
  erased: false,
  units_owned: 1,
  version: 3,
  created_at: '2026-10-01T10:00:00Z',
  updated_at: '2026-10-01T10:00:00Z',
  ...over,
})

const doc = (id: string, name: string, scan: string) => ({
  id,
  customer_id: 'c1',
  booking_id: null,
  contract_id: null,
  doc_type: 'kyc_pan',
  file_name: name,
  content_type: 'application/pdf',
  size_bytes: 120_000,
  scan_status: scan,
  uploaded_by: 'u1',
  replaced: false,
  created_at: '2026-11-20T10:00:00Z',
})

const customerDetail = (over: Record<string, unknown> = {}, documents: unknown[] = []) => ({
  ...customer(over),
  units: [
    {
      booking_id: 'b1',
      project_id: 'pid',
      booking_number: 1001,
      booking_status: 'booked',
      role: 'primary',
      share_percent: '50.00',
      unit_number: 'A-0101',
      tower: 'A',
      floor: 1,
      unit_type: '2 BHK',
      agreement_value: '6750000.00',
      booked_on: '2026-10-02',
    },
  ],
  documents,
})

const customerStats = {
  total: 1,
  kyc_pending: 0,
  kyc_submitted: 1,
  kyc_verified: 0,
  kyc_rejected: 0,
  nri: 0,
  multi_unit: 0,
}

type Routes = NonNullable<Parameters<typeof mockApi>[0]>
const routes = (extended: boolean, over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  [BOOKINGS]: { body: { items: [booking(extended)], next_cursor: null } },
  [BOOKING_STATS]: {
    body: {
      total: 1,
      by_status: { booked: 1 },
      by_tower: { A: 1 },
      ...(extended ? { by_loan_status: { sanctioned: 1 } } : {}),
    },
  },
  [`${P}/bookings/b1/owner-details`]: { body: ownerDetails(extended) },
  '/documents?booking_id=b1&limit=50': { body: { items: [], next_cursor: null } },
  [CUSTOMERS]: {
    body: {
      items: [{ ...customer(), document_count: 1, unit_numbers: ['A-0101'] }],
      next_cursor: null,
    },
  },
  [CUSTOMER_STATS]: { body: customerStats },
  '/customers/c1': { body: customerDetail() },
  '/documents?customer_id=c1&limit=50': { body: { items: [], next_cursor: null } },
  ...over,
})

const callsTo = (calls: Call[], path: string, method = 'GET') =>
  calls.filter((c) => c.url.endsWith(path) && (c.init.method ?? 'GET') === method)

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

/** What the browser keeps apart from the selected project (which the app remembers on purpose). */
const storedOtherThanProject = () =>
  Object.keys(window.localStorage).filter((key) => !key.startsWith('project:'))
beforeEach(() => {
  window.localStorage.clear()
  resetProject()
  signInWith(['owners:view'])
  // jsdom has no object URLs; downloads only need them to exist.
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() })
})

describe('Owners bookings', () => {
  it('shows only the base columns and controls without the extended permission', async () => {
    const { calls } = mockApi(routes(false))
    renderAt('/owners/bookings')
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Agreement value' })).toBeInTheDocument()
    expect(screen.getByText('₹67,50,000')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Stamp duty' })).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Lead source' })).toBeNull()
    expect(screen.queryByText(/Extended fields/)).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Loan status' })).toBeNull()
    const sorts = within(screen.getByRole('combobox', { name: 'Sort by' }))
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(sorts).not.toContain('Latest agreement first')
    expect(screen.queryByRole('button', { name: /Contract template/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Add booking/ })).toBeDisabled()
    expect(calls.every((c) => !c.url.includes('loan_status') && !c.url.includes('sort='))).toBe(
      true,
    )
  })

  it('shows the extended columns and filters by loan status with the permission', async () => {
    signInWith(['owners:view', 'owners:view_extended'])
    const { calls } = mockApi(
      routes(true, {
        [`${P}/owner-bookings?loan_status=sanctioned&limit=50`]: {
          body: { items: [], next_cursor: null },
        },
        [`${P}/owner-bookings/stats?loan_status=sanctioned`]: {
          body: { total: 0, by_status: {}, by_tower: {}, by_loan_status: {} },
        },
      }),
    )
    renderAt('/owners/bookings')
    expect(await screen.findByRole('columnheader', { name: 'Stamp duty' })).toBeInTheDocument()
    expect(screen.getByText(/Extended fields/)).toBeInTheDocument()
    expect(screen.getByText('₹4,05,000')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Caution deposit' })).toBeInTheDocument()
    expect(screen.getByText('₹25,000')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Lead source' })).toBeInTheDocument()
    expect(screen.getByText('Google Ads')).toBeInTheDocument()
    expect(screen.getByText(/home loans sanctioned/)).toHaveTextContent('1 home loans sanctioned')
    fireEvent.change(screen.getByRole('combobox', { name: 'Loan status' }), {
      target: { value: 'sanctioned' },
    })
    expect(await screen.findByText('No bookings match')).toBeInTheDocument()
    expect(callsTo(calls, `${P}/owner-bookings?loan_status=sanctioned&limit=50`)).toHaveLength(1)
  })

  it('offers the towers seen on the bookings without Inventory, and exports to Excel', async () => {
    const { calls } = mockApi(
      routes(false, {
        [`${P}/owner-bookings?tower_id=t1&limit=50`]: {
          body: { items: [booking(false)], next_cursor: null },
        },
        [`${P}/owner-bookings/stats?tower_id=t1`]: {
          body: { total: 1, by_status: { booked: 1 }, by_tower: { A: 1 } },
        },
        [`${P}/owner-bookings/export?tower_id=t1&format=xlsx`]: { body: 'xlsx' },
      }),
    )
    renderAt('/owners/bookings')
    const tower = await screen.findByRole('combobox', { name: 'Tower' })
    expect(
      within(tower)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All towers', 'Tower A'])
    fireEvent.change(tower, { target: { value: 't1' } })
    await waitFor(() =>
      expect(callsTo(calls, `${P}/owner-bookings?tower_id=t1&limit=50`)).toHaveLength(1),
    )
    fireEvent.click(screen.getByRole('button', { name: /Export/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Excel (.xlsx)' }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
    expect(callsTo(calls, `${P}/owner-bookings/export?tower_id=t1&format=xlsx`)).toHaveLength(1)
    expect(calls.some((c) => c.url.endsWith('/structure'))).toBe(false)
  })

  it('opens a booking with its buyers and hides the extended details without permission', async () => {
    mockApi(routes(false))
    renderAt('/owners/bookings')
    fireEvent.click(await screen.findByText('Asha Rao'))
    const drawer = await screen.findByRole('dialog', { name: 'Booking #1001 · Asha Rao' })
    expect(await within(drawer).findByText('Ravi Rao')).toBeInTheDocument()
    expect(within(drawer).getByText(/need permission to see extended/)).toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: 'Edit details' })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: /Generate contract/ })).toBeNull()
    expect(within(drawer).queryByRole('button', { name: 'Change buyers' })).toBeNull()
  })

  it('saves extended details with the version the server gave', async () => {
    signInWith(['owners:view', 'owners:view_extended', 'owners:edit'])
    const { calls } = mockApi(
      routes(true, {
        [`${P}/bookings/b1/details`]: { body: { ...EXTENDED, agreement_no: 'AG-18', version: 3 } },
      }),
    )
    renderAt('/owners/bookings?booking=b1')
    const drawer = await screen.findByRole('dialog', { name: 'Booking #1001 · Asha Rao' })
    expect(within(drawer).getByText('HDFC Bank')).toBeInTheDocument()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Edit details' }))
    fireEvent.change(within(drawer).getByLabelText('Agreement no.'), {
      target: { value: 'AG-18' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save details' }))
    expect(await screen.findByText('Details saved')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, `${P}/bookings/b1/details`, 'PATCH')[0])).toEqual({
      agreement_no: 'AG-18',
      version: 2,
    })
  })

  it('shows the caution deposit and saves a change to it', async () => {
    signInWith(['owners:view', 'owners:view_extended', 'owners:edit'])
    const { calls } = mockApi(
      routes(true, {
        [`${P}/bookings/b1/details`]: {
          body: { ...EXTENDED, caution_deposit: '30000.00', version: 3 },
        },
      }),
    )
    renderAt('/owners/bookings?booking=b1')
    const drawer = await screen.findByRole('dialog', { name: 'Booking #1001 · Asha Rao' })
    expect(within(drawer).getByText('Caution deposit').nextElementSibling).toHaveTextContent(
      '₹25,000',
    )
    fireEvent.click(within(drawer).getByRole('button', { name: 'Edit details' }))
    fireEvent.change(within(drawer).getByLabelText('Caution deposit (₹)'), {
      target: { value: '30,000' },
    })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save details' }))
    expect(await screen.findByText('Details saved')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, `${P}/bookings/b1/details`, 'PATCH')[0])).toEqual({
      caution_deposit: '30000',
      version: 2,
    })
  })

  it('replaces the buyers as one set with exactly one primary buyer', async () => {
    signInWith(['owners:view', 'owners:edit'])
    const { calls } = mockApi(
      routes(false, {
        [`${P}/bookings/b1/parties`]: {
          body: [party('c1', 'Asha Rao', 'co_owner'), party('c2', 'Ravi Rao', 'primary')],
        },
      }),
    )
    renderAt('/owners/bookings?booking=b1')
    const drawer = await screen.findByRole('dialog', { name: 'Booking #1001 · Asha Rao' })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Change buyers' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Remove Asha Rao' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save buyers' }))
    expect(within(drawer).getByRole('alert')).toHaveTextContent('exactly one primary buyer')
    expect(callsTo(calls, `${P}/bookings/b1/parties`, 'PUT')).toHaveLength(0)

    fireEvent.click(within(drawer).getByRole('button', { name: 'Cancel' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Change buyers' }))
    fireEvent.click(within(drawer).getByRole('radio', { name: 'Ravi Rao is the primary buyer' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save buyers' }))
    expect(await screen.findByText('Buyers saved')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, `${P}/bookings/b1/parties`, 'PUT')[0])).toEqual({
      parties: [
        { customer_id: 'c1', role: 'co_owner', share_percent: '50.00' },
        { customer_id: 'c2', role: 'primary', share_percent: '50.00' },
      ],
    })
  })

  it('generates a contract, shows the filled text and downloads two copies', async () => {
    signInWith(['owners:view', 'owners:contracts'])
    const contract = {
      id: 'k1',
      booking_id: 'b1',
      template_id: 't1',
      template_name: 'Agreement for sale',
      template_version: 2,
      generation: 1,
      signed: false,
      signed_document_id: null,
      generated_by: 'u1',
      generated_at: '2026-11-21T09:00:00Z',
      rendered_body: 'This agreement is made with Asha Rao for flat A-0101.',
      placeholder_values: { customer_name: 'Asha Rao' },
    }
    const { calls } = mockApi(
      routes(false, {
        [`${P}/bookings/b1/contracts`]: { status: 201, body: contract },
        '/contracts/k1/document?copies=2': { body: '%PDF-1.4' },
      }),
    )
    renderAt('/owners/bookings?booking=b1')
    const drawer = await screen.findByRole('dialog', { name: 'Booking #1001 · Asha Rao' })
    fireEvent.click(within(drawer).getByRole('button', { name: /Generate contract/ }))
    const modal = await screen.findByRole('dialog', { name: 'Agreement · booking #1001' })
    expect(within(modal).getByText(/made with Asha Rao for flat A-0101/)).toBeInTheDocument()
    fireEvent.click(within(modal).getByRole('button', { name: /Download 2 copies/ }))
    expect(await screen.findByText(/Two copies downloaded/)).toBeInTheDocument()
    expect(callsTo(calls, `${P}/bookings/b1/contracts`, 'POST')).toHaveLength(1)
    expect(callsTo(calls, '/contracts/k1/document?copies=2')).toHaveLength(1)
  })

  it('shows the unknown placeholders the server refuses in a template', async () => {
    signInWith(['owners:view', 'owners:manage_templates'])
    const template = {
      id: 't1',
      project_id: 'pid',
      name: 'Agreement for sale',
      version: 2,
      is_active: true,
      created_at: '2026-11-01T10:00:00Z',
    }
    const { calls } = mockApi(
      routes(false, {
        '/contract-templates?project_id=pid&all_versions=true': { body: [template] },
        '/contract-templates/t1': { body: { ...template, body: 'Sold to {{customer_name}}.' } },
        '/contract-templates/placeholders': {
          body: { placeholders: ['customer_name', 'possession_date'] },
        },
        '/contract-templates': {
          status: 422,
          body: {
            error: {
              code: 'unprocessable',
              message: 'The template uses placeholders that do not exist: buyer_pan.',
              details: [{ field: 'body', unknown: ['buyer_pan'], allowed: ['customer_name'] }],
              request_id: 'req-1',
            },
          },
        },
      }),
    )
    renderAt('/owners/bookings')
    fireEvent.click(await screen.findByRole('button', { name: /Contract template/ }))
    const modal = await screen.findByRole('dialog', { name: 'Contract template' })
    const text = await within(modal).findByLabelText('Template text')
    expect(text).toHaveValue('Sold to {{customer_name}}.')
    // The server's list, not the local fallback (which has no possession_date).
    expect(await within(modal).findByText(/\{\{possession_date\}\}/)).toBeInTheDocument()
    expect(within(modal).queryByText(/\{\{project_name\}\}/)).toBeNull()
    fireEvent.change(text, { target: { value: 'Sold to {{customer_name}}, PAN {{buyer_pan}}.' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Save as new version' }))
    expect(await within(modal).findByRole('alert')).toHaveTextContent(
      'These placeholders do not exist: {{buyer_pan}}',
    )
    expect(bodyOf(callsTo(calls, '/contract-templates', 'POST')[0])).toEqual({
      project_id: 'pid',
      name: 'Agreement for sale',
      body: 'Sold to {{customer_name}}, PAN {{buyer_pan}}.',
    })
  })

  it('sends you to setup when the organization has no project', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/owners/bookings')
    // With no project at all the app goes to setup rather than showing an empty page.
    await waitFor(() => expect(window.location.pathname).toBe('/setup'))
    expect(await screen.findByRole('heading', { name: /set up your project/i })).toBeInTheDocument()
  })

  it('shows the server message when the bookings cannot be loaded', async () => {
    mockApi(
      routes(false, {
        [BOOKINGS]: { status: 403, body: apiError('forbidden', 'You do not have permission.') },
      }),
    )
    renderAt('/owners/bookings')
    expect(await screen.findByText('Could not load the bookings')).toBeInTheDocument()
    expect(screen.getByText('You do not have permission.')).toBeInTheDocument()
  })
})

describe('New booking', () => {
  const lead = {
    id: 'l1',
    lead_number: 'L-0007',
    first_name: 'Meera',
    last_name: 'Iyer',
    phone: '+919811122233',
    email: 'meera@example.com',
  }
  const unit = {
    id: 'u9',
    number: 'B-0502',
    tower_name: 'B',
    unit_type_name: '3 BHK',
    floor: 5,
    saleable_area: '1450.00',
    carpet_area: '1100.00',
    price: '9500000.00',
  }
  const DRAFTS = `${P}/booking-drafts/mine`
  const TODAY = new Date().toISOString().slice(0, 10)
  const EVERYTHING = ['owners:view', 'owners:edit', 'inventory:book', 'finance:payments']

  /** The server's draft, as far as the screen can tell: PUT keeps it (and holds the unit). */
  type Store = { draft: Record<string, unknown> | null }
  const draftRoute =
    (store: Store): Routes[string] =>
    (init) => {
      const method = init.method ?? 'GET'
      if (method === 'PUT') {
        store.draft = {
          ...(JSON.parse(String(init.body)) as object),
          unit_held: true,
          hold_expires_at: '2026-11-24T10:00:00Z',
          updated_at: '2026-11-23T10:00:00Z',
        }
        return { body: store.draft }
      }
      if (method === 'DELETE') {
        store.draft = null
        return { status: 204 }
      }
      return { body: store.draft }
    }
  /** A booking is made: the server removes the person's draft with it. */
  const madeBy =
    (store: Store, booking_number: string | number = 'BK-000002') =>
    () => {
      store.draft = null
      return { status: 201, body: { id: 'b2', booking_number } }
    }
  const bookingRoutes = (post: Routes[string], store: Store = { draft: null }): Routes =>
    routes(false, {
      [`${P}/leads?limit=50`]: { body: { items: [lead], next_cursor: null } },
      [`${P}/units?status=open&limit=100`]: {
        body: { items: [unit], total: 1, limit: 200, offset: 0 },
      },
      [`${P}/bookings`]: post,
      [`${P}/bookings/terms`]: {
        body: {
          terms: ['First term.', 'Second term.'],
          custom: false,
          aos_days: 15,
          aos_share_percent: 20,
          cancellation_charge: '200000.00',
        },
      },
      [`${P}/bookings/b2/owner-details`]: { body: ownerDetails(false) },
      [DRAFTS]: draftRoute(store),
    })

  const open = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Add booking/ }))
    // The form opens once the server has said whether there is a saved draft.
    await screen.findByRole('navigation', { name: 'Booking steps' })
    return screen.getByRole('dialog', { name: 'New booking' })
  }
  const next = (modal: HTMLElement) =>
    fireEvent.click(within(modal).getByRole('button', { name: /Continue/ }))
  // Submit is offered only on the last step, so go there first.
  const submit = (modal: HTMLElement) => {
    fireEvent.click(within(modal).getByRole('button', { name: /^5 / }))
    fireEvent.click(within(modal).getByRole('button', { name: /Submit booking/ }))
  }
  const type = (modal: HTMLElement, label: string | RegExp, value: string) =>
    fireEvent.change(within(modal).getByLabelText(label), { target: { value } })
  const posts = (calls: Call[]) => callsTo(calls, `${P}/bookings`, 'POST')

  /**
   * Step 1: pick the lead and the unit. PAN is mandatory, so the first applicant (filled from the
   * lead) is given one on step 2 when that step asks for it, and the form goes back to step 1.
   */
  const pickLeadAndUnit = async (modal: HTMLElement) => {
    fireEvent.click(await within(modal).findByRole('option', { name: /Meera Iyer/ }))
    await within(modal).findByRole('option', { name: /B-0502/ })
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Unit (available only)' }), {
      target: { value: 'u9' },
    })
    next(modal)
    const pan = within(modal).queryAllByLabelText(/^PAN/)[0]
    if (pan) fireEvent.change(pan, { target: { value: 'abcde1234f' } })
    fireEvent.click(within(modal).getByRole('button', { name: /Back/ }))
  }
  /**
   * Walk to the review step with a corpus fund and a booking amount, and tick the terms. A role
   * without a permission does not see that part of the form.
   */
  const fillToReview = async (
    modal: HTMLElement,
    { deposit = true, reference = true }: { deposit?: boolean; reference?: boolean } = {},
  ) => {
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    if (deposit) type(modal, 'Corpus fund (₹)', '50000')
    next(modal)
    type(modal, 'Booking amount (₹)', '100000')
    if (reference) type(modal, /^Cheque no\./, '123456')
    next(modal)
    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
  }

  it('is switched on for a role that may book, and still off for one that may not', async () => {
    signInWith(['owners:view', 'sales:edit'])
    mockApi(routes(false))
    renderAt('/owners/bookings')
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add booking/ })).toBeEnabled()
  })

  it('walks the five steps with the lead filled in and the cost sheet worked out', async () => {
    signInWith(EVERYTHING)
    mockApi(bookingRoutes(madeBy({ draft: null })))
    renderAt('/owners/bookings')
    const modal = await open()
    expect(
      within(modal)
        .getAllByRole('button', { name: /^\d / })
        .map((b) => b.textContent),
    ).toEqual([
      '1 Lead & unit',
      '2 Applicants',
      '3 Cost sheet',
      '4 Booking payment',
      '5 Review & terms',
    ])
    // The first step cannot move on until a lead and a unit are chosen, and Submit is kept for
    // the last step.
    expect(within(modal).getByRole('button', { name: /Continue/ })).toBeDisabled()
    expect(within(modal).queryByRole('button', { name: /Submit booking/ })).toBeNull()

    await pickLeadAndUnit(modal)
    next(modal)
    const first = within(modal).getByRole('region', { name: 'Applicant 01' })
    expect(within(first).getByLabelText(/^Full name/)).toHaveValue('Meera Iyer')
    expect(within(first).getByLabelText(/^Mobile/)).toHaveValue('+919811122233')
    expect(within(first).getByLabelText('Email')).toHaveValue('meera@example.com')
    fireEvent.change(within(first).getByLabelText(/^Mobile/), {
      target: { value: '231013858959568' },
    })
    expect(within(first).getByText('Enter a valid mobile number')).toBeInTheDocument()
    fireEvent.change(within(first).getByLabelText(/^Mobile/), {
      target: { value: '98111 22233' },
    })
    fireEvent.change(within(first).getByLabelText('Date of birth'), {
      target: { value: '1990-05-01' },
    })
    expect(within(first).getByLabelText('Age')).not.toHaveValue('')
    fireEvent.click(within(modal).getByRole('switch', { name: /Applicant 02/ }))
    expect(within(modal).getByRole('region', { name: 'Applicant 02' })).toBeInTheDocument()

    next(modal)
    expect(within(modal).getByLabelText('Unit cost (₹)')).toHaveValue('9500000')
    expect(within(modal).getByLabelText('Super built-up area (sq ft)')).toHaveValue('1450')
    const summary = within(modal).getByRole('complementary', { name: 'Cost summary' })
    expect(summary).toHaveTextContent('Subtotal₹95,00,000')
    expect(summary).toHaveTextContent('GST (5%)₹4,75,000')
    expect(summary).toHaveTextContent('Grand total₹99,75,000')
    expect(summary).toHaveTextContent('AOS needs 20% = ₹19,95,000')

    next(modal)
    fireEvent.change(within(modal).getByLabelText('Booking amount (₹)'), {
      target: { value: '100000' },
    })
    expect(within(modal).getByText('Balance to be paid for AOS').parentElement).toHaveTextContent(
      '₹18,95,000',
    )
    // The mode, reference, bank and date are saved now, so nothing says they are not.
    expect(within(modal).getByRole('combobox', { name: 'Mode' })).toBeInTheDocument()
    expect(within(modal).queryByText(/not stored yet/)).toBeNull()
    next(modal)
    expect(within(modal).getByText('B-0502')).toBeInTheDocument()
    expect(within(modal).getByText('Terms & conditions')).toBeInTheDocument()
    expect(within(modal).queryByText(/not stored yet/)).toBeNull()
    expect(within(modal).queryByRole('button', { name: /Continue/ })).toBeNull()
    expect(within(modal).getByRole('button', { name: /Submit booking/ })).toBeInTheDocument()
  })

  it('offers a visible uploader for the applicant photo, and lets it be removed', async () => {
    signInWith(EVERYTHING)
    mockApi(bookingRoutes(madeBy({ draft: null })))
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    const first = within(modal).getByRole('region', { name: 'Applicant 01' })
    expect(
      within(first).getByRole('button', { name: "Upload the applicant's photo" }),
    ).toBeInTheDocument()
    const photo = new File(['png'], 'meera.png', { type: 'image/png' })
    fireEvent.change(within(first).getByTestId('file-input'), { target: { files: [photo] } })
    expect(within(first).getByText('meera.png')).toBeInTheDocument()
    fireEvent.click(within(first).getByRole('button', { name: 'Remove' }))
    expect(within(first).queryByText('meera.png')).toBeNull()
    expect(
      within(first).getByRole('button', { name: "Upload the applicant's photo" }),
    ).toBeInTheDocument()
  })

  it('makes the booking, its buyers, deposits and receipt with one request, and opens it', async () => {
    signInWith(EVERYTHING)
    const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    const first = within(modal).getByRole('region', { name: 'Applicant 01' })
    fireEvent.change(within(first).getByRole('combobox', { name: 'Salutation' }), {
      target: { value: 'Ms' },
    })
    fireEvent.change(within(first).getByRole('combobox', { name: 'Relation' }), {
      target: { value: 'Daughter of' },
    })
    type(first, 'Son/Daughter/Wife of (name)', 'Ravi Iyer')
    type(first, 'Date of birth', '1990-05-01')
    type(first, /^PAN/, 'abcde1234f')
    type(first, 'Aadhaar no.', '123456789012')
    type(first, /^Mobile/, '98111 22233')
    type(first, 'Landmark', 'Near the park')
    type(first, 'Correspondence address', '12 MG Road')
    type(first, 'City', 'Pune')
    type(first, 'State', 'MH')
    type(first, 'Postal code', '411001')
    fireEvent.click(within(modal).getByRole('switch', { name: /Applicant 02/ }))
    const second = within(modal).getByRole('region', { name: 'Applicant 02' })
    type(second, /^Full name/, 'Karan Iyer')
    fireEvent.change(within(second).getByRole('combobox', { name: 'Relation' }), {
      target: { value: 'Husband of' },
    })
    type(second, /^Mobile/, '98111 22244')
    type(second, /^PAN/, 'fghij5678k')
    next(modal)
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Car parking' }), {
      target: { value: 'Back to back' },
    })
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Basement' }), {
      target: { value: 'B2' },
    })
    type(modal, 'Slots', '2')
    type(modal, /^Parking amount/, '200000')
    type(modal, 'Corpus fund (₹)', '50000')
    type(modal, 'Caution deposit (₹)', '25000')
    next(modal)
    type(modal, 'Booking amount (₹)', '100000')
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
      target: { value: 'CHEQUE' },
    })
    type(modal, /^Cheque no\./, '123456')
    type(modal, 'Bank', 'HDFC Bank')
    type(modal, /^Payment date/, '2026-11-19')
    next(modal)
    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Applicant 1' }))
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Sales' }))
    type(modal, 'Internal notes', 'Wants an east view')
    submit(modal)
    expect(await screen.findByText('Booking BK-000002 created')).toBeInTheDocument()

    // One request, with every part of the form in it and nothing the server works out.
    expect(posts(calls)).toHaveLength(1)
    expect(bodyOf(posts(calls)[0])).toEqual({
      unit_id: 'u9',
      lead_id: 'l1',
      booked_on: TODAY,
      applicants: [
        {
          full_name: 'Meera Iyer',
          salutation: 'Ms',
          relation_type: 'daughter_of',
          relative_name: 'Ravi Iyer',
          date_of_birth: '1990-05-01',
          pan: 'ABCDE1234F',
          aadhaar_last4: '9012',
          phone: '+919811122233',
          email: 'meera@example.com',
          address_line: '12 MG Road',
          landmark: 'Near the park',
          city: 'Pune',
          state: 'MH',
          postal_code: '411001',
        },
        {
          full_name: 'Karan Iyer',
          relation_type: 'husband_of',
          pan: 'FGHIJ5678K',
          phone: '+919811122244',
        },
      ],
      cost: {
        unit_cost: '9500000.00',
        gst_rate: '5.00',
        parking: { type: 'back_to_back', level: 'B2', slots: 2, amount: '200000.00' },
        corpus_fund: '50000.00',
        caution_deposit: '25000.00',
      },
      payment: {
        amount: '100000.00',
        mode: 'cheque',
        reference: '123456',
        instrument_date: '2026-11-19',
        received_on: '2026-11-19',
        drawee_bank: 'HDFC Bank',
      },
      terms: {
        accepted: true,
        signed: true,
        signatures: ['applicant_1', 'sales'],
        notes: 'Wants an east view',
      },
    })
    expect(headerOf(posts(calls)[0], 'Idempotency-Key')).toMatch(/^[0-9a-f]{32}$/)
    expect(String(posts(calls)[0].init.body)).not.toMatch(/discount|charge_lines|token_amount/)
    expect(String(posts(calls)[0].init.body)).not.toContain('123456789012')
    // The booking made the customers, buyers and details itself: no other call for them.
    expect(callsTo(calls, '/customers', 'POST')).toHaveLength(0)
    expect(
      calls.filter((c) => /\/customers/.test(c.url) && (c.init.method ?? 'GET') !== 'GET'),
    ).toEqual([])
    expect(calls.filter((c) => /\/(parties|details)$/.test(c.url))).toHaveLength(0)
    expect(callsTo(calls, `${P}/units/transitions`, 'POST')).toHaveLength(0)

    // The booking is opened and the list is loaded again.
    expect(
      await screen.findByRole('dialog', { name: /Booking #1001/ }, { timeout: 3000 }),
    ).toBeInTheDocument()
    expect(callsTo(calls, BOOKINGS).length).toBeGreaterThanOrEqual(2)
  })

  it('shows a numeric booking number the old way', async () => {
    signInWith(EVERYTHING)
    mockApi(bookingRoutes(madeBy({ draft: null }, 1002)))
    renderAt('/owners/bookings')
    const modal = await open()
    await fillToReview(modal)
    submit(modal)
    expect(await screen.findByText('Booking #1002 created')).toBeInTheDocument()
  })

  it('sends a lowered unit cost and the parking as they are, and no discount or charge lines', async () => {
    signInWith(EVERYTHING)
    const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    fireEvent.change(within(modal).getByLabelText('Unit cost (₹)'), {
      target: { value: '9000000' },
    })
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Car parking' }), {
      target: { value: 'Side by side' },
    })
    // An error, once shown, is part of the shared field's label, so match the start of it.
    fireEvent.change(within(modal).getByLabelText(/^Parking amount/), {
      target: { value: '200000' },
    })
    next(modal)
    next(modal)
    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
    submit(modal)
    await waitFor(() => expect(posts(calls)).toHaveLength(1))
    const body = bodyOf(posts(calls)[0]) as Record<string, unknown>
    expect(body.cost).toEqual({
      unit_cost: '9000000.00',
      gst_rate: '5.00',
      parking: { type: 'side_by_side', level: 'B1', slots: 1, amount: '200000.00' },
    })
    expect(body).not.toHaveProperty('discount_amount')
    expect(body).not.toHaveProperty('charge_lines')
    expect(body).not.toHaveProperty('payment')
    expect(body).not.toHaveProperty('token_amount')
  })

  it('does not accept a unit cost above the listed price, and goes to the step that is wrong', async () => {
    signInWith(['owners:view', 'inventory:book'])
    const { calls } = mockApi(bookingRoutes({ status: 201, body: { id: 'b2', booking_number: 1 } }))
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    fireEvent.change(within(modal).getByLabelText('Unit cost (₹)'), {
      target: { value: '9600000' },
    })
    expect(
      within(modal).getByText(/cannot be more than the unit’s listed price/),
    ).toBeInTheDocument()
    fireEvent.click(within(modal).getByRole('button', { name: /^5 / }))
    submit(modal)
    // Submit jumps back to the first step that has a problem and marks it.
    expect(await within(modal).findByLabelText(/^Unit cost/)).toBeInTheDocument()
    expect(within(modal).getByRole('button', { name: /^3 / })).toHaveAttribute(
      'aria-current',
      'step',
    )
    expect(posts(calls)).toHaveLength(0)
  })

  it('needs the terms accepted, and shows why the server refused', async () => {
    signInWith(['owners:view', 'inventory:book'])
    const { calls } = mockApi(
      bookingRoutes({
        status: 409,
        body: apiError('conflict', 'The unit is not available for booking.'),
      }),
    )
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    next(modal)
    next(modal)
    submit(modal)
    expect(
      await within(modal).findByText('The customer must accept the terms and conditions'),
    ).toBeInTheDocument()
    expect(posts(calls)).toHaveLength(0)

    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
    submit(modal)
    expect(await within(modal).findByRole('alert')).toHaveTextContent(
      'The unit is not available for booking.',
    )
    // A retry of the same request keeps its key, so it can never make a second booking.
    submit(modal)
    await waitFor(() => expect(posts(calls)).toHaveLength(2))
    const [first, second] = posts(calls)
    expect(headerOf(second, 'Idempotency-Key')).toBe(headerOf(first, 'Idempotency-Key'))
  })

  it('gives an edited form a new key', async () => {
    signInWith(EVERYTHING)
    const { calls } = mockApi(
      bookingRoutes({ status: 409, body: apiError('conflict', 'The unit is not available.') }),
    )
    renderAt('/owners/bookings')
    const modal = await open()
    await fillToReview(modal)
    submit(modal)
    await within(modal).findByRole('alert')
    fireEvent.change(within(modal).getByLabelText('Internal notes'), { target: { value: 'x' } })
    submit(modal)
    await waitFor(() => expect(posts(calls)).toHaveLength(2))
    const [first, second] = posts(calls)
    expect(headerOf(second, 'Idempotency-Key')).not.toBe(headerOf(first, 'Idempotency-Key'))
  })

  describe('by permission', () => {
    it('sends the amount as the token, and hides the payment details, without finance:payments', async () => {
      signInWith(['owners:view', 'owners:edit', 'inventory:book'])
      const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
      renderAt('/owners/bookings')
      const modal = await open()
      await pickLeadAndUnit(modal)
      next(modal)
      next(modal)
      next(modal)
      type(modal, 'Booking amount (₹)', '100000')
      expect(within(modal).queryByRole('combobox', { name: 'Mode' })).toBeNull()
      expect(within(modal).queryByLabelText(/^Cheque no\./)).toBeNull()
      expect(within(modal).queryByLabelText('Bank')).toBeNull()
      expect(within(modal).queryByLabelText('Payment date')).toBeNull()
      expect(
        within(modal).getByText(
          'Recording the payment needs permission to record payments; the amount is saved as the token.',
        ),
      ).toBeInTheDocument()
      next(modal)
      expect(within(modal).queryByText('Mode')).toBeNull()
      fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
      submit(modal)
      expect(await screen.findByText('Booking BK-000002 created')).toBeInTheDocument()
      const body = bodyOf(posts(calls)[0]) as Record<string, unknown>
      expect(body.token_amount).toBe('100000.00')
      expect(body).not.toHaveProperty('payment')
      // The applicants still go, because the role may edit owners.
      expect(body.applicants).toEqual([
        {
          full_name: 'Meera Iyer',
          pan: 'ABCDE1234F',
          phone: '+919811122233',
          email: 'meera@example.com',
        },
      ])
    })

    it('sends no applicants or deposits, and asks for none, without owners:edit', async () => {
      signInWith(['owners:view', 'inventory:book', 'finance:payments'])
      const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
      renderAt('/owners/bookings')
      const modal = await open()
      await pickLeadAndUnit(modal)
      next(modal)
      expect(
        within(modal).getByText(/Saving applicants needs permission to edit owners/),
      ).toHaveTextContent('Meera Iyer')
      expect(within(modal).queryByLabelText(/^Full name/)).toBeNull()
      expect(within(modal).queryByRole('switch', { name: /Applicant 02/ })).toBeNull()
      next(modal)
      expect(within(modal).queryByLabelText('Corpus fund (₹)')).toBeNull()
      expect(within(modal).queryByLabelText('Caution deposit (₹)')).toBeNull()
      expect(
        within(modal).getByRole('complementary', { name: 'Cost summary' }),
      ).not.toHaveTextContent('Corpus fund')
      next(modal)
      type(modal, 'Booking amount (₹)', '100000')
      type(modal, /^Cheque no\./, '123456')
      next(modal)
      fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
      submit(modal)
      expect(await screen.findByText('Booking BK-000002 created')).toBeInTheDocument()
      const body = bodyOf(posts(calls)[0]) as Record<string, unknown>
      expect(body).not.toHaveProperty('applicants')
      expect(body.cost).toEqual({ unit_cost: '9500000.00', gst_rate: '5.00' })
      expect(body.payment).toMatchObject({
        amount: '100000.00',
        mode: 'cheque',
        reference: '123456',
      })
    })
  })

  describe('payment rules', () => {
    it('needs a reference for a cheque and its date, but not for cash', async () => {
      signInWith(EVERYTHING)
      const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
      renderAt('/owners/bookings')
      const modal = await open()
      await fillToReview(modal, { reference: false })
      submit(modal)
      // The form goes back to the payment step and says what is missing.
      expect(await within(modal).findByText('Enter the cheque number')).toBeInTheDocument()
      expect(within(modal).getByRole('button', { name: /^4 / })).toHaveAttribute(
        'aria-current',
        'step',
      )
      type(modal, /^Cheque no\./, '123456')
      type(modal, /^Payment date/, '')
      expect(within(modal).getByText('Enter the date on the cheque')).toBeInTheDocument()
      fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
        target: { value: 'DEMAND DRAFT' },
      })
      expect(within(modal).getByText('Enter the date on the demand draft')).toBeInTheDocument()
      fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
        target: { value: 'UPI' },
      })
      expect(within(modal).getByText('Enter the payment date')).toBeInTheDocument()
      fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
        target: { value: 'NEFT / RTGS' },
      })
      type(modal, /^Payment date/, TODAY)
      type(modal, /^Reference no\./, '')
      expect(
        within(modal).getByText('Enter the reference number (UTR or transaction id)'),
      ).toBeInTheDocument()
      fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
        target: { value: 'CASH' },
      })
      expect(within(modal).queryByText(/Enter the/)).toBeNull()
      expect(posts(calls)).toHaveLength(0)
      submit(modal)
      await waitFor(() => expect(posts(calls)).toHaveLength(1))
      expect(bodyOf(posts(calls)[0])).toMatchObject({
        payment: { amount: '100000.00', mode: 'cash', received_on: TODAY },
      })
    })

    it('maps the other modes to the ones the server knows', async () => {
      signInWith(EVERYTHING)
      const { calls } = mockApi(bookingRoutes(madeBy({ draft: null })))
      renderAt('/owners/bookings')
      const modal = await open()
      await fillToReview(modal)
      fireEvent.click(within(modal).getByRole('button', { name: /^4 / }))
      fireEvent.change(within(modal).getByRole('combobox', { name: 'Mode' }), {
        target: { value: 'NEFT / RTGS' },
      })
      type(modal, 'Bank', 'ICICI Bank')
      submit(modal)
      await waitFor(() => expect(posts(calls)).toHaveLength(1))
      expect(bodyOf(posts(calls)[0])).toMatchObject({
        payment: {
          mode: 'bank_transfer',
          reference: '123456',
          drawee_bank: 'ICICI Bank',
          received_on: TODAY,
        },
      })
      expect((bodyOf(posts(calls)[0]) as { payment: object }).payment).not.toHaveProperty(
        'instrument_date',
      )
    })
  })

  describe('matching customers', () => {
    const match = {
      customer_id: 'c1',
      full_name: 'Meera I.',
      phone: '+919811122233',
      email: 'meera@example.com',
      kyc_status: 'submitted',
      matched_on: ['phone'],
    }
    const duplicates = {
      error: {
        code: 'possible_duplicates',
        message: 'Customers with the same phone or email already exist.',
        details: [match],
        request_id: 'req-1',
      },
    }

    it('shows who matched, uses that customer, and sends its id on the next submit', async () => {
      signInWith(EVERYTHING)
      let count = 0
      const store: Store = { draft: null }
      const { calls } = mockApi(
        bookingRoutes(
          () => (++count === 1 ? { status: 409, body: duplicates } : madeBy(store)()),
          store,
        ),
      )
      renderAt('/owners/bookings')
      const modal = await open()
      await fillToReview(modal)
      submit(modal)

      // The wizard stays open on the applicants step, with the match and nothing created.
      const panel = await within(modal).findByRole('alert', { name: 'Matching customers' })
      expect(panel).toHaveTextContent('A customer with the same phone or email already exists')
      expect(within(panel).getByText('Meera I.')).toBeInTheDocument()
      expect(panel).toHaveTextContent('+919811122233')
      expect(panel).toHaveTextContent('meera@example.com')
      expect(panel).toHaveTextContent('KYC submitted')
      expect(within(modal).getByRole('button', { name: /^2 / })).toHaveAttribute(
        'aria-current',
        'step',
      )
      expect(screen.queryByText(/Booking .* created/)).toBeNull()

      fireEvent.click(within(panel).getByRole('button', { name: 'Use this customer' }))
      expect(within(modal).queryByRole('alert', { name: 'Matching customers' })).toBeNull()
      expect(within(modal).getByText(/This applicant is an existing customer/)).toBeInTheDocument()
      submit(modal)
      expect(await screen.findByText('Booking BK-000002 created')).toBeInTheDocument()

      expect(posts(calls)).toHaveLength(2)
      const [first, second] = posts(calls)
      expect(first.init.body).not.toContain('customer_id')
      expect((bodyOf(second) as { applicants: unknown[] }).applicants).toEqual([
        { full_name: 'Meera Iyer', customer_id: 'c1' },
      ])
      // The request changed, so it is a new one.
      expect(headerOf(second, 'Idempotency-Key')).not.toBe(headerOf(first, 'Idempotency-Key'))
    })

    it('can be dismissed, and a customer can be set aside again', async () => {
      signInWith(EVERYTHING)
      mockApi(bookingRoutes({ status: 409, body: duplicates }))
      renderAt('/owners/bookings')
      const modal = await open()
      await fillToReview(modal)
      submit(modal)
      const panel = await within(modal).findByRole('alert', { name: 'Matching customers' })
      fireEvent.click(within(panel).getByRole('button', { name: 'Dismiss' }))
      expect(within(modal).queryByRole('alert', { name: 'Matching customers' })).toBeNull()

      submit(modal)
      fireEvent.click(await within(modal).findByRole('button', { name: 'Use this customer' }))
      fireEvent.click(within(modal).getByRole('button', { name: 'Use a new customer instead' }))
      expect(within(modal).queryByText(/This applicant is an existing customer/)).toBeNull()
    })
  })

  describe('the draft on the server', () => {
    it('saves the form and holds the unit, keeps no PAN, and resumes or discards it', async () => {
      signInWith(['owners:view', 'owners:edit', 'inventory:book'])
      const store: Store = { draft: null }
      const { calls } = mockApi(bookingRoutes(madeBy(store), store))
      renderAt('/owners/bookings')
      let modal = await open()
      await pickLeadAndUnit(modal)
      next(modal)
      type(modal, /^PAN/, 'abcde1234f')
      type(modal, 'Aadhaar no.', '123456789012')
      type(modal, 'Landmark', 'Near the park')
      fireEvent.click(within(modal).getByRole('button', { name: 'Save draft' }))
      expect(await screen.findByText('Draft saved. The unit is held for you.')).toBeInTheDocument()
      expect(screen.queryByRole('dialog', { name: 'New booking' })).toBeNull()

      // The server holds the unit while it saves: the browser makes no call to Inventory.
      const [put] = callsTo(calls, DRAFTS, 'PUT')
      const sent = bodyOf(put) as {
        lead_id: string
        unit_id: string
        form: { fields: { applicants: Record<string, string>[] }; lead: unknown; unit: unknown }
      }
      expect(sent).toMatchObject({ lead_id: 'l1', unit_id: 'u9' })
      expect(sent.form.fields.applicants[0]).toMatchObject({
        fullName: 'Meera Iyer',
        landmark: 'Near the park',
      })
      expect(sent.form.lead).toMatchObject({ id: 'l1' })
      expect(sent.form.unit).toMatchObject({ id: 'u9', number: 'B-0502' })
      expect(String(put.init.body)).not.toMatch(/ABCDE1234F/i)
      expect(String(put.init.body)).not.toContain('123456789012')
      expect(String(put.init.body)).not.toMatch(/"pan"|"aadhaar"/)
      expect(callsTo(calls, `${P}/units/transitions`, 'POST')).toHaveLength(0)
      // Nothing about a draft is kept in the browser any more.
      expect(storedOtherThanProject()).toEqual([])

      // Opening the form again brings the draft back, with the held unit chosen.
      modal = await open()
      expect(callsTo(calls, DRAFTS, 'GET').length).toBeGreaterThanOrEqual(2)
      expect(within(modal).getByText(/Continuing your saved draft/)).toBeInTheDocument()
      expect(within(modal).queryByText(/hold on this unit has ended/)).toBeNull()
      expect(within(modal).getByRole('combobox', { name: 'Unit (available only)' })).toHaveValue(
        'u9',
      )
      next(modal)
      expect(within(modal).getByLabelText(/^Full name/)).toHaveValue('Meera Iyer')
      expect(within(modal).getByLabelText('Landmark')).toHaveValue('Near the park')
      expect(within(modal).getByLabelText(/^PAN/)).toHaveValue('')
      expect(within(modal).getByLabelText('Aadhaar no.')).toHaveValue('')

      fireEvent.click(within(modal).getByRole('button', { name: 'Discard draft' }))
      expect(await screen.findByText('Draft discarded')).toBeInTheDocument()
      expect(callsTo(calls, DRAFTS, 'DELETE')).toHaveLength(1)
      expect(callsTo(calls, `${P}/units/transitions`, 'POST')).toHaveLength(0)
      expect(within(modal).queryByText(/Continuing your saved draft/)).toBeNull()
      expect(within(modal).getByRole('combobox', { name: 'Unit (available only)' })).toHaveValue('')
      expect(storedOtherThanProject()).toEqual([])
    })

    it('says when the hold on the unit has ended', async () => {
      signInWith(EVERYTHING)
      const store: Store = {
        draft: {
          lead_id: 'l1',
          unit_id: 'u9',
          form: {},
          unit_held: false,
          hold_expires_at: null,
          updated_at: '2026-11-22T10:00:00Z',
        },
      }
      mockApi(bookingRoutes(madeBy(store), store))
      renderAt('/owners/bookings')
      const modal = await open()
      expect(within(modal).getByText(/Continuing your saved draft/)).toBeInTheDocument()
      expect(within(modal).getByRole('alert')).toHaveTextContent(
        'The hold on this unit has ended. Check that the unit is still available',
      )
    })

    it('shows the server message and stays open when the unit cannot be held', async () => {
      signInWith(EVERYTHING)
      const { calls } = mockApi({
        ...bookingRoutes(madeBy({ draft: null })),
        [DRAFTS]: (init) =>
          (init.method ?? 'GET') === 'PUT'
            ? { status: 409, body: apiError('conflict', 'This unit is held by someone else.') }
            : { body: null },
      })
      renderAt('/owners/bookings')
      const modal = await open()
      await pickLeadAndUnit(modal)
      fireEvent.click(within(modal).getByRole('button', { name: 'Save draft' }))
      expect(await within(modal).findByRole('alert')).toHaveTextContent(
        'This unit is held by someone else.',
      )
      expect(screen.getByRole('dialog', { name: 'New booking' })).toBeInTheDocument()
      expect(screen.queryByText(/Draft saved/)).toBeNull()
      expect(callsTo(calls, DRAFTS, 'PUT')).toHaveLength(1)
    })

    it('leaves the removal of the draft to the booking', async () => {
      signInWith(EVERYTHING)
      const store: Store = { draft: null }
      const { calls } = mockApi(bookingRoutes(madeBy(store), store))
      renderAt('/owners/bookings')
      let modal = await open()
      await pickLeadAndUnit(modal)
      fireEvent.click(within(modal).getByRole('button', { name: 'Save draft' }))
      await screen.findByText('Draft saved. The unit is held for you.')
      expect(store.draft).not.toBeNull()

      modal = await open()
      next(modal)
      // A draft never keeps the PAN, so it is asked for again.
      type(modal, /^PAN/, 'abcde1234f')
      next(modal)
      next(modal)
      next(modal)
      fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
      submit(modal)
      expect(await screen.findByText('Booking BK-000002 created')).toBeInTheDocument()
      // The server drops the draft when it makes the booking; the browser asks for nothing more.
      expect(store.draft).toBeNull()
      expect(callsTo(calls, DRAFTS, 'DELETE')).toHaveLength(0)
      expect(callsTo(calls, DRAFTS, 'PUT')).toHaveLength(1)
      expect(bodyOf(posts(calls)[0])).toMatchObject({ unit_id: 'u9', lead_id: 'l1' })
    })

    it('does not open the form over a draft it could not check', async () => {
      signInWith(EVERYTHING)
      let tries = 0
      mockApi({
        ...bookingRoutes(madeBy({ draft: null })),
        [DRAFTS]: () =>
          ++tries === 1
            ? { status: 500, body: apiError('server_error', 'The server is busy.') }
            : { body: null },
      })
      renderAt('/owners/bookings')
      fireEvent.click(await screen.findByRole('button', { name: /Add booking/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent('could not be checked')
      expect(screen.queryByRole('navigation', { name: 'Booking steps' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      expect(await screen.findByRole('navigation', { name: 'Booking steps' })).toBeInTheDocument()
    })
  })
})

describe('Owner directory', () => {
  it('shows the send-update button switched off, because nothing can be sent yet', async () => {
    signInWith(['owners:view', 'owners:notify'])
    mockApi(routes(false))
    renderAt('/owners/directory')
    await screen.findByRole('button', { name: 'Open Asha Rao' })
    const send = screen.getByRole('button', { name: /Send update to owners/ })
    expect(send).toBeDisabled()
    expect(send).toHaveAttribute('title', expect.stringContaining('Not available yet'))
    fireEvent.click(send)
    expect(screen.queryByText(/Update sent/)).not.toBeInTheDocument()
  })

  it('lists owners and opens the first one with profile, units, payments and documents', async () => {
    const { calls } = mockApi(
      routes(false, { '/customers/export?project_id=pid&format=csv': { body: 'csv' } }),
    )
    renderAt('/owners/directory')
    expect(await screen.findByRole('button', { name: 'Open Asha Rao' })).toBeInTheDocument()
    const panel = await screen.findByLabelText('Asha Rao details')
    const tabs = within(panel).getByRole('tablist', { name: 'Owner sections' })
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Profile', 'Units', 'Payments', 'Documents0'])
    expect(within(panel).getByText('••••••234F')).toBeInTheDocument()
    // What the booking form now keeps on the customer.
    expect(within(panel).getByText('Salutation').nextElementSibling).toHaveTextContent('Ms')
    expect(within(panel).getByText('Relation').nextElementSibling).toHaveTextContent(
      'Daughter of Mohan Rao',
    )
    expect(within(panel).getByText('Landmark').nextElementSibling).toHaveTextContent(
      'Near the park',
    )
    expect(within(panel).queryByRole('button', { name: 'Reveal' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Add owner/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Send update/ })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Erase personal data' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Export/ }))
    fireEvent.click(screen.getByRole('button', { name: 'CSV (.csv)' }))
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled())
    expect(callsTo(calls, '/customers/export?project_id=pid&format=csv')).toHaveLength(1)
  })

  it('offers the possible duplicates, then adds the owner anyway with the same key', async () => {
    signInWith(['owners:view', 'owners:edit'])
    let posts = 0
    const { calls } = mockApi(
      routes(false, {
        '/customers': () =>
          ++posts === 1
            ? {
                status: 409,
                body: {
                  error: {
                    code: 'possible_duplicates',
                    message: 'Customers with the same phone or email already exist.',
                    details: [
                      {
                        customer_id: 'c1',
                        full_name: 'Asha Rao',
                        phone: '+919876543210',
                        email: 'asha@example.com',
                        kyc_status: 'submitted',
                        matched_on: ['phone'],
                      },
                    ],
                    request_id: 'req-1',
                  },
                },
              }
            : { status: 201, body: customer({ id: 'c9', full_name: 'Kiran Rao', version: 1 }) },
        '/customers/c9': { body: customerDetail({ id: 'c9', full_name: 'Kiran Rao' }) },
      }),
    )
    renderAt('/owners/directory')
    fireEvent.click(await screen.findByRole('button', { name: /Add owner/ }))
    const drawer = screen.getByRole('dialog', { name: 'Add owner' })
    fireEvent.change(within(drawer).getByLabelText(/Full name/), { target: { value: 'Kiran Rao' } })
    fireEvent.change(within(drawer).getByLabelText(/^Phone/), { target: { value: '9876543210' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add owner' }))

    const matches = await within(drawer).findByRole('list', { name: 'Possible duplicates' })
    expect(within(matches).getByText('Asha Rao')).toBeInTheDocument()
    expect(within(matches).getByText(/same phone/)).toBeInTheDocument()
    expect(within(matches).getByRole('button', { name: 'Use this owner' })).toBeInTheDocument()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add as a new owner anyway' }))

    expect(await screen.findByText('Kiran Rao added')).toBeInTheDocument()
    const [first, second] = callsTo(calls, '/customers', 'POST')
    expect(bodyOf(first)).toEqual({
      full_name: 'Kiran Rao',
      phone: '9876543210',
      is_nri: false,
      allow_duplicates: false,
    })
    expect(bodyOf(second)).toMatchObject({ allow_duplicates: true })
    expect(headerOf(first, 'Idempotency-Key')).toMatch(/^[A-Za-z0-9_-]{8,60}$/)
    expect(headerOf(second, 'Idempotency-Key')).toBe(headerOf(first, 'Idempotency-Key'))
    expect(await screen.findByLabelText('Kiran Rao details')).toBeInTheDocument()
  })

  it('opens the existing owner instead of adding a duplicate', async () => {
    signInWith(['owners:view', 'owners:edit'])
    mockApi(
      routes(false, {
        '/customers': {
          status: 409,
          body: {
            error: {
              code: 'duplicate_pan',
              message: 'A customer with this PAN already exists.',
              details: [{ customer_id: 'c1', full_name: 'Asha Rao', pan_last4: '234F' }],
              request_id: 'req-1',
            },
          },
        },
      }),
    )
    renderAt('/owners/directory?owner=c1')
    fireEvent.click(await screen.findByRole('button', { name: /Add owner/ }))
    const drawer = screen.getByRole('dialog', { name: 'Add owner' })
    fireEvent.change(within(drawer).getByLabelText(/Full name/), { target: { value: 'A Rao' } })
    fireEvent.change(within(drawer).getByLabelText(/^PAN/), { target: { value: 'abcde1234f' } })
    fireEvent.click(within(drawer).getByRole('button', { name: 'Add owner' }))
    fireEvent.click(await within(drawer).findByRole('button', { name: /Open Asha Rao/ }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add owner' })).toBeNull())
    expect(screen.getByLabelText('Asha Rao details')).toBeInTheDocument()
  })

  it('edits the salutation, relation and landmark of an owner', async () => {
    signInWith(['owners:view', 'owners:edit'])
    const { calls } = mockApi(
      routes(false, {
        '/customers/c1': (init) => ({
          body:
            init.method === 'PATCH'
              ? customer({ landmark: 'Near the temple', version: 4 })
              : customerDetail(),
        }),
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    fireEvent.click(within(panel).getByRole('button', { name: 'Edit profile' }))
    expect(within(panel).getByLabelText('Landmark')).toHaveValue('Near the park')
    expect(within(panel).getByLabelText('Salutation')).toHaveValue('Ms')
    expect(within(panel).getByRole('combobox', { name: 'Relation' })).toHaveValue('daughter_of')
    fireEvent.change(within(panel).getByLabelText('Landmark'), {
      target: { value: 'Near the temple' },
    })
    fireEvent.change(within(panel).getByRole('combobox', { name: 'Relation' }), {
      target: { value: 'wife_of' },
    })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save owner' }))
    expect(await screen.findByText('Owner saved')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, '/customers/c1', 'PATCH')[0])).toEqual({
      landmark: 'Near the temple',
      relation_type: 'wife_of',
      version: 3,
    })
  })

  it('verifies submitted KYC and shows the new status', async () => {
    signInWith(['owners:view', 'owners:verify_kyc'])
    const { calls } = mockApi(
      routes(false, {
        '/customers/c1/actions': {
          body: { customer: customer({ kyc_status: 'verified', version: 4 }), pan: null },
        },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    expect(within(panel).queryByRole('button', { name: 'Submit KYC for review' })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Verify KYC' }))
    expect(await screen.findByText('KYC verified', { selector: '[role="status"]' })).toBeVisible()
    await waitFor(() =>
      expect(within(panel).queryByRole('button', { name: 'Verify KYC' })).toBeNull(),
    )
    expect(within(panel).getAllByText('KYC verified').length).toBeGreaterThan(0)
    expect(bodyOf(callsTo(calls, '/customers/c1/actions', 'POST')[0])).toEqual({
      action: 'verify_kyc',
      version: 3,
    })
  })

  it('needs a note to reject KYC, and hides KYC review without the permission', async () => {
    signInWith(['owners:view', 'owners:verify_kyc'])
    const { calls } = mockApi(
      routes(false, {
        '/customers/c1/actions': {
          body: { customer: customer({ kyc_status: 'rejected', kyc_note: 'Blurred PAN' }) },
        },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    fireEvent.click(within(panel).getByRole('button', { name: 'Reject KYC' }))
    const confirm = within(panel).getByRole('button', { name: 'Reject with this note' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(panel).getByLabelText('Reason for rejecting'), {
      target: { value: 'Blurred PAN' },
    })
    fireEvent.click(confirm)
    expect(await within(panel).findByText('Note: Blurred PAN')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, '/customers/c1/actions', 'POST')[0])).toEqual({
      action: 'reject_kyc',
      version: 3,
      note: 'Blurred PAN',
    })
  })

  it('reveals the full PAN for a moment, and explains the rate limit', async () => {
    signInWith(['owners:view', 'owners:reveal_pan'])
    let reveals = 0
    mockApi(
      routes(false, {
        '/customers/c1/actions': () =>
          ++reveals === 1
            ? { body: { customer: customer(), pan: 'ABCDE1234F' } }
            : {
                status: 429,
                body: apiError('rate_limited', 'Too many requests. Try again later.'),
                headers: { 'Retry-After': '1800' },
              },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    fireEvent.click(within(panel).getByRole('button', { name: 'Reveal' }))
    expect(await within(panel).findByText('ABCDE1234F')).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Hide' }))
    expect(within(panel).queryByText('ABCDE1234F')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Reveal' }))
    expect(
      await within(panel).findByText('You have revealed too many PANs. Try again in 30 min.'),
    ).toBeInTheDocument()
  })

  it('shows documents still being scanned without a download, and uploads KYC files', async () => {
    signInWith(['owners:view', 'owners:edit'])
    let uploaded = false
    const { calls } = mockApi(
      routes(false, {
        '/documents?customer_id=c1&limit=50': () => ({
          body: {
            items: [
              ...(uploaded ? [doc('d3', 'photo.png', 'pending')] : []),
              doc('d1', 'pan.pdf', 'pending'),
              doc('d2', 'address.pdf', 'clean'),
            ],
            next_cursor: 'page-2',
          },
        }),
        '/documents?customer_id=c1&cursor=page-2&limit=50': {
          body: { items: [doc('d0', 'old-passport.pdf', 'clean')], next_cursor: null },
        },
        '/documents/d2/download': {
          status: 409,
          body: apiError('document_not_ready', 'The file has not passed the virus scan yet.'),
        },
        '/documents': () => {
          uploaded = true
          return { status: 201, body: doc('d3', 'photo.png', 'pending') }
        },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    fireEvent.click(within(panel).getByRole('tab', { name: /Documents/ }))

    expect(await within(panel).findByText('Scanning')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Download pan.pdf' })).toBeDisabled()
    expect(within(panel).getByText(/once the virus scan has passed/)).toBeInTheDocument()

    fireEvent.click(within(panel).getByRole('button', { name: 'Download address.pdf' }))
    expect(await screen.findByText(/address.pdf is still being checked/)).toBeInTheDocument()

    const file = new File(['%PDF-1.4'], 'photo.png', { type: 'image/png' })
    fireEvent.change(within(panel).getByRole('combobox', { name: 'Document type' }), {
      target: { value: 'kyc_photo' },
    })
    fireEvent.change(within(panel).getByTestId('file-input'), { target: { files: [file] } })
    expect(await within(panel).findByText('photo.png')).toBeInTheDocument()
    const form = callsTo(calls, '/documents', 'POST')[0].init.body as FormData
    expect(form.get('doc_type')).toBe('kyc_photo')
    expect(form.get('customer_id')).toBe('c1')
    expect(form.get('booking_id')).toBeNull()
    expect((form.get('file') as File).name).toBe('photo.png')

    fireEvent.click(within(panel).getByRole('button', { name: 'Load more documents' }))
    expect(await within(panel).findByText('old-passport.pdf')).toBeInTheDocument()
    expect(within(panel).queryByRole('button', { name: 'Load more documents' })).toBeNull()
  })

  it('explains an upload the server refuses for its size or a missing length', async () => {
    signInWith(['owners:view', 'owners:edit'])
    let posts = 0
    mockApi(
      routes(false, {
        '/documents': () =>
          ++posts === 1
            ? { status: 413, body: apiError('payload_too_large', 'The file is too large.') }
            : {
                status: 411,
                body: apiError('length_required', 'Send the upload with a Content-Length.'),
              },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    fireEvent.click(within(panel).getByRole('tab', { name: /Documents/ }))
    const input = await within(panel).findByTestId('file-input')
    const scan = new File(['%PDF-1.4'], 'scan.pdf', { type: 'application/pdf' })

    fireEvent.change(input, { target: { files: [scan] } })
    expect(await within(panel).findByRole('alert')).toHaveTextContent(
      'scan.pdf is larger than 10 MB.',
    )
    fireEvent.change(input, { target: { files: [scan] } })
    await waitFor(() =>
      expect(within(panel).getByRole('alert')).toHaveTextContent(
        'the browser did not send its size',
      ),
    )
    expect(within(panel).getByText('No documents yet')).toBeInTheDocument()
  })

  it('erases an archived owner after the retention period, behind a confirmation', async () => {
    signInWith(['owners:view', 'owners:edit', 'owners:manage_templates'])
    let erased = false
    let tries = 0
    const archived = () =>
      customer({
        archived: true,
        erased,
        full_name: erased ? 'Erased customer' : 'Asha Rao',
        phone: erased ? null : '+919876543210',
        version: erased ? 4 : 3,
      })
    const { calls } = mockApi(
      routes(false, {
        '/customers/c1': () => ({ body: { ...customerDetail(), ...archived() } }),
        '/customers/c1/actions': () => {
          if (++tries === 1) {
            return {
              status: 409,
              body: apiError(
                'conflict',
                'The retention period has not ended; erasure is possible from 01 Jan 2034.',
              ),
            }
          }
          erased = true
          return { body: { customer: archived() } }
        },
      }),
    )
    renderAt('/owners/directory')
    const panel = await screen.findByLabelText('Asha Rao details')
    expect(within(panel).getByRole('button', { name: 'Restore' })).toBeInTheDocument()
    fireEvent.click(within(panel).getByRole('button', { name: 'Erase personal data' }))
    const confirm = screen.getByRole('dialog', { name: 'Erase personal data' })
    expect(callsTo(calls, '/customers/c1/actions', 'POST')).toHaveLength(0)

    fireEvent.click(within(confirm).getByRole('button', { name: 'Erase personal data' }))
    expect(await within(confirm).findByRole('alert')).toHaveTextContent(
      'erasure is possible from 01 Jan 2034',
    )
    fireEvent.click(within(confirm).getByRole('button', { name: 'Erase personal data' }))

    const gone = await screen.findByLabelText('Erased customer details')
    expect(screen.queryByRole('dialog', { name: 'Erase personal data' })).toBeNull()
    expect(within(gone).getByText(/personal data was erased/)).toBeInTheDocument()
    for (const name of ['Edit profile', 'Restore', 'Archive', 'Erase personal data']) {
      expect(within(gone).queryByRole('button', { name })).toBeNull()
    }
    expect(bodyOf(callsTo(calls, '/customers/c1/actions', 'POST')[1])).toEqual({
      action: 'erase',
      version: 3,
    })
  })

  it('shows the server message when the owners cannot be loaded', async () => {
    mockApi(
      routes(false, {
        [CUSTOMERS]: { status: 500, body: apiError('internal_error', 'The database is down.') },
      }),
    )
    renderAt('/owners/directory')
    expect(await screen.findByText('The database is down.')).toBeInTheDocument()
  })
})
