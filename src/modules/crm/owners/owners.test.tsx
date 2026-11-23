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
  full_name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '+919876543210',
  alternate_phone: null,
  date_of_birth: '1985-04-02',
  address_line: '12 MG Road',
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

  it('says so when the project does not exist in the backend', async () => {
    mockApi({ [PROJECTS]: { body: { items: [], total: 0, limit: 100, offset: 0 } } })
    renderAt('/owners/bookings')
    expect(await screen.findByText(/is not set up in the backend yet/)).toBeInTheDocument()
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
  const bookingRoutes = (post: Routes[string]): Routes =>
    routes(false, {
      [`${P}/leads?limit=50`]: { body: { items: [lead], next_cursor: null } },
      [`${P}/units?status=open&limit=200`]: {
        body: { items: [unit], total: 1, limit: 200, offset: 0 },
      },
      [`${P}/bookings`]: post,
      [`${P}/bookings/b2/owner-details`]: { body: ownerDetails(false) },
      '/customers': { status: 201, body: customer({ id: 'c9', full_name: 'Meera Iyer' }) },
      [`${P}/bookings/b2/parties`]: { body: [] },
      [`${P}/bookings/b2/details`]: { body: { ...EXTENDED, version: 1 } },
      [`${P}/units/transitions`]: {
        body: { action: 'hold', changed: 1, skipped: 0, changed_units: [], skipped_units: [] },
      },
    })

  const open = async () => {
    fireEvent.click(await screen.findByRole('button', { name: /Add booking/ }))
    return screen.findByRole('dialog', { name: 'New booking' })
  }
  const next = (modal: HTMLElement) =>
    fireEvent.click(within(modal).getByRole('button', { name: /Next/ }))
  const submit = (modal: HTMLElement) =>
    fireEvent.click(within(modal).getByRole('button', { name: /Submit booking/ }))

  /** Step 1: pick the lead and the unit. */
  const pickLeadAndUnit = async (modal: HTMLElement) => {
    fireEvent.click(await within(modal).findByRole('option', { name: /Meera Iyer/ }))
    await within(modal).findByRole('option', { name: /B-0502/ })
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Unit (available only)' }), {
      target: { value: 'u9' },
    })
  }
  /** Walk to the review step, with a booking amount, and tick the terms. */
  const fillToReview = async (modal: HTMLElement) => {
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    fireEvent.change(within(modal).getByLabelText('Corpus fund (₹)'), {
      target: { value: '50000' },
    })
    next(modal)
    fireEvent.change(within(modal).getByLabelText('Booking amount (₹)'), {
      target: { value: '100000' },
    })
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
    signInWith(['owners:view', 'inventory:book'])
    mockApi(bookingRoutes({ status: 201, body: { id: 'b2', booking_number: 1002 } }))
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
    // Only Submit and Save draft are offered until a lead and a unit are chosen.
    expect(within(modal).queryByRole('button', { name: /Next/ })).toBeNull()
    expect(within(modal).getByRole('button', { name: /Submit booking/ })).toBeDisabled()

    await pickLeadAndUnit(modal)
    next(modal)
    const first = within(modal).getByRole('region', { name: 'Applicant 01' })
    expect(within(first).getByLabelText('Full name')).toHaveValue('Meera Iyer')
    expect(within(first).getByLabelText('Mobile')).toHaveValue('+919811122233')
    expect(within(first).getByLabelText('Email')).toHaveValue('meera@example.com')
    fireEvent.change(within(first).getByLabelText('Mobile'), {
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
    next(modal)
    expect(within(modal).getByText('B-0502')).toBeInTheDocument()
    expect(within(modal).getByText('Terms & conditions')).toBeInTheDocument()
    expect(within(modal).queryByRole('button', { name: /Next/ })).toBeNull()
  })

  it('makes the booking, saves the applicants and opens it', async () => {
    signInWith(['owners:view', 'owners:edit', 'inventory:book'])
    const { calls } = mockApi(
      bookingRoutes({ status: 201, body: { id: 'b2', booking_number: 1002 } }),
    )
    renderAt('/owners/bookings')
    const modal = await open()
    await fillToReview(modal)
    submit(modal)
    expect(await screen.findByText(/Booking #1002 created/)).toBeInTheDocument()

    const [post] = callsTo(calls, `${P}/bookings`, 'POST')
    expect(bodyOf(post)).toEqual({
      unit_id: 'u9',
      lead_id: 'l1',
      token_amount: '100000',
      booked_on: new Date().toISOString().slice(0, 10),
      charge_lines: [{ name: 'GST (5%)', amount: '475000.00' }],
    })
    expect(headerOf(post, 'Idempotency-Key')).toMatch(/^[0-9a-f]{32}$/)

    expect(bodyOf(callsTo(calls, '/customers', 'POST')[0])).toMatchObject({
      full_name: 'Meera Iyer',
      phone: '+919811122233',
      email: 'meera@example.com',
      source_lead_id: 'l1',
    })
    expect(bodyOf(callsTo(calls, `${P}/bookings/b2/parties`, 'PUT')[0])).toEqual({
      parties: [{ customer_id: 'c9', role: 'primary', share_percent: '100.00' }],
    })
    expect(bodyOf(callsTo(calls, `${P}/bookings/b2/details`, 'PATCH')[0])).toEqual({
      corpus_fund: '50000.00',
      maintenance_deposit: '0.00',
      version: 0,
    })
    // The booking is opened and the list is loaded again.
    expect(
      await screen.findByRole('dialog', { name: /Booking #1001/ }, { timeout: 3000 }),
    ).toBeInTheDocument()
    expect(callsTo(calls, BOOKINGS).length).toBeGreaterThanOrEqual(2)
  })

  it('sends a lowered unit cost as a discount and parking as a charge line', async () => {
    signInWith(['owners:view', 'inventory:book'])
    const { calls } = mockApi(
      bookingRoutes({ status: 201, body: { id: 'b2', booking_number: 1002 } }),
    )
    renderAt('/owners/bookings')
    const modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    next(modal)
    fireEvent.change(within(modal).getByLabelText('Unit cost (₹)'), {
      target: { value: '9000000' },
    })
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Car parking' }), {
      target: { value: 'Covered parking' },
    })
    // An error, once shown, is part of the shared field's label, so match the start of it.
    fireEvent.change(within(modal).getByLabelText(/^Parking amount/), {
      target: { value: '200000' },
    })
    next(modal)
    next(modal)
    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
    submit(modal)
    await waitFor(() => expect(callsTo(calls, `${P}/bookings`, 'POST')).toHaveLength(1))
    expect(bodyOf(callsTo(calls, `${P}/bookings`, 'POST')[0])).toMatchObject({
      discount_amount: '500000.00',
      charge_lines: [
        { name: 'Car parking (covered parking)', amount: '200000.00' },
        { name: 'GST (5%)', amount: '460000.00' },
      ],
    })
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
    expect(callsTo(calls, `${P}/bookings`, 'POST')).toHaveLength(0)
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
    expect(callsTo(calls, `${P}/bookings`, 'POST')).toHaveLength(0)

    fireEvent.click(within(modal).getByLabelText(/has read and accepted the terms/))
    submit(modal)
    expect(await within(modal).findByRole('alert')).toHaveTextContent(
      'The unit is not available for booking.',
    )
    // A retry of the same request keeps its key, so it can never make a second booking.
    submit(modal)
    await waitFor(() => expect(callsTo(calls, `${P}/bookings`, 'POST')).toHaveLength(2))
    const [first, second] = callsTo(calls, `${P}/bookings`, 'POST')
    expect(headerOf(second, 'Idempotency-Key')).toBe(headerOf(first, 'Idempotency-Key'))
  })

  it('holds the unit for a saved draft, keeps no PAN, and resumes or discards it', async () => {
    signInWith(['owners:view', 'inventory:book'])
    const { calls } = mockApi(bookingRoutes({ status: 201, body: { id: 'b2', booking_number: 1 } }))
    renderAt('/owners/bookings')
    let modal = await open()
    await pickLeadAndUnit(modal)
    next(modal)
    fireEvent.change(within(modal).getByLabelText('PAN'), { target: { value: 'abcde1234f' } })
    fireEvent.click(within(modal).getByRole('button', { name: 'Save draft' }))
    expect(await screen.findByText('Draft saved. The unit is held for you.')).toBeInTheDocument()
    expect(bodyOf(callsTo(calls, `${P}/units/transitions`, 'POST')[0])).toEqual({
      action: 'hold',
      unit_ids: ['u9'],
      note: 'Booking draft',
    })
    expect(screen.queryByRole('dialog', { name: 'New booking' })).toBeNull()
    const saved = Object.entries(window.localStorage).find(([k]) => k.includes('booking-draft'))
    expect(saved?.[1]).toContain('Meera Iyer')
    expect(saved?.[1]).not.toMatch(/ABCDE1234F/i)

    modal = await open()
    expect(within(modal).getByText(/Continuing your saved draft/)).toBeInTheDocument()
    // The held unit is still the chosen one although it is no longer open.
    expect(within(modal).getByRole('combobox', { name: 'Unit (available only)' })).toHaveValue('u9')
    fireEvent.click(within(modal).getByRole('button', { name: 'Discard draft' }))
    expect(await screen.findByText('Draft discarded')).toBeInTheDocument()
    expect(
      callsTo(calls, `${P}/units/transitions`, 'POST').map(
        (c) => (bodyOf(c) as { action: string }).action,
      ),
    ).toEqual(['hold', 'release'])
    expect(Object.keys(window.localStorage).some((k) => k.includes('booking-draft'))).toBe(false)
  })
})

describe('Owner directory', () => {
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
