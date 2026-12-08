import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'

function renderHrms(path = '/hrms') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signIn(permissions: string[] = ['hrms:view', 'hrms:labour', 'hrms:safety']) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Administrator',
      projects: 'All projects',
      permissions,
    },
    'tok',
    600,
  )
}

const PROJECTS = {
  items: [{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Hyderabad', status: 'active' }],
  total: 1,
  limit: 100,
  offset: 0,
}

const sent = (calls: Call[], path: string, method: string) =>
  calls.filter((c) => c.url.endsWith(path) && (c.init.method ?? 'GET') === method)

const PROJECT_LIST = [{ id: 'p1', name: 'Cedar', subtitle: 'Hyderabad' }]

const LEAVE_POLICIES = {
  items: [
    {
      id: 'lp1',
      name: 'Casual Leave',
      code: 'CL',
      annual_quota_days: '12.0',
      is_paid: true,
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    },
  ],
  total: 1,
  limit: 100,
  offset: 0,
}

const TEAM_REQUEST = {
  id: 'lr5',
  policy_id: 'lp1',
  employee_code: 'EMP-0005',
  employee_name: 'Kiran Das',
  start_date: '2026-12-10',
  end_date: '2026-12-11',
  days_count: '2.0',
  reason: null,
  status: 'pending',
  review_note: null,
  reviewed_at: null,
  created_at: '2026-12-03T00:00:00Z',
}

type RunStatus = 'draft' | 'approved' | 'paid'

/** Payroll and appraisal answers, with one pay run in the given status. */
const payrollRoutes = (
  runStatus: RunStatus = 'draft',
): NonNullable<Parameters<typeof mockApi>[0]> => ({
  '/projects?limit=100&offset=0': { body: PROJECTS },
  '/hrms/summary': {
    body: {
      contractors: 0,
      active_deployments: 0,
      muster_headcount_today: 0,
      active_permits: 0,
      toolbox_talks: 0,
      open_incidents: 0,
      scheduled_rosters: 0,
      pending_leave_requests: 0,
      pending_timesheets: 0,
      pay_runs: 1,
      open_appraisals: 1,
    },
  },
  '/hrms/payroll/structures?limit=100': {
    body: { items: [], total: 0, limit: 100, offset: 0 },
  },
  '/hrms/payroll/runs?limit=100': {
    body: {
      items: [
        {
          id: 'pr1',
          pay_month: '2026-12-01',
          status: runStatus,
          employee_count: 1,
          total_gross: '35800.00',
          total_deductions: '2750.00',
          total_net: '33050.00',
          approved_at: null,
          paid_at: null,
          created_at: '2026-12-03T00:00:00Z',
        },
      ],
      total: 1,
      limit: 100,
      offset: 0,
    },
  },
  '/hrms/payroll/runs/pr1/payslips?limit=100': {
    body: {
      items: [
        {
          id: 'ps1',
          pay_run_id: 'pr1',
          employee_code: 'EMP-301',
          employee_name: 'Vikram Singh',
          basic_pay: '30000.00',
          allowances: '5000.00',
          overtime_hours: '4.00',
          overtime_pay: '800.00',
          gross_pay: '35800.00',
          unpaid_leave_days: '1.5',
          lop_deduction: '1750.00',
          other_deductions: '1000.00',
          net_pay: '33050.00',
        },
      ],
      total: 1,
      limit: 100,
      offset: 0,
    },
  },
  '/hrms/performance/appraisals?limit=100': {
    body: {
      items: [
        {
          id: 'ap1',
          project_id: 'p1',
          cycle_name: 'Q4 2026 Review',
          employee_code: 'EMP-301',
          employee_name: 'Vikram Singh',
          reviewer_name: 'Anand Verma',
          goals_summary: 'Zero rework',
          self_rating: 4,
          manager_rating: null,
          remarks: null,
          status: 'self_review',
          created_at: '2026-12-03T00:00:00Z',
        },
      ],
      total: 1,
      limit: 100,
      offset: 0,
    },
  },
})

describe('HRMS operations UI', () => {
  beforeEach(() => {
    endSession()
    setProjects(PROJECT_LIST)
    resetProject()
    window.localStorage.clear()
    setProjects(PROJECT_LIST)
  })

  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  it('shows active HRMS overview links for all six workforce ops modules', async () => {
    signIn()
    mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
    })

    renderHrms('/hrms/overview')
    expect(await screen.findByRole('link', { name: 'Open Contract labour' })).toHaveAttribute(
      'href',
      '/hrms/contract-labour',
    )
    expect(screen.getByRole('link', { name: 'Open Safety & compliance' })).toHaveAttribute(
      'href',
      '/hrms/safety',
    )
    expect(screen.getByRole('link', { name: 'Open Shifts & rosters' })).toHaveAttribute(
      'href',
      '/hrms/shifts',
    )
    expect(screen.getByRole('link', { name: 'Open Leave' })).toHaveAttribute('href', '/hrms/leave')
    expect(screen.getByRole('link', { name: 'Open Timesheets' })).toHaveAttribute(
      'href',
      '/hrms/timesheets',
    )
    expect(screen.getByRole('link', { name: 'Open Payroll' })).toHaveAttribute(
      'href',
      '/hrms/payroll',
    )
    expect(screen.getByRole('link', { name: 'Open Performance' })).toHaveAttribute(
      'href',
      '/hrms/performance',
    )
  })

  it('creates contractors, deployments, and muster rolls in Contract labour', async () => {
    signIn()
    let contractors = [
      {
        id: 'c1',
        name: 'Apex Masonry',
        trade: 'Masonry',
        contact_person: 'Ramesh',
        phone: '9876543210',
        registration_no: 'LIC-10',
        status: 'active',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]
    const deployments = [
      {
        id: 'd1',
        project_id: 'p1',
        contractor_id: 'c1',
        trade: 'Masonry',
        daily_wage_rate: '850.00',
        overtime_hourly_rate: '120.00',
        start_date: '2026-12-01',
        end_date: null,
        status: 'active',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]
    let musters: unknown[] = []

    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/summary': {
        body: {
          contractors: 1,
          active_deployments: 1,
          muster_headcount_today: 0,
          active_permits: 0,
          toolbox_talks: 0,
          open_incidents: 0,
        },
      },
      '/hrms/labour/contractors?limit=100': {
        body: { items: contractors, total: contractors.length, limit: 100, offset: 0 },
      },
      '/hrms/labour/contractors': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, string>
        const created = {
          id: 'c2',
          name: payload.name,
          trade: payload.trade,
          contact_person: payload.contact_person ?? null,
          phone: payload.phone ?? null,
          registration_no: payload.registration_no ?? null,
          status: 'active',
          created_at: '2026-12-03T00:00:00Z',
        }
        contractors = [...contractors, created]
        return { status: 201, body: created }
      },
      '/hrms/labour/deployments?limit=100': {
        body: { items: deployments, total: deployments.length, limit: 100, offset: 0 },
      },
      '/hrms/labour/muster-rolls?limit=100': () => ({
        body: { items: musters, total: musters.length, limit: 100, offset: 0 },
      }),
      '/hrms/labour/muster-rolls': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>
        const created = {
          id: 'm1',
          project_id: 'p1',
          deployment_id: payload.deployment_id,
          work_date: payload.work_date,
          headcount: payload.headcount,
          overtime_hours: payload.overtime_hours ?? '0.00',
          total_wage: '8500.00',
          notes: payload.notes ?? null,
          created_at: '2026-12-03T08:00:00Z',
        }
        musters = [created]
        return { status: 201, body: created }
      },
    })

    renderHrms('/hrms/contract-labour')
    expect(await screen.findByText('Apex Masonry')).toBeInTheDocument()

    // Add contractor
    fireEvent.click(screen.getByRole('button', { name: /Add contractor/ }))
    const dialog = screen.getByRole('dialog', { name: 'Add labour contractor' })
    fireEvent.change(within(dialog).getByLabelText('Contractor firm name'), {
      target: { value: 'Metro Steel' },
    })
    fireEvent.change(within(dialog).getByLabelText('Primary trade'), {
      target: { value: 'Steel' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save contractor' }))
    await waitFor(() => expect(sent(calls, '/hrms/labour/contractors', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/labour/contractors', 'POST')[0])).toMatchObject({
      name: 'Metro Steel',
      trade: 'Steel',
    })

    // Record daily muster roll and inspect wage total
    fireEvent.click(screen.getByRole('button', { name: /Record muster roll/ }))
    const mDialog = screen.getByRole('dialog', { name: 'Record daily muster roll' })
    fireEvent.click(within(mDialog).getByRole('button', { name: 'Record muster' }))
    await waitFor(() => expect(sent(calls, '/hrms/labour/muster-rolls', 'POST')).toHaveLength(1))

    fireEvent.click(screen.getByRole('tab', { name: /Daily muster rolls/ }))
    expect(await screen.findByText('₹8,500')).toBeInTheDocument()
  })

  it('manages work permits, toolbox talks, and safety findings in Safety & compliance', async () => {
    signIn()
    let permits = [
      {
        id: 'sp1',
        project_id: 'p1',
        title: 'Welding PTW',
        permit_type: 'hot_work',
        location: 'Tower A',
        valid_from: '2026-12-03T08:00:00Z',
        valid_to: '2026-12-03T18:00:00Z',
        status: 'active',
        issuer_name: 'Safety Officer',
        remarks: null,
        created_at: '2026-12-03T07:00:00Z',
      },
    ]
    const talks = [
      {
        id: 'tt1',
        project_id: 'p1',
        talk_date: '2026-12-03',
        topic: 'PPE & Scaffold checks',
        conductor_name: 'Anita',
        attendee_count: 18,
        summary: 'Verified harnesses',
        created_at: '2026-12-03T07:30:00Z',
      },
    ]
    let incidents = [
      {
        id: 'si1',
        project_id: 'p1',
        record_type: 'near_miss',
        title: 'Loose guardrail',
        severity: 'high',
        location: 'Floor 3',
        reported_date: '2026-12-03',
        status: 'open',
        corrective_action: null as string | null,
        resolved_at: null as string | null,
        created_at: '2026-12-03T09:00:00Z',
      },
    ]

    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/summary': {
        body: {
          contractors: 0,
          active_deployments: 0,
          muster_headcount_today: 0,
          active_permits: 1,
          toolbox_talks: 1,
          open_incidents: 1,
        },
      },
      '/hrms/safety/permits?limit=100': () => ({
        body: { items: permits, total: permits.length, limit: 100, offset: 0 },
      }),
      '/hrms/safety/permits/sp1': (init) => {
        const body = JSON.parse(String(init.body)) as { status: string }
        permits = permits.map((p) => (p.id === 'sp1' ? { ...p, status: body.status } : p))
        return { body: permits[0] }
      },
      '/hrms/safety/toolbox-talks?limit=100': {
        body: { items: talks, total: talks.length, limit: 100, offset: 0 },
      },
      '/hrms/safety/incidents?limit=100': () => ({
        body: { items: incidents, total: incidents.length, limit: 100, offset: 0 },
      }),
      '/hrms/safety/incidents/si1': (init) => {
        const body = JSON.parse(String(init.body)) as { status: string }
        incidents = incidents.map((i) =>
          i.id === 'si1' ? { ...i, status: body.status, resolved_at: '2026-12-03T10:00:00Z' } : i,
        )
        return { body: incidents[0] }
      },
    })

    renderHrms('/hrms/safety')
    expect(await screen.findByText('Welding PTW')).toBeInTheDocument()

    // Close active permit
    fireEvent.click(screen.getByRole('button', { name: 'Close permit' }))
    await waitFor(() => expect(sent(calls, '/hrms/safety/permits/sp1', 'PATCH')).toHaveLength(1))
    expect(await screen.findByText('closed')).toBeInTheDocument()

    // View toolbox talks tab
    fireEvent.click(screen.getByRole('tab', { name: /Toolbox talks/ }))
    expect(await screen.findByText('PPE & Scaffold checks')).toBeInTheDocument()

    // Resolve open finding
    fireEvent.click(screen.getByRole('tab', { name: /Inspections & incidents/ }))
    expect(await screen.findByText('Loose guardrail')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }))
    await waitFor(() => expect(sent(calls, '/hrms/safety/incidents/si1', 'PATCH')).toHaveLength(1))
    expect(await screen.findByText('resolved')).toBeInTheDocument()
  })

  it('hides write actions for Viewer with hrms:view only', async () => {
    signIn(['hrms:view'])
    mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/summary': {
        body: {
          contractors: 0,
          active_deployments: 0,
          muster_headcount_today: 0,
          active_permits: 0,
          toolbox_talks: 0,
          open_incidents: 0,
        },
      },
      '/hrms/labour/contractors?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/labour/deployments?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/labour/muster-rolls?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    })

    renderHrms('/hrms/contract-labour')
    expect(await screen.findByText('No labour contractors yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add contractor/ })).not.toBeInTheDocument()
  })

  it('lets a Viewer apply for leave using their linked employee record', async () => {
    signIn(['hrms:view'])
    const policy = {
      id: 'lp1',
      name: 'Casual Leave',
      code: 'CL',
      annual_quota_days: '12.0',
      is_paid: true,
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    }
    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/leave/policies?limit=100': {
        body: { items: [policy], total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/requests?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/leave/my-requests?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/leave/my-requests': {
        status: 201,
        body: {
          id: 'lr1',
          policy_id: 'lp1',
          employee_code: 'EMP-202',
          employee_name: 'Suraz Employee',
          start_date: '2026-12-10',
          end_date: '2026-12-10',
          days_count: '1.0',
          reason: 'Personal leave',
          status: 'pending',
          review_note: null,
          reviewed_at: null,
          created_at: '2026-12-05T00:00:00Z',
        },
      },
    })

    renderHrms('/hrms/leave')
    fireEvent.click(await screen.findByRole('button', { name: 'Request leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request leave' })
    expect(within(dialog).queryByLabelText('Leave employee code')).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Leave employee name')).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Leave start date'), {
      target: { value: '2026-12-10' },
    })
    fireEvent.change(within(dialog).getByLabelText('Leave end date'), {
      target: { value: '2026-12-10' },
    })
    fireEvent.change(within(dialog).getByLabelText('Leave reason'), {
      target: { value: 'Personal leave' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    await waitFor(() => expect(sent(calls, '/hrms/leave/my-requests', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/leave/my-requests', 'POST')[0])).toEqual({
      policy_id: 'lp1',
      start_date: '2026-12-10',
      end_date: '2026-12-10',
      reason: 'Personal leave',
    })
    expect(screen.queryByRole('button', { name: 'New policy' })).not.toBeInTheDocument()
  })

  it('creates shifts and manages rosters in Shifts & rosters', async () => {
    signIn(['hrms:view', 'hrms:shifts'])
    const shifts = [
      {
        id: 'sh1',
        name: 'Day Shift A',
        start_time: '08:00',
        end_time: '17:00',
        break_minutes: 60,
        overtime_threshold_hours: '8.00',
        is_night_shift: false,
        status: 'active',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]
    let rosters = [
      {
        id: 'ro1',
        project_id: 'p1',
        shift_id: 'sh1',
        employee_code: 'EMP-101',
        employee_name: 'Arjun Mehta',
        employee_id: null,
        user_id: null,
        role_title: 'Structural Lead',
        supervisor_name: 'Rajesh Menon',
        allocation_pct: 75,
        start_date: '2026-12-01',
        end_date: '2026-12-10',
        notes: 'Footing crew',
        status: 'scheduled',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]

    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/summary': {
        body: {
          contractors: 0,
          active_deployments: 0,
          muster_headcount_today: 0,
          active_permits: 0,
          toolbox_talks: 0,
          open_incidents: 0,
          scheduled_rosters: 1,
          pending_leave_requests: 0,
          pending_timesheets: 0,
          pay_runs: 0,
          open_appraisals: 0,
        },
      },
      '/hrms/shifts?limit=100': {
        body: { items: shifts, total: shifts.length, limit: 100, offset: 0 },
      },
      '/hrms/workforce/ghost-signals': {
        body: {
          items: [
            {
              employee_code: 'EMP-101',
              employee_name: 'Arjun Mehta',
              project_id: 'p1',
              signal_type: 'missing_attendance',
              severity: 'warning',
              detail: 'Active site roster allocation today with no punch or approved leave.',
              advisory: true,
            },
          ],
          advisory_note:
            'Ghost-labor verification signals are advisory — they require human investigation, never automatic action.',
        },
      },
      '/hrms/shifts': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>
        return {
          status: 201,
          body: {
            id: 'sh2',
            name: payload.name,
            start_time: payload.start_time,
            end_time: payload.end_time,
            break_minutes: payload.break_minutes ?? 30,
            overtime_threshold_hours: payload.overtime_threshold_hours ?? '8.00',
            is_night_shift: Boolean(payload.is_night_shift),
            status: 'active',
            created_at: '2026-12-03T00:00:00Z',
          },
        }
      },
      '/hrms/rosters?limit=100': () => ({
        body: { items: rosters, total: rosters.length, limit: 100, offset: 0 },
      }),
      '/hrms/rosters/ro1': (init) => {
        const payload = JSON.parse(String(init.body)) as { status: string }
        rosters = [{ ...rosters[0], status: payload.status }]
        return { body: rosters[0] }
      },
    })

    renderHrms('/hrms/shifts')
    expect(await screen.findByText('Arjun Mehta')).toBeInTheDocument()
    expect(screen.getByText('75% alloc')).toBeInTheDocument()
    expect(screen.getByText(/Role: Structural Lead/)).toBeInTheDocument()
    expect(screen.getByText('Ghost-labor Verification')).toBeInTheDocument()
    expect(screen.getByText(/Arjun Mehta \(EMP-101\)/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(sent(calls, '/hrms/rosters/ro1', 'PATCH')).toHaveLength(1))
    expect(await screen.findByText('active')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /New shift/ }))
    const dialog = screen.getByRole('dialog', { name: 'New shift template' })
    fireEvent.change(within(dialog).getByLabelText('Shift name'), {
      target: { value: 'Night Pour' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save shift' }))
    await waitFor(() => expect(sent(calls, '/hrms/shifts', 'POST')).toHaveLength(1))
  })

  it('approves leave requests and logs timesheets', async () => {
    signIn(['hrms:view', 'hrms:leave', 'hrms:shifts'])
    const policies = [
      {
        id: 'lp1',
        name: 'Casual Leave',
        code: 'CL',
        annual_quota_days: '12.0',
        is_paid: true,
        status: 'active',
        created_at: '2026-12-01T00:00:00Z',
      },
    ]
    let requests = [
      {
        id: 'lr1',
        policy_id: 'lp1',
        employee_code: 'EMP-202',
        employee_name: 'Priya Nair',
        start_date: '2026-12-04',
        end_date: '2026-12-05',
        days_count: '2.0',
        reason: 'Family function',
        status: 'pending',
        review_note: null as string | null,
        reviewed_at: null as string | null,
        created_at: '2026-12-02T00:00:00Z',
      },
    ]
    const timesheets = [
      {
        id: 'ts1',
        project_id: 'p1',
        employee_code: 'EMP-101',
        employee_name: 'Arjun Mehta',
        work_date: '2026-12-03',
        task_category: 'Rebar tying',
        regular_hours: '8.00',
        overtime_hours: '2.50',
        notes: null,
        status: 'submitted',
        approved_at: null,
        created_at: '2026-12-03T00:00:00Z',
      },
    ]

    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/summary': {
        body: {
          contractors: 0,
          active_deployments: 0,
          muster_headcount_today: 0,
          active_permits: 0,
          toolbox_talks: 0,
          open_incidents: 0,
          scheduled_rosters: 0,
          pending_leave_requests: 1,
          pending_timesheets: 1,
          pay_runs: 0,
          open_appraisals: 0,
        },
      },
      '/hrms/leave/policies?limit=100': {
        body: { items: policies, total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/requests?limit=100': () => ({
        body: { items: requests, total: 1, limit: 100, offset: 0 },
      }),
      '/hrms/leave/my-requests?limit=100': { body: { items: [], total: 0, limit: 100, offset: 0 } },
      '/hrms/leave/requests/lr1': () => {
        requests = [{ ...requests[0], status: 'approved', reviewed_at: '2026-12-03T10:00:00Z' }]
        return { body: requests[0] }
      },
      '/hrms/timesheets?limit=100': {
        body: { items: timesheets, total: 1, limit: 100, offset: 0 },
      },
      '/hrms/timesheets/ts1': () => ({
        body: { ...timesheets[0], status: 'approved', approved_at: '2026-12-03T10:00:00Z' },
      }),
    })

    renderHrms('/hrms/leave')
    expect(await screen.findByText('Priya Nair')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(sent(calls, '/hrms/leave/requests/lr1', 'PATCH')).toHaveLength(1))

    fireEvent.click(screen.getByRole('link', { name: 'Timesheets' }))
    expect(await screen.findByText('Arjun Mehta')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(sent(calls, '/hrms/timesheets/ts1', 'PATCH')).toHaveLength(1))
  })

  it('lets a payroll officer prepare payroll but not approve it', async () => {
    signIn(['hrms:view', 'hrms:payroll'])
    mockApi(payrollRoutes())

    renderHrms('/hrms/payroll')
    expect(await screen.findByText('2026-12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Run payroll' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Set salary' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New appraisal' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View payslips' }))
    const payslipDialog = await screen.findByRole('dialog', { name: 'Payslips · 2026-12' })
    expect(within(payslipDialog).getByText('Vikram Singh (EMP-301)')).toBeInTheDocument()
    expect(within(payslipDialog).getByText(/Net ₹33,050/)).toBeInTheDocument()
  })

  it('lets finance approve and mark pay runs paid, but not create them', async () => {
    signIn(['hrms:view', 'hrms:payroll_approve'])
    const { calls } = mockApi({
      ...payrollRoutes('approved'),
      '/hrms/payroll/runs/pr1': { body: {} },
    })

    renderHrms('/hrms/payroll')
    expect(await screen.findByText('2026-12')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Run payroll' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Set salary' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mark paid' }))
    await waitFor(() => expect(sent(calls, '/hrms/payroll/runs/pr1', 'PATCH')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/payroll/runs/pr1', 'PATCH')[0])).toEqual({
      status: 'paid',
    })
  })

  it('shows the Approve action to finance on a draft pay run', async () => {
    signIn(['hrms:view', 'hrms:payroll_approve'])
    mockApi(payrollRoutes())
    renderHrms('/hrms/payroll')
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark paid' })).not.toBeInTheDocument()
  })

  it('keeps payroll from a role without a payroll permission', async () => {
    signIn(['hrms:view'])
    const { calls } = mockApi(payrollRoutes())
    renderHrms('/hrms/payroll')
    expect(await screen.findByText('You do not have access to payroll')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/hrms/payroll/'))).toBe(false)
  })

  it('offers appraisal actions only with hrms:performance', async () => {
    signIn(['hrms:view'])
    mockApi(payrollRoutes())
    const view = renderHrms('/hrms/performance')
    expect(await screen.findByText('Vikram Singh')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New appraisal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Complete review' })).not.toBeInTheDocument()
    view.unmount()

    signIn(['hrms:view', 'hrms:performance'])
    const { calls } = mockApi({
      ...payrollRoutes(),
      '/hrms/performance/appraisals/ap1': { body: {} },
    })
    renderHrms('/hrms/performance')
    expect(await screen.findByText('Vikram Singh')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New appraisal' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Complete review' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/performance/appraisals/ap1', 'PATCH')).toHaveLength(1),
    )
  })

  it('gives a team lead their team pages, without payroll or company-wide pages', async () => {
    signIn(['hrms:team', 'hrms:leave', 'hrms:shifts', 'hrms:performance'])
    const { calls } = mockApi({
      ...payrollRoutes(),
      '/hrms/employees?limit=20&offset=0': {
        body: {
          items: [],
          total: 0,
          limit: 20,
          offset: 0,
          counts: { active: 0, on_notice: 0, exited: 0 },
        },
      },
      '/hrms/leave/requests?limit=100': {
        body: { items: [TEAM_REQUEST], total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/my-requests?limit=100': { body: { items: [], total: 0, limit: 100, offset: 0 } },
      '/hrms/leave/policies?limit=100': { body: LEAVE_POLICIES },
    })

    // HRMS opens on the first page a team lead can use, not the company dashboard.
    renderHrms('/hrms')
    await waitFor(() => expect(window.location.pathname).toBe('/hrms/employees'))
    const bar = await screen.findByRole('navigation', { name: 'HRMS navigation' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Employees', 'Attendance', 'Leave', 'Timesheets', 'Performance'])
    expect(
      await screen.findByText(/Your team: you see only the people who report to you/),
    ).toBeInTheDocument()
    // Departments are company-wide: not asked for.
    expect(calls.some((c) => c.url.includes('/hrms/departments'))).toBe(false)

    fireEvent.click(within(bar).getByRole('link', { name: 'Performance' }))
    expect(await screen.findByText('Vikram Singh')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New appraisal' })).toBeInTheDocument()

    fireEvent.click(within(bar).getByRole('link', { name: 'Leave' }))
    expect(await screen.findByRole('heading', { name: 'Leave management' })).toBeInTheDocument()
    // The policies admin tab is company-wide; the policies still fill the request form.
    expect(screen.queryByRole('tab', { name: /Leave policies/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request leave' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
  })

  it('gives an employee (no HRMS permission) only their self-service pages', async () => {
    signIn([])
    let mine: unknown[] = []
    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/attendance/me': {
        body: { employee_id: 'e1', employee_name: 'Asha Rao', open_record: null, recent: [] },
      },
      '/hrms/leave/policies?limit=100': { body: LEAVE_POLICIES },
      '/hrms/leave/my-requests?limit=100': () => ({
        body: { items: mine, total: mine.length, limit: 100, offset: 0 },
      }),
      '/hrms/leave/my-requests': () => {
        mine = [{ ...TEAM_REQUEST, id: 'lr9', employee_name: 'Asha Rao' }]
        return { status: 201, body: mine[0] }
      },
    })

    // Not the dashboard's "no access" page: their own attendance.
    renderHrms('/hrms')
    await waitFor(() => expect(window.location.pathname).toBe('/hrms/attendance'))
    const bar = await screen.findByRole('navigation', { name: 'HRMS navigation' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Attendance', 'Leave'])
    expect(
      await screen.findByRole('heading', { name: 'Attendance (QR & GPS)' }),
    ).toBeInTheDocument()

    fireEvent.click(within(bar).getByRole('link', { name: 'Leave' }))
    expect(await screen.findByText('You have no leave requests')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /My leave/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Leave requests/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Leave policies/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'New policy' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/hrms/leave/requests'))).toBe(false)

    fireEvent.click(screen.getByRole('button', { name: 'Request leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request leave' })
    expect(within(dialog).queryByLabelText('Leave employee code')).not.toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Leave reason'), {
      target: { value: 'Family function' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    await waitFor(() => expect(sent(calls, '/hrms/leave/my-requests', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/leave/my-requests', 'POST')[0])).toMatchObject({
      policy_id: 'lp1',
      reason: 'Family function',
    })
    expect(bodyOf(sent(calls, '/hrms/leave/my-requests', 'POST')[0])).not.toHaveProperty(
      'employee_code',
    )
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
  })

  it('records and reconciles biometric sync batches on Biometrics', async () => {
    signIn(['hrms:view', 'hrms:biometrics'])
    let batches = [
      {
        id: 'b1',
        device_id: 'dev1',
        batch_code: 'SYNC-20261203-01',
        received_count: 50,
        processed_count: 48,
        failed_count: 2,
        status: 'partial',
        error_summary: '2 unmatched templates',
        reconciled: false,
        reconciled_at: null as string | null,
        synced_at: '2026-12-03T08:30:00Z',
      },
    ]

    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/biometric/devices': {
        body: [
          {
            id: 'dev1',
            work_site_id: 's1',
            work_site_name: 'Cedar Gate',
            name: 'FacePulse F2',
            vendor: 'ZK',
            serial_number: 'SN-001',
            status: 'active',
            key_last4: '1234',
            last_seen_at: '2026-12-03T08:30:00Z',
            online: true,
            enrolled: 10,
          },
        ],
      },
      '/hrms/biometric/batches?limit=50': () => ({
        body: { items: batches, total: batches.length, limit: 50, offset: 0 },
      }),
      '/hrms/biometric/batches/b1/reconcile': () => {
        batches = [{ ...batches[0], reconciled: true, reconciled_at: '2026-12-03T09:00:00Z' }]
        return { body: batches[0] }
      },
    })

    renderHrms('/hrms/biometrics')
    expect(await screen.findByText('SYNC-20261203-01')).toBeInTheDocument()
    expect(screen.getByText('48 / 50')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reconcile' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/biometric/batches/b1/reconcile', 'PATCH')).toHaveLength(1),
    )
    expect(await screen.findByText('Reconciled')).toBeInTheDocument()
  })

  it('displays extended dashboard KPIs (On leave, Site workforce, Attendance exceptions, Project workforce)', async () => {
    signIn(['hrms:view'])
    mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/dashboard': {
        body: {
          as_of: '2026-12-03',
          headcount: 11,
          active: 10,
          on_notice: 1,
          exited_this_month: 0,
          by_department: [{ label: 'Engineering', count: 11 }],
          by_kind: [{ label: 'office', count: 6 }],
          by_type: [{ label: 'full_time', count: 11 }],
          attendance: { total: 11, working: 2, present: 6, absent: 3, total_hours: '48.00' },
          attendance_trend: [{ date: '2026-12-03', present: 8 }],
          attendance_trend_detail: [{ date: '2026-12-03', present: 8, absent: 2, on_leave: 1 }],
          open_positions: 2,
          open_vacancies: 3,
          in_pipeline: 4,
          pipeline: [{ label: 'applied', count: 4 }],
          devices_active: 2,
          devices_offline: 0,
          enrolled: 8,
          employees_without_login: 1,
          on_leave_today: 2,
          site_workforce: 8,
          attendance_exceptions: 5,
          project_workforce: [{ label: 'Cedar · Hyderabad', count: 8 }],
          recent_hires: [],
        },
      },
    })

    renderHrms('/hrms/dashboard')
    expect(await screen.findByText('HRMS dashboard')).toBeInTheDocument()
    const totals = screen.getByLabelText('HRMS totals')
    expect(within(totals).getByText('On leave')).toBeInTheDocument()
    expect(within(totals).getByText('Site workforce')).toBeInTheDocument()
    expect(within(totals).getByText('Attendance exceptions')).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Project workforce')).getByText('Cedar · Hyderabad'),
    ).toBeInTheDocument()
  })
})
