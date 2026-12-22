import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { mockApi, type Call } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signIn(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'HR Manager',
      projects: 'All projects',
      permissions,
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: permissions },
    },
    'tok',
    600,
  )
}

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])
const sent = (calls: Call[], suffix: string, method: string) =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

describe('Contract workforce and site attendance', () => {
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

  it('lets HR verify a pending worker', async () => {
    signIn(['hrms:worker_verify'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/workers?limit=20&offset=0': {
        body: page([
          {
            id: 'w1',
            worker_code: 'W-000001',
            contractor_id: 'c1',
            full_name: 'Ravi Kumar',
            trade_id: 't1',
            mobile: null,
            skill_level: null,
            status: 'pending_verification',
            verified_at: null,
            created_at: '2026-12-01T00:00:00Z',
          },
        ]),
      },
      '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/trades?limit=20&offset=0': {
        body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
      },
      '/hrms/workforce/contractors?limit=20&offset=0': { body: page([]) },
      '/work-sites': { body: [] },
      '/hrms/workforce/workers/w1/verify': { body: { id: 'w1', status: 'active' } },
    })

    renderAt('/hrms/workforce')
    expect(await screen.findByRole('link', { name: 'Workers & deployments' })).toHaveAttribute(
      'href',
      '/hrms/workforce',
    )
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.getByText('Pending verification')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add worker' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/workers/w1/verify', 'POST')).toHaveLength(1),
    )
  })

  it('registers a worker with a custom trade and skill level', async () => {
    signIn(['hrms:view', 'hrms:worker_initiate'])
    const worker = {
      id: 'w2',
      worker_code: 'W-000002',
      contractor_id: 'c1',
      full_name: 'Nina Thomas',
      trade_id: null,
      custom_trade_name: 'Boxer',
      mobile: null,
      skill_level: 'semi-skilled',
      status: 'pending_verification',
      verified_at: null,
      created_at: '2026-12-01T00:00:00Z',
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/workers?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/workers': { status: 201, body: worker },
      '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/trades?limit=20&offset=0': {
        body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
      },
      '/hrms/workforce/contractors?limit=20&offset=0': {
        body: page([{ id: 'c1', name: 'Apex Masonry', trade: 'Masonry', status: 'active' }]),
      },
      '/work-sites': { body: [] },
    })

    renderAt('/hrms/workforce')
    fireEvent.click(await screen.findByRole('button', { name: 'Add worker' }))
    fireEvent.change(screen.getByLabelText('Worker full name'), {
      target: { value: 'Nina Thomas' },
    })
    fireEvent.change(screen.getByLabelText('Worker contractor'), {
      target: { value: 'c1' },
    })
    fireEvent.change(screen.getByLabelText('Worker trade'), {
      target: { value: '__custom_trade__' },
    })
    fireEvent.change(screen.getByLabelText('Worker custom trade'), {
      target: { value: 'Boxer' },
    })
    fireEvent.change(screen.getByLabelText('Worker skill level'), {
      target: { value: 'semi-skilled' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Register worker' }))

    await waitFor(() => expect(sent(calls, '/hrms/workforce/workers', 'POST')).toHaveLength(1))
    expect(
      JSON.parse(String(sent(calls, '/hrms/workforce/workers', 'POST')[0].init.body)),
    ).toMatchObject({
      contractor_id: 'c1',
      full_name: 'Nina Thomas',
      trade_id: null,
      custom_trade_name: 'Boxer',
      skill_level: 'semi-skilled',
    })
  })

  it('lets HR block an active worker with a reason and shows the HR inbox', async () => {
    signIn(['hrms:view', 'hrms:worker_verify'])
    const worker = {
      id: 'w1',
      worker_code: 'W-000001',
      contractor_id: 'c1',
      full_name: 'Ravi Kumar',
      trade_id: 't1',
      mobile: null,
      skill_level: null,
      id_type: 'aadhaar',
      id_last4: '9012',
      status: 'active',
      verified_at: null,
      created_at: '2026-12-01T00:00:00Z',
      compliance_status: 'expired',
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/workers?limit=20&offset=0': { body: page([worker]) },
      '/hrms/workforce/work-orders?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/trades?limit=20&offset=0': {
        body: page([{ id: 't1', code: 'MASON', name: 'Mason', status: 'active' }]),
      },
      '/hrms/workforce/contractors?limit=20&offset=0': { body: page([]) },
      '/work-sites': { body: [] },
      '/hrms/workforce/inbox-counts': {
        body: {
          workers_to_verify: 2,
          muster_rolls_to_verify: 0,
          overtime_to_verify: 0,
          documents_expiring: 3,
          invoices_to_verify: 0,
        },
      },
      '/hrms/workforce/workers/w1/block': { body: { ...worker, status: 'blocked' } },
    })

    renderAt('/hrms/workforce')
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument()
    expect(screen.getByText('•••• 9012')).toBeInTheDocument()
    expect(screen.getByText('expired')).toBeInTheDocument()
    expect(await screen.findByText(/2 workers to verify/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Block' }))
    const confirm = screen.getByRole('button', { name: 'Confirm' })
    expect(confirm).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Status change reason'), {
      target: { value: 'Fake ID' },
    })
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(sent(calls, '/hrms/workforce/workers/w1/block', 'POST')).toHaveLength(1),
    )
    expect(
      JSON.parse(String(sent(calls, '/hrms/workforce/workers/w1/block', 'POST')[0].init.body)),
    ).toEqual({
      reason: 'Fake ID',
    })
  })

  it('takes a submitted muster roll through HR verification and shows it needs a lock', async () => {
    signIn(['hrms:muster_view', 'hrms:muster_verify', 'hrms:muster_lock'])
    const muster = (status: string) => ({
      id: 'm1',
      work_order_id: 'o1',
      shift_id: 's1',
      work_date: '2026-12-01',
      status,
      worker_count: 3,
      present_count: 2,
      absent_count: 1,
      half_day_count: 0,
      total_overtime_hours: '2',
      total_wage: '2400.00',
      return_reason: null,
      version: 1,
      lines: null,
    })
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/site/muster-rolls?limit=100': { body: page([muster('submitted')]) },
      '/hrms/site/muster-rolls/m1/verify': { body: muster('hr_verified') },
    })

    renderAt('/hrms/site-attendance')
    expect(await screen.findByText('2 present · 1 absent · 0 half')).toBeInTheDocument()
    expect(screen.getByText('₹2,400')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Lock' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/site/muster-rolls/m1/verify', 'POST')).toHaveLength(1),
    )
  })

  it('shows contractor PAN as the last four and reveals it only with permission', async () => {
    signIn(['hrms:view', 'hrms:labour', 'hrms:sensitive_reveal'])
    const contractor = {
      id: 'c1',
      name: 'Apex Masonry',
      trade: 'Masonry',
      contact_person: null,
      phone: null,
      registration_no: null,
      status: 'active',
      contractor_code: 'CT-001',
      company_name: null,
      contractor_type: 'labour_supplier',
      email: null,
      address: null,
      pan_last4: '1234',
      gstin: null,
      registration_valid_to: null,
      bank_beneficiary: null,
      bank_name: null,
      bank_ifsc: null,
      bank_account_last4: null,
      authorised_representative: null,
      escalation_contact: null,
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/labour/contractors?limit=20&offset=0': { body: page([contractor]) },
      '/hrms/labour/contractors/c1/reveal': { body: { field: 'pan', value: 'ABCDE1234F' } },
    })

    renderAt('/hrms/contractors')
    expect(await screen.findByText('Apex Masonry')).toBeInTheDocument()
    expect(screen.getByText(/•••••1234/)).toBeInTheDocument()
    expect(screen.queryByText('ABCDE1234F')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reveal PAN' }))
    expect(await screen.findByTestId('revealed-value')).toHaveTextContent('ABCDE1234F')
    expect(sent(calls, '/hrms/labour/contractors/c1/reveal', 'POST')).toHaveLength(1)
  })

  it('has no access page for someone without site permissions', async () => {
    signIn(['hrms:view'])
    mockApi({ '/projects?limit=20&offset=0': { body: PROJECTS } })
    renderAt('/hrms/site-attendance')
    expect(await screen.findByText('You do not have access to site attendance')).toBeInTheDocument()
  })

  it('shows contractor names and active work sites to a Site Manager in Workers & deployments', async () => {
    signIn(['hrms:worker_initiate', 'hrms:allocation_manage', 'hrms:attendance_record'])
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/workforce/workers?limit=20&offset=0': {
        body: page([
          {
            id: 'w1',
            worker_code: 'W-000001',
            contractor_id: 'c1',
            full_name: 'Raju',
            trade_id: 't1',
            mobile: null,
            skill_level: 'skilled',
            status: 'active',
            verified_at: '2026-12-01T00:00:00Z',
            created_at: '2026-12-01T00:00:00Z',
            compliance_status: 'compliant',
          },
        ]),
      },
      '/hrms/workforce/work-orders?limit=20&offset=0': {
        body: page([
          {
            id: 'wo1',
            work_order_no: 'Podium',
            contractor_id: 'c1',
            project_id: 'p1',
            package: null,
            authorised_manpower: 10,
            start_date: '2026-12-10',
            end_date: null,
            max_overtime_hours_per_day: '2.0',
            status: 'active',
            allocated: 0,
            balance: 10,
          },
        ]),
      },
      '/hrms/workforce/allocations?limit=20&offset=0': { body: page([]) },
      '/hrms/workforce/trades?limit=20&offset=0': {
        body: page([{ id: 't1', code: 'STL', name: 'Steel Work', status: 'active' }]),
      },
      '/hrms/workforce/contractors?limit=20&offset=0': {
        body: page([{ id: 'c1', name: 'kishore', trade: 'Steel Work', status: 'active' }]),
      },
      '/hrms/work-sites': {
        body: [
          {
            id: 's1',
            project_id: 'p1',
            project_name: 'Cedar',
            name: 'Main Gate',
            latitude: 12.9,
            longitude: 77.5,
            radius_m: 100,
            is_active: true,
            qr_token: null,
            checked_in_now: 0,
          },
        ],
      },
    })

    renderAt('/hrms/site/workforce')
    expect(await screen.findByText('Raju')).toBeInTheDocument()
    const allocateBtn = screen.getByRole('button', { name: 'Allocate worker' })
    expect(allocateBtn).toBeEnabled()
    fireEvent.click(screen.getByRole('tab', { name: /Work orders/ }))
    expect(await screen.findByText('kishore')).toBeInTheDocument()
    fireEvent.click(allocateBtn)
    expect(await screen.findByRole('option', { name: 'Main Gate' })).toBeInTheDocument()
  })
})
