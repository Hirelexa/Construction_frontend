import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signInAs(roleLabel: string, permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Test User',
      email: 'test@acme.test',
      organization: 'Acme Builders',
      roleLabel,
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: permissions },
    },
    'tok',
    600,
  )
}

const CONTRACTOR = [
  'hrms:worker_submit',
  'hrms:invoice_submit',
  'hrms:payment_track',
  'hrms:wage_view',
  'hrms:muster_view',
]

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])
const sent = (calls: Call[], suffix: string, method: string) =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

const SUMMARY = {
  contractors: 1,
  active_workers: 4,
  pending_workers: 1,
  deployed_workers: 3,
  active_work_orders: 1,
  documents_to_renew: 2,
  musters_in_review: 1,
  billable_musters: 2,
  billable_amount: '1840.00',
  open_invoices: 0,
  outstanding_amount: '0.00',
  open_replacements: 0,
  open_disputes: 0,
}
const PROFILE = [
  {
    id: 'c1',
    name: 'Apex Masonry',
    trade: 'Masonry',
    contact_person: null,
    phone: null,
    status: 'active',
  },
]

const billable = (id: string, date: string, wage: string, order = 'o1', orderNo = 'WO-001') => ({
  id,
  work_order_id: order,
  work_order_no: orderNo,
  project_name: 'Cedar',
  work_date: date,
  worker_count: 1,
  total_wage: wage,
})

describe('Contractor workspace', () => {
  beforeEach(() => {
    endSession()
    setProjects([{ id: 'p1', name: 'Cedar', subtitle: 'Pune' }])
    resetProject()
    window.localStorage.clear()
  })
  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  it('opens a contractor on their dashboard with KPIs and linked accounts table', async () => {
    signInAs('Member', CONTRACTOR)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/summary': { body: SUMMARY },
      '/hrms/contractor/profile': { body: PROFILE },
    })
    renderAt('/hrms')

    expect(screen.getByRole('navigation', { name: 'HRMS navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Contractor portal' })).not.toBeInTheDocument()
    const accountsRegion = await screen.findByRole('region', { name: 'Linked contractor accounts' })
    const accountsTable = within(accountsRegion).getByRole('table')
    expect(within(accountsTable).getByText('Apex Masonry')).toBeInTheDocument()
    expect(within(accountsTable).getByText('Masonry')).toBeInTheDocument()
    expect(within(accountsTable).getByText('Active')).toBeInTheDocument()
    expect(screen.queryByText('Needs your attention')).not.toBeInTheDocument()
    expect(screen.queryByText('Labour contractor')).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/contractor/home')
  })

  it('sends unknown contractor paths back to the dashboard', async () => {
    // Relative links here used to stack up (/home/documents/home/...) until React gave up.
    signInAs('Member', CONTRACTOR)
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/summary': {
        body: { ...SUMMARY, open_replacements: 1, open_disputes: 1 },
      },
      '/hrms/contractor/profile': { body: PROFILE },
    })
    renderAt('/hrms/contractor/no-such-page')

    const accountsRegion = await screen.findByRole('region', { name: 'Linked contractor accounts' })
    expect(within(accountsRegion).getByText('Apex Masonry')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/contractor/home')
  })

  it('registers a custom trade for HR review and lists workers in a table', async () => {
    signInAs('Member', CONTRACTOR)
    const worker = {
      id: 'w1',
      worker_code: 'CW-000001',
      contractor_id: 'c1',
      full_name: 'Mina Thomas',
      mobile: null,
      trade_id: null,
      trade_name: 'Tile setter',
      skill_level: 'semi-skilled',
      experience_years: null,
      status: 'pending_verification',
      created_at: '2026-12-09T08:00:00Z',
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/profile': {
        body: [{ ...PROFILE[0], contact_person: 'Anil Verma' }],
      },
      '/hrms/contractor/trades': {
        body: [{ id: 't1', code: 'MASON', name: 'Mason', skill_category: null }],
      },
      '/hrms/contractor/workers?contractor_id=c1&limit=20&offset=0': { body: page([worker]) },
      '/hrms/contractor/workers': { status: 201, body: worker },
    })
    renderAt('/hrms/contractor/workers')

    expect(await screen.findByLabelText('Contractor')).toHaveValue('c1')
    expect(screen.getByText('Anil Verma')).toBeInTheDocument()
    const trade = screen.getByLabelText('Trade')
    const tradeOptions = within(trade).getAllByRole('option')
    expect(tradeOptions[tradeOptions.length - 1]).toHaveTextContent('Custom')
    fireEvent.change(trade, { target: { value: '__custom_trade__' } })
    expect(trade).toHaveValue('__custom_trade__')
    fireEvent.change(await screen.findByLabelText(/Custom trade/), {
      target: { value: 'Tile setter' },
    })
    fireEvent.change(screen.getByLabelText('Worker name'), {
      target: { value: 'Mina Thomas' },
    })
    const skill = screen.getByRole('combobox', { name: /Skill level/ })
    expect(within(skill).getAllByRole('option')).toHaveLength(3)
    fireEvent.change(skill, { target: { value: 'semi-skilled' } })

    const table = await screen.findByRole('table')
    expect(screen.queryByText('1 worker')).not.toBeInTheDocument()
    expect(within(table).getByText('Mina Thomas')).toBeInTheDocument()
    expect(within(table).getByText('Tile setter')).toBeInTheDocument()
    expect(within(table).getByText('Semi-skilled')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Register worker' }))
    await waitFor(() => expect(sent(calls, '/hrms/contractor/workers', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/contractor/workers', 'POST')[0])).toMatchObject({
      contractor_id: 'c1',
      full_name: 'Mina Thomas',
      trade_id: null,
      custom_trade_name: 'Tile setter',
      skill_level: 'semi-skilled',
    })
  })

  it('lists contractor worker documents clearly across all workers in a table with Add document modal', async () => {
    signInAs('Member', CONTRACTOR)
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/workers?limit=20&offset=0': {
        body: page([
          {
            id: 'w1',
            worker_code: 'CW-AAB3ACC59893',
            contractor_id: 'c1',
            full_name: 'Raju',
            mobile: null,
            trade_id: null,
            trade_name: 'Steel Work',
            skill_level: 'skilled',
            experience_years: null,
            status: 'active',
            created_at: '2026-12-01T00:00:00Z',
          },
          {
            id: 'w2',
            worker_code: 'CW-BB000002',
            contractor_id: 'c1',
            full_name: 'Sita',
            mobile: null,
            trade_id: null,
            trade_name: 'Masonry',
            skill_level: 'skilled',
            experience_years: null,
            status: 'active',
            created_at: '2026-12-02T00:00:00Z',
          },
        ]),
      },
      '/hrms/workforce/workers/w1/documents': {
        body: [
          {
            id: 'd1',
            worker_id: 'w1',
            document_type: 'Identity proof',
            document_number: '288414382842',
            issue_date: null,
            expiry_date: null,
            file_key: 'k1',
            verification_status: 'verified',
            verified_at: '2026-12-02T00:00:00Z',
            expired: false,
          },
        ],
      },
      '/hrms/workforce/workers/w2/documents': {
        body: [
          {
            id: 'd2',
            worker_id: 'w2',
            document_type: 'Medical fitness',
            document_number: 'MED-99',
            issue_date: null,
            expiry_date: null,
            file_key: null,
            verification_status: 'pending',
            verified_at: null,
            expired: false,
          },
        ],
      },
    })

    renderAt('/hrms/contractor/documents')
    const table = await screen.findByRole('table')
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual([
      'Worker',
      'Document',
      'Document number',
      'Issued on',
      'Expires on',
      'Status',
      'File',
    ])
    expect(within(table).getByText('Raju')).toBeInTheDocument()
    expect(within(table).getByText('Sita')).toBeInTheDocument()
    expect(within(table).getByText('288414382842')).toBeInTheDocument()
    expect(within(table).getByText('MED-99')).toBeInTheDocument()
    expect(within(table).getByText('Verified')).toBeInTheDocument()
    expect(within(table).getByText('Pending')).toBeInTheDocument()

    // Inline form is moved into a modal opened by the top-right Add document button.
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add document' }))
    const dialog = await screen.findByRole('dialog', { name: 'Add worker document' })
    expect(within(dialog).getByLabelText('Worker')).toBeInTheDocument()
    expect(calls.some((c) => c.url.endsWith('/hrms/workforce/workers/w2/documents'))).toBe(true)
  })

  it('totals the chosen muster rolls, blocks a negative net, and sends the declared amount', async () => {
    signInAs('Member', CONTRACTOR)
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/contractor/billable-musters': {
        body: [
          billable('m1', '2026-12-06', '1040.00'),
          billable('m2', '2026-12-07', '800.00'),
          billable('m3', '2026-12-07', '500.00', 'o2', 'WO-002'),
        ],
      },
      '/hrms/invoices?limit=20&offset=0': { body: page([]) },
      '/hrms/payments?limit=20&offset=0': { body: page([]) },
      '/hrms/invoices': { status: 201, body: { id: 'i1' } },
    })
    renderAt('/hrms/contractor/invoices')

    await screen.findByLabelText(/Muster roll 6 Dec/)
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    fireEvent.click(screen.getAllByRole('checkbox')[1])
    // Rolls of another work order are locked once one is chosen.
    expect(screen.getAllByRole('checkbox')[2]).toBeDisabled()
    expect(screen.getAllByText('₹1,840.00').length).toBeGreaterThan(0)

    fireEvent.change(screen.getByLabelText(/Invoice number/), { target: { value: 'INV-9' } })
    fireEvent.change(screen.getByLabelText('Retention'), { target: { value: '5000' } })
    expect(
      screen.getByText('Retention and deductions are more than the invoice amount.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Submit invoice' })).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Retention'), { target: { value: '184' } })
    fireEvent.change(screen.getByLabelText(/Tax/), { target: { value: '100' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit invoice' }))
    await waitFor(() => expect(sent(calls, '/hrms/invoices', 'POST')).toHaveLength(1))
    const body = JSON.parse(String(sent(calls, '/hrms/invoices', 'POST')[0].init.body))
    expect(body).toMatchObject({
      invoice_no: 'INV-9',
      work_order_id: 'o1',
      muster_roll_ids: ['m1', 'm2'],
      declared_amount: '1840.00',
      retention: '184',
      tax: '100',
    })
  })
})

const REQUEST = {
  id: 'r1',
  contractor_name: 'Apex Masonry',
  project_name: 'Cedar',
  work_order_no: 'WO-001',
  allocation_id: 'a1',
  worker_id: 'w1',
  worker_code: 'W-0001',
  worker_name: 'Ravi Kumar',
  substitute_worker_id: 'w2',
  substitute_worker_code: 'W-0002',
  substitute_worker_name: 'Mohan Lal',
  reason_code: 'absconded',
  reason: 'Left site without notice',
  needed_from: '2026-12-09',
  status: 'requested',
  created_at: '2026-12-08T10:00:00Z',
  decided_at: null,
  decision_note: null,
}

describe('Replacement requests in the HR workforce page', () => {
  beforeEach(() => {
    endSession()
    setProjects([{ id: 'p1', name: 'Cedar', subtitle: 'Pune' }])
    resetProject()
    window.localStorage.clear()
  })
  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  const routes = (decide: Record<string, unknown> = {}) => ({
    '/projects?limit=20&offset=0': { body: PROJECTS },
    '/hrms/workforce/workers?limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/inbox-counts': {
      body: { workers_to_verify: 0, documents_expiring: 0, muster_rolls_to_verify: 0 },
    },
    '/hrms/workforce/trades?limit=20&offset=0': { body: page([]) },
    '/hrms/workforce/contractors?limit=20&offset=0': { body: page([]) },
    '/hrms/work-sites': { body: [] },
    '/hrms/workforce/replacements?limit=20&offset=0': { body: page([REQUEST]) },
    ...decide,
  })

  it('lets HR approve a request', async () => {
    signInAs('HR Manager', [
      'hrms:view',
      'hrms:manage',
      'hrms:worker_verify',
      'hrms:allocation_manage',
    ])
    const { calls } = mockApi(
      routes({
        '/hrms/workforce/replacements/r1/decision': { body: { ...REQUEST, status: 'approved' } },
      }),
    )
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Replacements/ }))
    expect(await screen.findByText(/Left site without notice/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/replacements/r1/decision', 'POST')).toHaveLength(1),
    )
    const body = JSON.parse(
      String(sent(calls, '/hrms/workforce/replacements/r1/decision', 'POST')[0].init.body),
    )
    expect(body).toEqual({ approve: true, note: null })
  })

  it('asks HR for a reason before rejecting, and shows a site manager the list read-only', async () => {
    signInAs('HR Manager', [
      'hrms:view',
      'hrms:manage',
      'hrms:worker_verify',
      'hrms:allocation_manage',
    ])
    const { calls } = mockApi(
      routes({
        '/hrms/workforce/replacements/r1/decision': { body: { ...REQUEST, status: 'rejected' } },
      }),
    )
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Replacements/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    const reason = screen.getByLabelText('Reason for rejecting')
    fireEvent.change(reason, { target: { value: 'Replacement is not ready' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm rejection' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/replacements/r1/decision', 'POST')).toHaveLength(1),
    )
    expect(
      JSON.parse(
        String(sent(calls, '/hrms/workforce/replacements/r1/decision', 'POST')[0].init.body),
      ),
    ).toEqual({ approve: false, note: 'Replacement is not ready' })
  })

  it('shows a site manager the requests without the decision buttons', async () => {
    signInAs('Member', ['hrms:view', 'hrms:allocation_manage', 'hrms:attendance_record'])
    mockApi(routes())
    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('tab', { name: /Replacements/ }))
    const row = (await screen.findByText(/Left site without notice/)).closest('li') as HTMLElement
    expect(within(row).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })
})
