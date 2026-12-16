import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import { localDate } from './portals/site/today'

const SITE_MANAGER_PART_C = [
  'hrms:attendance_record',
  'hrms:attendance_bulk',
  'hrms:worker_initiate',
  'hrms:allocation_manage',
  'hrms:progress_record',
  'hrms:handover_manage',
  'hrms:muster_generate',
  'hrms:muster_view',
  'hrms:leave_own',
]

const TODAY = localDate()
const MONTH_START = `${TODAY.slice(0, 8)}01`

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])

const SCOPE = {
  as_of: TODAY,
  assignments: [
    {
      project_id: 'p1',
      project_code: 'CED',
      project_name: 'Cedar',
      site_id: 's1',
      site_name: 'Gate 1',
      role: 'site_manager',
      valid_from: '2026-12-01',
      valid_to: null,
    },
  ],
}

const OPTIONS = {
  sites: [{ id: 's1', name: 'Gate 1' }],
  workers: [
    {
      allocation_id: 'alloc1',
      worker_id: 'w1',
      worker_code: 'W-0001',
      full_name: 'Ravi Kumar',
      trade_id: 't1',
      trade_name: 'Mason',
      skill_level: 'skilled',
      contractor_id: 'c1',
      contractor_name: 'Apex Masonry',
      work_order_id: 'wo1',
      work_order_no: 'WO-001',
      shift_id: 'sh1',
      shift_name: 'Day',
      default_activity_id: 'a1',
      default_activity_name: 'EXC-01 · Foundation Excavation',
      default_location_id: 'loc1',
      default_location_label: 'Tower A / Ground',
    },
  ],
  shifts: [{ id: 'sh1', name: 'Day', start_time: '08:00', end_time: '17:00', break_minutes: 60 }],
  locations: [{ id: 'loc1', label: 'Tower A / Ground' }],
  activities: [{ id: 'a1', code: 'EXC-01', name: 'Foundation Excavation', uom: 'm3' }],
}

const sent = (calls: Call[], path: string, method: string) =>
  calls.filter((call) => call.url.endsWith(path) && (call.init.method ?? 'GET') === method)

function signInSiteManager() {
  startSession(
    {
      id: 'acc-1',
      name: 'Site Manager',
      email: 'manager@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Member',
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: SITE_MANAGER_PART_C },
    },
    'tok',
    600,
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

describe('Part C: activity grouping, progress, productivity, handovers', () => {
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

  it('prefills activity and location defaults in Daily attendance when picking a worker', async () => {
    signInSiteManager()
    const api = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/attendance-options?project_id=p1&work_date=${TODAY}&work_site_id=s1`]: {
        body: OPTIONS,
      },
      [`/hrms/site-attendance?from=${TODAY}&to=${TODAY}&limit=100&project_id=p1&work_site_id=s1`]: {
        body: page([]),
      },
      '/hrms/site-attendance': { status: 201, body: { id: 'att1' } },
    })

    renderAt('/hrms/site/attendance')

    const workerSelect = await screen.findByLabelText('Worker')
    fireEvent.change(workerSelect, { target: { value: 'w1' } })

    expect(
      screen.getByText(/Default allocation: EXC-01 · Foundation Excavation/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('WBS activity')).toHaveValue('a1')
    expect(screen.getByLabelText('Tower / floor / zone')).toHaveValue('loc1')

    fireEvent.click(screen.getByRole('button', { name: 'Record attendance' }))
    await waitFor(() =>
      expect(sent(api.calls, '/api/v1/hrms/site-attendance', 'POST')).toHaveLength(1),
    )
    expect(bodyOf(sent(api.calls, '/api/v1/hrms/site-attendance', 'POST')[0])).toMatchObject({
      worker_id: 'w1',
      activity_id: 'a1',
      location_id: 'loc1',
    })
  })

  it('logs daily physical progress and renders recorded entries', async () => {
    signInSiteManager()
    const createdEntry = {
      id: 'prog-1',
      project_id: 'p1',
      project_name: 'Cedar',
      work_site_id: 's1',
      work_site_name: 'Gate 1',
      location_id: 'loc1',
      location_label: 'Tower A / Ground',
      activity_id: 'a1',
      activity_code: 'EXC-01',
      activity_name: 'Foundation Excavation',
      work_date: TODAY,
      planned_qty: '25.000',
      completed_qty: '20.000',
      uom: 'm3',
      labour_hours_snapshot: '16.00',
      delay_reason: 'Morning rain',
      notes: null,
      photo_keys: [],
      recorded_by: 'acc-1',
      created_at: new Date().toISOString(),
    }
    let logged = false
    const api = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/attendance-options?project_id=p1&work_date=${TODAY}&work_site_id=s1`]: {
        body: OPTIONS,
      },
      [`/hrms/site/progress?limit=100&project_id=p1&work_site_id=s1&from=${TODAY}&to=${TODAY}`]:
        () => ({
          body: logged ? page([createdEntry]) : page([]),
        }),
      '/hrms/site/progress': () => {
        logged = true
        return { status: 201, body: createdEntry }
      },
    })

    renderAt('/hrms/site/progress')

    const activitySelect = await screen.findByLabelText('WBS activity')
    fireEvent.change(activitySelect, { target: { value: 'a1' } })
    fireEvent.change(screen.getByLabelText(/Planned quantity/), { target: { value: '25' } })
    fireEvent.change(screen.getByLabelText(/Completed quantity/), { target: { value: '20' } })
    fireEvent.change(screen.getByLabelText('Delay reason (optional)'), {
      target: { value: 'Morning rain' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Record daily progress' }))

    await waitFor(() =>
      expect(sent(api.calls, '/api/v1/hrms/site/progress', 'POST')).toHaveLength(1),
    )
    expect(await screen.findByText('20.000 / 25.000 m3')).toBeInTheDocument()
    expect(screen.getByText('16.00 labour hrs')).toBeInTheDocument()
  })

  it('submits shift handovers and lets another supervisor acknowledge', async () => {
    signInSiteManager()
    const incomingHandover = {
      id: 'ho-other',
      project_id: 'p1',
      project_name: 'Cedar',
      work_site_id: 's1',
      work_site_name: 'Gate 1',
      shift_id: 'sh1',
      shift_name: 'Day',
      handover_date: TODAY,
      outgoing_account_id: 'acc-other',
      outgoing_name: 'Previous Lead',
      incoming_account_id: null,
      incoming_name: null,
      active_activities_summary: 'Slab rebar 75% done',
      manpower_summary: '8 present · 0 absent',
      open_issues: null,
      status: 'submitted' as const,
      acknowledged_at: null,
      acknowledgement_note: null,
      created_at: new Date().toISOString(),
    }
    const api = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/attendance-options?project_id=p1&work_date=${TODAY}&work_site_id=s1`]: {
        body: OPTIONS,
      },
      '/hrms/site/handovers?limit=100&project_id=p1&work_site_id=s1': {
        body: page([incomingHandover]),
      },
      '/hrms/site/handovers/ho-other/acknowledge': {
        status: 200,
        body: {
          ...incomingHandover,
          incoming_account_id: 'acc-1',
          incoming_name: 'Site Manager',
          status: 'acknowledged',
          acknowledged_at: new Date().toISOString(),
          acknowledgement_note: 'Crew briefed',
        },
      },
    })

    renderAt('/hrms/site/handover')

    expect(await screen.findByText(/Slab rebar 75% done/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Acknowledge handover' }))
    fireEvent.change(screen.getByLabelText('Acknowledgement note'), {
      target: { value: 'Crew briefed' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm acknowledgement' }))

    await waitFor(() =>
      expect(
        sent(api.calls, '/api/v1/hrms/site/handovers/ho-other/acknowledge', 'POST'),
      ).toHaveLength(1),
    )
    expect(
      bodyOf(sent(api.calls, '/api/v1/hrms/site/handovers/ho-other/acknowledge', 'POST')[0]),
    ).toEqual({
      note: 'Crew briefed',
    })
  })

  it('displays labour productivity metrics without cost columns when wages are masked', async () => {
    signInSiteManager()
    mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/labour-productivity?from=${MONTH_START}&to=${TODAY}`]: {
        body: [
          {
            project_id: 'p1',
            project_name: 'Cedar',
            activity_id: 'a1',
            activity_code: 'EXC-01',
            activity_name: 'Foundation Excavation',
            uom: 'm3',
            planned_qty: '25.000',
            completed_qty: '20.000',
            worker_days: 2,
            regular_hours: '16.00',
            overtime_hours: '2.00',
            total_hours: '18.00',
            total_wage: null,
            hours_per_unit: '0.900',
            cost_per_unit: null,
          },
        ],
      },
    })

    renderAt('/hrms/site/productivity')

    expect(await screen.findByText('EXC-01 · Foundation Excavation')).toBeInTheDocument()
    expect(screen.getByText('20.000 / 25.000 m3')).toBeInTheDocument()
    expect(screen.getByText('0.900 hrs/m3')).toBeInTheDocument()
    expect(screen.queryByText('Total wage')).not.toBeInTheDocument()
  })

  it('shows HR productivity from the project list without asking for a site scope', async () => {
    startSession(
      {
        id: 'acc-hr',
        name: 'HR Manager',
        email: 'hr@acme.test',
        organization: 'Acme Builders',
        roleLabel: 'Member',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:view', 'hrms:manage', 'hrms:wage_rate_view'] },
      },
      'tok',
      600,
    )
    const api = mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
      [`/hrms/labour-productivity?from=${MONTH_START}&to=${TODAY}`]: { body: [] },
    })

    renderAt('/hrms/productivity')

    expect(await screen.findByRole('option', { name: 'Cedar' })).toBeInTheDocument()
    expect(api.calls.filter((call) => call.url.includes('/hrms/site/me/scope'))).toHaveLength(0)
  })
})
