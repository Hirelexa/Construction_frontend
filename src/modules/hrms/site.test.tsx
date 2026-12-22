import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import { localDate } from './portals/site/today'

const SITE_MANAGER = [
  'hrms:attendance_record',
  'hrms:attendance_bulk',
  'hrms:worker_initiate',
  'hrms:allocation_manage',
  'hrms:muster_generate',
  'hrms:muster_view',
  'hrms:leave_own',
]

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const PROJECTS = page([{ id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' }])

const SCOPE = {
  as_of: '2026-12-08',
  assignments: [
    {
      project_id: 'p1',
      project_code: 'CED',
      project_name: 'Cedar',
      site_id: null,
      site_name: null,
      role: 'site_manager',
      valid_from: '2026-12-01',
      valid_to: null,
    },
  ],
}
const SUMMARY = {
  work_date: '2026-12-08',
  deployed_workers: 6,
  attendance_recorded: 4,
  present: 3,
  absent: 1,
  half_day: 0,
  not_yet_marked: 2,
  overtime_pending_hr: 1,
  attendance_exceptions: 3,
  musters_to_submit: 1,
  musters_returned: 0,
  replacements_open: 0,
  invoices_to_verify: 0,
}

const sent = (calls: Call[], path: string, method: string) =>
  calls.filter((call) => call.url.endsWith(path) && call.init.method === method)

function signInAsSiteManager() {
  startSession(
    {
      id: 'u1',
      name: 'Site Manager',
      email: 'manager@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Member',
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: SITE_MANAGER },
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

describe('Site Manager portal', () => {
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

  it('opens on the site home and says who is deployed and who is not yet marked', async () => {
    signInAsSiteManager()
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/home/summary?work_date=${localDate()}`]: { body: SUMMARY },
    })
    renderAt('/hrms')

    expect(screen.getByRole('navigation', { name: 'HRMS navigation' })).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Site manager portal' }),
    ).not.toBeInTheDocument()
    expect(await screen.findByText('Deployed workers')).toBeInTheDocument()
    expect(screen.getByText('Not yet marked')).toBeInTheDocument()
    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/site/home')
  })

  it('lets a site manager submit leave for their linked employee record', async () => {
    signInAsSiteManager()
    const leaveRequest = {
      id: 'leave-1',
      policy_id: 'policy-1',
      employee_code: 'EMP-001',
      employee_name: 'Site Manager',
      start_date: '2026-12-15',
      end_date: '2026-12-16',
      days_count: '2.0',
      reason: 'Personal work',
      status: 'pending',
      review_note: null,
      created_at: '2026-12-09T08:00:00Z',
    }
    const { calls } = mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      '/hrms/leave/policies?limit=20&offset=0': {
        body: {
          items: [
            {
              id: 'policy-1',
              name: 'Annual leave',
              code: 'ANNUAL',
              annual_quota_days: '20',
              is_paid: true,
              status: 'active',
              created_at: '2026-12-01T08:00:00Z',
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        },
      },
      '/hrms/leave/requests?limit=20&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
      '/hrms/leave/my-requests': { status: 201, body: leaveRequest },
    })
    renderAt('/hrms/site/leave')

    expect(screen.getByRole('link', { name: 'Leave' })).toHaveAttribute('href', '/hrms/site/leave')
    fireEvent.click(await screen.findByRole('button', { name: 'Request leave' }))
    const dialog = await screen.findByRole('dialog', { name: 'Request leave' })
    fireEvent.change(within(dialog).getByLabelText('Leave policy'), {
      target: { value: 'policy-1' },
    })
    fireEvent.change(within(dialog).getByLabelText('Leave start date'), {
      target: { value: '2026-12-15' },
    })
    fireEvent.change(within(dialog).getByLabelText('Leave end date'), {
      target: { value: '2026-12-16' },
    })
    fireEvent.change(within(dialog).getByLabelText('Leave reason'), {
      target: { value: 'Personal work' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Submit request' }))

    await waitFor(() => expect(sent(calls, '/hrms/leave/my-requests', 'POST')).toHaveLength(1))
    expect(bodyOf(sent(calls, '/hrms/leave/my-requests', 'POST')[0])).toEqual({
      policy_id: 'policy-1',
      start_date: '2026-12-15',
      end_date: '2026-12-16',
      reason: 'Personal work',
    })
  })

  it('lists what still needs fixing today', async () => {
    signInAsSiteManager()
    mockApi({
      '/projects?limit=20&offset=0': { body: PROJECTS },
      [`/hrms/site/exceptions?work_date=${localDate()}`]: {
        body: [
          {
            kind: 'not_marked',
            work_date: '2026-12-08',
            project_id: 'p1',
            project_name: 'Cedar',
            worker_id: 'w1',
            worker_code: 'W-0001',
            worker_name: 'Ravi Kumar',
            contractor_name: 'Apex Masonry',
            work_order_no: 'WO-001',
            attendance_id: null,
          },
        ],
      },
    })
    renderAt('/hrms/site/exceptions')

    expect(await screen.findByText(/Ravi Kumar/)).toBeInTheDocument()
    expect(screen.getByText('Not marked')).toBeInTheDocument()
    expect(screen.getByText('Mark attendance')).toBeInTheDocument()
  })
})
