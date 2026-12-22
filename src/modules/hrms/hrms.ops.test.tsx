import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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
    expect(screen.getByRole('link', { name: 'Open Payroll & performance' })).toHaveAttribute(
      'href',
      '/hrms/payroll',
    )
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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
      '/hrms/safety/permits?limit=20&offset=0': () => ({
        body: { items: permits, total: permits.length, limit: 100, offset: 0 },
      }),
      '/hrms/safety/permits/sp1': (init) => {
        const body = JSON.parse(String(init.body)) as { status: string }
        permits = permits.map((p) => (p.id === 'sp1' ? { ...p, status: body.status } : p))
        return { body: permits[0] }
      },
      '/hrms/safety/toolbox-talks?limit=20&offset=0': {
        body: { items: talks, total: talks.length, limit: 100, offset: 0 },
      },
      '/hrms/safety/incidents?limit=20&offset=0': () => ({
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/leave/policies?limit=20&offset=0': {
        body: { items: [policy], total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/requests?limit=20&offset=0': {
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
    expect(
      within(dialog).queryByRole('combobox', { name: 'Leave employee' }),
    ).not.toBeInTheDocument()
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

  it('lets HR pick the employee by name or code when requesting leave', async () => {
    signIn(['hrms:view', 'hrms:leave'])
    const policy = {
      id: 'lp1',
      name: 'Casual Leave',
      code: 'CL',
      annual_quota_days: '12.0',
      is_paid: true,
      status: 'active',
      created_at: '2026-12-01T00:00:00Z',
    }
    const employee = (id: string, name: string, code: string) => ({
      id,
      employee_code: code,
      full_name: name,
      designation: 'Safety Officer',
      department_name: 'Safety & Quality',
      status: 'active',
    })
    const sandeep = employee('e10', 'Sandeep Singh', 'EMP-0010')
    const page = (items: unknown[]) => ({
      body: { items, total: items.length, limit: 20, offset: 0, counts: {} },
    })
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/leave/policies?limit=20&offset=0': {
        body: { items: [policy], total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/requests?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/employees?status=active&limit=20&offset=0': page([
        employee('e7', 'Neha Gupta', 'EMP-0007'),
        sandeep,
      ]),
      '/hrms/employees?q=san&status=active&limit=20&offset=0': page([sandeep]),
      '/hrms/leave/requests': { status: 201, body: { id: 'lr1' } },
    })

    renderHrms('/hrms/leave')
    fireEvent.click(await screen.findByRole('button', { name: 'Request leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request leave' })
    // One picker replaces the separate code and name boxes.
    expect(within(dialog).queryByPlaceholderText('e.g. EMP-202')).not.toBeInTheDocument()
    const picker = within(dialog).getByRole('combobox', { name: 'Leave employee' })
    fireEvent.focus(picker)
    fireEvent.change(picker, { target: { value: 'san' } })
    const option = await within(dialog).findByRole('option', { name: /Sandeep Singh/ })
    expect(within(option).getByText('EMP-0010')).toBeInTheDocument()
    await waitFor(() =>
      expect(within(dialog).queryByRole('option', { name: /Neha Gupta/ })).not.toBeInTheDocument(),
    )
    fireEvent.mouseDown(option)
    expect(picker).toHaveValue('Sandeep Singh · EMP-0010')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))
    await waitFor(() => expect(sent(calls, '/hrms/leave/requests', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/leave/requests', 'POST')[0])).toMatchObject({
      policy_id: 'lp1',
      employee_id: 'e10',
      employee_code: 'EMP-0010',
      employee_name: 'Sandeep Singh',
    })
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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
      '/hrms/employees?status=active&limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'e10',
              employee_code: 'EMP-0010',
              full_name: 'Sandeep Singh',
              email: null,
              phone: null,
              designation: 'Site Engineer',
              department_id: null,
              department_name: 'Civil',
              manager_id: null,
              manager_name: null,
              projects: [],
              employment_type: 'full_time',
              worker_kind: 'site',
              status: 'active',
              joined_on: '2026-01-01',
              exited_on: null,
              has_login: false,
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
          counts: {},
        },
      },
      '/hrms/shifts?limit=20&offset=0': {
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
      '/hrms/shifts/sh1': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>
        return { body: { ...shifts[0], ...payload } }
      },
      '/hrms/rosters?limit=20&offset=0': () => ({
        body: { items: rosters, total: rosters.length, limit: 100, offset: 0 },
      }),
      '/hrms/rosters': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>
        return {
          status: 201,
          body: {
            id: 'ro2',
            project_id: payload.project_id,
            shift_id: payload.shift_id,
            employee_code: payload.employee_code,
            employee_name: payload.employee_name,
            employee_id: payload.employee_id ?? null,
            user_id: null,
            role_title: payload.role_title ?? null,
            supervisor_name: payload.supervisor_name ?? null,
            allocation_pct: payload.allocation_pct ?? 100,
            start_date: payload.start_date,
            end_date: payload.end_date,
            notes: payload.notes ?? null,
            status: 'scheduled',
            created_at: '2026-12-03T00:00:00Z',
          },
        }
      },
      '/hrms/rosters/ro1': (init) => {
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>
        rosters = [{ ...rosters[0], ...payload }] as typeof rosters
        return { body: rosters[0] }
      },
    })

    renderHrms('/hrms/shifts')
    expect(await screen.findByText('Day Shift A')).toBeInTheDocument()
    expect(screen.queryByText('Ghost-labor Verification')).toBeNull()
    expect(screen.queryByLabelText('Filter by site')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Day Shift A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const editShiftDialog = screen.getByRole('dialog', { name: 'Edit shift template' })
    fireEvent.change(within(editShiftDialog).getByLabelText('Shift name'), {
      target: { value: 'Day Shift B' },
    })
    fireEvent.click(within(editShiftDialog).getByRole('button', { name: 'Save shift' }))
    await waitFor(() => expect(sent(calls, '/hrms/shifts/sh1', 'PATCH')).toHaveLength(1))

    fireEvent.click(screen.getByRole('tab', { name: 'Site rosters' }))
    expect(await screen.findByText('Arjun Mehta')).toBeInTheDocument()
    expect(screen.getByText('75% alloc')).toBeInTheDocument()
    expect(screen.getByText(/Role: Structural Lead/)).toBeInTheDocument()
    expect(screen.getByText('Ghost-labor Verification')).toBeInTheDocument()
    expect(screen.getByText(/Arjun Mehta \(EMP-101\)/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Arjun Mehta roster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Activate' }))
    await waitFor(() => expect(sent(calls, '/hrms/rosters/ro1', 'PATCH')).toHaveLength(1))
    expect(await screen.findByText('Active')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Assign roster/ }))
    const assignDialog = await screen.findByRole('dialog', { name: 'Assign site roster' })
    expect(within(assignDialog).queryByPlaceholderText('e.g. EMP-101')).not.toBeInTheDocument()
    const picker = within(assignDialog).getByRole('combobox', { name: 'Roster employee' })
    fireEvent.focus(picker)
    const option = await within(assignDialog).findByRole('option', { name: /Sandeep Singh/ })
    fireEvent.mouseDown(option)
    fireEvent.click(within(assignDialog).getByRole('button', { name: 'Create roster' }))
    await waitFor(() => expect(sent(calls, '/hrms/rosters', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/rosters', 'POST')[0])).toMatchObject({
      employee_id: 'e10',
      employee_code: 'EMP-0010',
      employee_name: 'Sandeep Singh',
    })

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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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
      '/hrms/leave/policies?limit=20&offset=0': {
        body: { items: policies, total: 1, limit: 100, offset: 0 },
      },
      '/hrms/leave/requests?limit=20&offset=0': () => ({
        body: { items: requests, total: 1, limit: 100, offset: 0 },
      }),
      '/hrms/leave/requests/lr1': () => {
        requests = [{ ...requests[0], status: 'approved', reviewed_at: '2026-12-03T10:00:00Z' }]
        return { body: requests[0] }
      },
      '/hrms/timesheets?limit=20&offset=0': {
        body: { items: timesheets, total: 1, limit: 100, offset: 0 },
      },
      '/hrms/timesheets': (init) => ({
        status: 201,
        body: {
          ...timesheets[0],
          id: 'ts2',
          ...(JSON.parse(String(init.body)) as Record<string, unknown>),
        },
      }),
      '/hrms/employees?status=active&limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'e10',
              employee_code: 'EMP-0010',
              full_name: 'Sandeep Singh',
              email: null,
              phone: null,
              designation: 'Site Engineer',
              department_id: null,
              department_name: 'Civil',
              manager_id: null,
              manager_name: null,
              projects: [],
              employment_type: 'full_time',
              worker_kind: 'site',
              status: 'active',
              joined_on: '2026-01-01',
              exited_on: null,
              has_login: false,
            },
          ],
          total: 1,
          limit: 20,
          offset: 0,
          counts: {},
        },
      },
      '/hrms/timesheets/ts1': () => ({
        body: { ...timesheets[0], status: 'approved', approved_at: '2026-12-03T10:00:00Z' },
      }),
    })

    renderHrms('/hrms/leave')
    expect(await screen.findByText('Priya Nair')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(sent(calls, '/hrms/leave/requests/lr1', 'PATCH')).toHaveLength(1))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull())

    fireEvent.click(screen.getByRole('link', { name: 'Timesheets' }))
    expect(await screen.findByText('Arjun Mehta')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(sent(calls, '/hrms/timesheets/ts1', 'PATCH')).toHaveLength(1))

    fireEvent.click(screen.getByRole('button', { name: /Log timesheet/ }))
    const tsDialog = await screen.findByRole('dialog', { name: 'Log daily timesheet' })
    expect(within(tsDialog).queryByPlaceholderText('e.g. EMP-101')).not.toBeInTheDocument()
    const picker = within(tsDialog).getByRole('combobox', { name: 'Timesheet employee' })
    fireEvent.focus(picker)
    const option = await within(tsDialog).findByRole('option', { name: /Sandeep Singh/ })
    fireEvent.mouseDown(option)
    fireEvent.click(within(tsDialog).getByRole('button', { name: 'Save entry' }))
    await waitFor(() => expect(sent(calls, '/hrms/timesheets', 'POST')).toHaveLength(1))
    const postedTs = JSON.parse(String(sent(calls, '/hrms/timesheets', 'POST')[0].init.body))
    expect(postedTs.employee_code).toBe('EMP-0010')
    expect(postedTs.employee_name).toBe('Sandeep Singh')
  })

  it('displays payroll runs & payslips for Payroll role and hides pay tabs for Viewer', async () => {
    signIn(['hrms:view', 'hrms:payroll'])
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/employees?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0, counts: {} },
      },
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
      '/hrms/payroll/structures?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/runs?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'pr1',
              pay_month: '2026-12-01',
              status: 'draft',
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
      '/hrms/payroll/signatory': { body: null },
      '/hrms/payroll/runs/pr1/payslips?limit=20&offset=0': {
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
      '/hrms/performance/appraisals?limit=20&offset=0': {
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

    const view = renderHrms('/hrms/payroll')
    expect(screen.getByRole('status', { name: 'Loading payroll and payslips' })).toBeInTheDocument()
    expect(screen.queryByText('Loading payroll and performance…')).toBeNull()
    expect(await screen.findByText('December 2026')).toBeInTheDocument()
    expect(screen.queryByText('HRMS · Payroll & performance')).toBeNull()
    const tablist = screen.getByRole('tablist', { name: 'Payroll and performance sections' })
    expect(tablist.className).toContain('border-b')
    const runsTab = within(tablist).getByRole('tab', { name: 'Pay runs & payslips' })
    const appraisalsTab = within(tablist).getByRole('tab', { name: 'Appraisals' })
    expect(runsTab).toHaveAttribute('aria-selected', 'true')
    expect(appraisalsTab).toHaveTextContent('Appraisals')
    expect(
      within(tablist)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Pay runs & payslips', 'Appraisals'])

    expect(screen.getByText('Draft')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Pay runs: Monthly payroll batches' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Filter pay runs by year')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /^Gross pay/ })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /^Net pay/ })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Actions for December 2026' }))
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit salary structure' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'View payslips' }))
    expect(
      await screen.findByRole('heading', { name: 'Payslips · December 2026' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Payroll / view' })).toHaveAttribute(
      'href',
      '/hrms/payroll',
    )
    expect(
      within(screen.getByRole('table')).getByText('Vikram Singh (EMP-301)'),
    ).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('₹33,050')).toBeInTheDocument()
    view.unmount()

    // Viewer sees only Appraisals tab, without pay run or salary tabs
    signIn(['hrms:view'])
    renderHrms('/hrms/payroll')
    expect(await screen.findByText('Vikram Singh')).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Pay runs & payslips/ })).not.toBeInTheDocument()
  })

  it('sets a salary structure for the employee selected from the directory', async () => {
    signIn(['hrms:view', 'hrms:payroll'])
    const employees = {
      items: [
        {
          id: 'e1',
          employee_code: 'EMP-0001',
          full_name: 'Asha Rao',
          status: 'active',
        },
        {
          id: 'e2',
          employee_code: 'EMP-0002',
          full_name: 'Ravi Kumar',
          status: 'on_notice',
          joined_on: '2025-01-01',
        },
      ],
      total: 2,
      limit: 100,
      offset: 0,
      counts: { active: 1, on_notice: 1, exited: 0 },
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/employees?limit=20&offset=0': { body: employees },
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
          pay_runs: 0,
          open_appraisals: 0,
        },
      },
      '/hrms/payroll/structures?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/runs?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/performance/appraisals?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/structures': {
        status: 201,
        body: {
          id: 'salary-1',
          employee_id: 'e2',
          employee_code: 'EMP-0002',
          employee_name: 'Ravi Kumar',
          basic_pay: '42000.00',
          allowances: '5000.00',
          epf_contribution: '1800.00',
          professional_tax: '200.00',
          deductions: '1000.00',
          overtime_hourly_rate: '200.00',
          effective_from: '2025-01-01',
          status: 'active',
          created_at: '2026-12-09T08:00:00Z',
        },
      },
    })

    renderHrms('/hrms/payroll')
    expect(await screen.findByText('No pay runs computed yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Set salary' }))
    const dialog = await screen.findByRole('dialog', { name: 'Set employee salary structure' })
    const employee = within(dialog).getByLabelText('Salary employee')
    expect(
      within(employee).getByRole('option', { name: 'EMP-0001 · Asha Rao' }),
    ).toBeInTheDocument()
    expect(
      within(employee).getByRole('option', { name: 'EMP-0002 · Ravi Kumar' }),
    ).toBeInTheDocument()
    fireEvent.change(employee, { target: { value: 'e2' } })
    expect(within(dialog).getByLabelText('Effective from')).toHaveValue('2025-01-01')
    fireEvent.change(within(dialog).getByLabelText('Basic pay'), {
      target: { value: '42000.00' },
    })
    fireEvent.change(within(dialog).getByLabelText('EPF contribution'), {
      target: { value: '1800.00' },
    })
    fireEvent.change(within(dialog).getByLabelText('Professional tax'), {
      target: { value: '200.00' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save salary' }))

    await waitFor(() => expect(sent(calls, '/hrms/payroll/structures', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/payroll/structures', 'POST')[0])).toMatchObject({
      employee_id: 'e2',
      employee_code: 'EMP-0002',
      employee_name: 'Ravi Kumar',
      basic_pay: '42000.00',
      epf_contribution: '1800.00',
      professional_tax: '200.00',
      effective_from: '2025-01-01',
    })
  })

  it('edits an existing salary structure from Pay runs & payslips Actions menu', async () => {
    signIn(['hrms:view', 'hrms:payroll'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/employees?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'e4',
              employee_code: 'EMP-0004',
              full_name: 'Mahesh P',
              status: 'active',
              worker_kind: 'office',
              employment_type: 'full_time',
              joined_on: '2026-10-01',
              projects: [],
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
          counts: {},
        },
      },
      '/hrms/payroll/structures?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'sal-4',
              employee_code: 'EMP-0004',
              employee_name: 'Mahesh P',
              basic_pay: '30000.00',
              allowances: '5000.00',
              deductions: '1000.00',
              overtime_hourly_rate: '200.00',
              effective_from: '2026-11-01',
              status: 'active',
              created_at: '2026-11-01T00:00:00Z',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/payroll/structures': {
        body: {
          id: 'sal-4',
          employee_code: 'EMP-0004',
          employee_name: 'Mahesh P',
          basic_pay: '36000.00',
          allowances: '5000.00',
          deductions: '1000.00',
          overtime_hourly_rate: '200.00',
          effective_from: '2026-11-01',
          status: 'active',
          created_at: '2026-11-01T00:00:00Z',
        },
      },
      '/hrms/payroll/runs?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'pr-nov',
              pay_month: '2026-11-01',
              status: 'paid',
              employee_count: 1,
              total_gross: '35000.00',
              total_deductions: '1000.00',
              total_net: '34000.00',
              approved_at: '2026-11-28T00:00:00Z',
              paid_at: '2026-11-30T00:00:00Z',
              created_at: '2026-11-28T00:00:00Z',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/performance/appraisals?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    })

    renderHrms('/hrms/payroll')
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for November 2026' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit salary structure' }))
    const editDialog = await screen.findByRole('dialog', { name: 'Set employee salary structure' })
    expect(within(editDialog).getByLabelText('Basic pay')).toHaveValue('30000.00')
    fireEvent.change(within(editDialog).getByLabelText('Basic pay'), {
      target: { value: '36000.00' },
    })
    fireEvent.click(within(editDialog).getByRole('button', { name: 'Save salary' }))

    await waitFor(() => expect(sent(calls, '/hrms/payroll/structures', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/payroll/structures', 'POST')[0])).toMatchObject({
      employee_code: 'EMP-0004',
      employee_name: 'Mahesh P',
      basic_pay: '36000.00',
    })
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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
      '/projects?limit=20&offset=0': { body: PROJECTS },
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

  it('shows complete payslip breakdown and downloads PDF / ZIP for Payroll & Admin', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:payslip')
    URL.revokeObjectURL = vi.fn()
    signIn(['hrms:view', 'hrms:payroll'])
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/employees?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0, counts: {} },
      },
      '/hrms/payroll/structures?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/runs?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'pr1',
              pay_month: '2026-12-01',
              status: 'paid',
              employee_count: 1,
              total_gross: '35800.00',
              total_deductions: '2750.00',
              total_net: '33050.00',
              approved_at: '2026-12-28T00:00:00Z',
              paid_at: '2026-12-30T00:00:00Z',
              created_at: '2026-12-03T00:00:00Z',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/payroll/runs/pr1/payslips?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'ps1',
              pay_run_id: 'pr1',
              employee_code: 'EMP-301',
              employee_name: 'Vikram Singh',
              pay_month: '2026-12-01',
              pay_run_status: 'paid',
              paid_at: '2026-12-30T00:00:00Z',
              designation: 'Senior Site Engineer',
              department_name: 'Engineering',
              employment_type: 'full_time',
              joined_on: '2025-02-01',
              statutory_uan: '100987654321',
              bank_name: 'HDFC Bank',
              bank_ifsc: 'HDFC0000123',
              bank_account_last4: '4321',
              pan_last4: '987K',
              basic_pay: '30000.00',
              allowances: '5000.00',
              overtime_hours: '4.00',
              overtime_pay: '800.00',
              gross_pay: '35800.00',
              unpaid_leave_days: '1.5',
              lop_deduction: '1750.00',
              epf_contribution: '1800.00',
              professional_tax: '200.00',
              other_deductions: '1000.00',
              total_deductions: '4750.00',
              net_pay: '31050.00',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/payroll/runs/pr1/payslips/ps1/pdf': { body: new Blob(['%PDF-1.5']) },
      '/hrms/payroll/runs/pr1/payslips/zip': { body: new Blob(['PK']) },
      '/hrms/payroll/runs/pr1/payslips/ps1/pdf?signed=false': { body: new Blob(['%PDF-1.5']) },
      '/hrms/payroll/runs/pr1/payslips/zip?signed=false': { body: new Blob(['PK']) },
      '/hrms/payroll/signatory': { body: { name: 'Ravi Kumar', title: 'Director' } },
      '/hrms/performance/appraisals?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    })

    renderHrms('/hrms/payroll')
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for December 2026' }))
    fireEvent.click(screen.getByRole('button', { name: 'View payslips' }))
    expect(
      await screen.findByRole('heading', { name: 'Payslips · December 2026' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Senior Site Engineer · Engineering')).toBeInTheDocument()
    expect(screen.getByLabelText('Pay month')).toHaveValue('pr1')

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Vikram Singh' }))
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr1/payslips/ps1/pdf', 'GET')).toHaveLength(1),
    )
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Download all (ZIP)' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr1/payslips/zip', 'GET')).toHaveLength(1),
    )

    // Signed unless the box is unticked.
    const sign = screen.getByRole('checkbox', { name: 'Add signature to payslips' })
    expect(sign).toBeChecked()
    fireEvent.click(sign)
    fireEvent.click(screen.getByRole('button', { name: 'Actions for Vikram Singh' }))
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() =>
      expect(
        sent(calls, '/hrms/payroll/runs/pr1/payslips/ps1/pdf?signed=false', 'GET'),
      ).toHaveLength(1),
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Download all (ZIP)' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr1/payslips/zip?signed=false', 'GET')).toHaveLength(
        1,
      ),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Vikram Singh' }))
    fireEvent.click(screen.getByRole('button', { name: 'View breakdown' }))
    const breakdown = await screen.findByRole('dialog', { name: 'Payslip · December 2026' })
    expect(within(breakdown).getByText('HDFC Bank (••••4321)')).toBeInTheDocument()
    expect(within(breakdown).getByText('100987654321')).toBeInTheDocument()
    expect(within(breakdown).getByText('EPF contribution')).toBeInTheDocument()
    expect(within(breakdown).getByText('₹1,800')).toBeInTheDocument()
    expect(within(breakdown).getByText('Professional tax')).toBeInTheDocument()
    expect(within(breakdown).getByText('₹200')).toBeInTheDocument()
    expect(within(breakdown).getByText('₹4,750')).toBeInTheDocument()
    fireEvent.click(within(breakdown).getAllByRole('button', { name: 'Close' })[0])

    fireEvent.click(screen.getByRole('link', { name: 'Payroll / view' }))
    expect(
      await screen.findByRole('heading', { name: 'Payroll & performance' }),
    ).toBeInTheDocument()
  })

  it('recalculates and deletes draft pay runs from payroll and payslips views', async () => {
    signIn(['hrms:view', 'hrms:payroll'])
    const handlers = {
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/employees?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0, counts: {} },
      },
      '/hrms/departments?limit=100': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/structures?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/payroll/runs?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'pr-draft',
              pay_month: '2025-01-01',
              status: 'draft',
              employee_count: 3,
              total_gross: '441000.00',
              total_deductions: '52800.00',
              total_net: '400200.00',
              approved_at: null,
              paid_at: null,
              created_at: '2026-12-17T00:00:00Z',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/payroll/runs/pr-draft/recalculate': {
        body: {
          id: 'pr-draft',
          pay_month: '2025-01-01',
          status: 'draft',
          employee_count: 1,
          total_gross: '35000.00',
          total_deductions: '1000.00',
          total_net: '34000.00',
          approved_at: null,
          paid_at: null,
          created_at: '2026-12-17T00:00:00Z',
        },
      },
      '/hrms/payroll/runs/pr-draft': { status: 204, body: undefined },
      '/hrms/payroll/signatory': { body: { name: 'Ravi Kumar', title: 'Director' } },
      '/hrms/payroll/runs/pr-draft/payslips?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/performance/appraisals?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    }
    const { calls } = mockApi(handlers)

    const view = renderHrms('/hrms/payroll')
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for January 2025' }))
    fireEvent.click(screen.getByRole('button', { name: 'Recalculate' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr-draft/recalculate', 'POST')).toHaveLength(1),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Actions for January 2025' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const deleteDialog = await screen.findByRole('dialog', { name: 'Delete January 2025 pay run' })
    fireEvent.click(within(deleteDialog).getByRole('button', { name: 'Delete pay run' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr-draft', 'DELETE')).toHaveLength(1),
    )
    view.unmount()

    // Also verifies Recalculate action button on PayRunPayslipsPage for draft runs
    renderHrms('/hrms/payroll/runs/pr-draft')
    expect(await screen.findByRole('checkbox', { name: 'Add signature to payslips' })).toBeChecked()
    fireEvent.click(await screen.findByRole('button', { name: 'Recalculate' }))
    await waitFor(() =>
      expect(sent(calls, '/hrms/payroll/runs/pr-draft/recalculate', 'POST')).toHaveLength(2),
    )
  })

  it('lets employees and site managers inspect complete payslips and download PDFs', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:my-payslip')
    URL.revokeObjectURL = vi.fn()
    const slip = {
      id: 'ps1',
      pay_run_id: 'pr1',
      employee_code: 'EMP-0001',
      employee_name: 'Mahesh P',
      pay_month: '2026-11-01',
      pay_run_status: 'paid',
      paid_at: '2026-11-30T00:00:00Z',
      designation: 'Project Engineer',
      department_name: 'Civil',
      bank_name: 'ICICI Bank',
      bank_account_last4: '1234',
      basic_pay: '30000.00',
      allowances: '5000.00',
      overtime_hours: '0.00',
      overtime_pay: '0.00',
      gross_pay: '35000.00',
      unpaid_leave_days: '0.0',
      lop_deduction: '0.00',
      other_deductions: '1000.00',
      total_deductions: '1000.00',
      net_pay: '34000.00',
    }
    const handlers = {
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/me/payslips': { body: { items: [slip], total: 1, limit: 100, offset: 0 } },
      '/hrms/me/payslips/ps1': { body: slip },
      '/hrms/me/payslips/ps1/pdf': { body: new Blob(['%PDF-1.5']) },
    }

    startSession(
      {
        id: 'u-emp',
        name: 'Mahesh P',
        email: 'mahesh@acme.test',
        organization: 'Acme Builders',
        roleLabel: 'Member',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:attendance_view_own'] },
      },
      'tok',
      600,
    )
    const { calls } = mockApi(handlers)
    const empView = renderHrms('/hrms/me/payslips')
    expect(await screen.findByText('November 2026')).toBeInTheDocument()
    expect(screen.getByText('₹1,000')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }))
    await waitFor(() => expect(sent(calls, '/hrms/me/payslips/ps1/pdf', 'GET')).toHaveLength(1))
    fireEvent.click(screen.getByRole('button', { name: 'View breakdown' }))
    expect(
      await screen.findByRole('dialog', { name: 'Payslip · November 2026' }),
    ).toBeInTheDocument()
    empView.unmount()

    startSession(
      {
        id: 'u-site',
        name: 'Site Manager',
        email: 'manager@acme.test',
        organization: 'Acme Builders',
        roleLabel: 'Member',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:attendance_record', 'hrms:leave_own'] },
      },
      'tok',
      600,
    )
    mockApi(handlers)
    renderHrms('/hrms/site/payslips')
    expect(screen.getByRole('link', { name: 'My payslips' })).toHaveAttribute(
      'href',
      '/hrms/site/payslips',
    )
    expect(await screen.findByText('November 2026')).toBeInTheDocument()
  })
})
