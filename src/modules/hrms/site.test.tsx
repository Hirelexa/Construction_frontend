import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { mockApi } from '../../test/mockApi'
import { localDate } from './portals/site/today'

const SITE_MANAGER = [
  'hrms:attendance_record',
  'hrms:attendance_bulk',
  'hrms:worker_initiate',
  'hrms:allocation_manage',
  'hrms:muster_generate',
  'hrms:muster_view',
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
      '/projects?limit=100&offset=0': { body: PROJECTS },
      '/hrms/site/me/scope': { body: SCOPE },
      [`/hrms/site/home/summary?work_date=${localDate()}`]: { body: SUMMARY },
    })
    renderAt('/hrms')

    expect(screen.queryByRole('navigation', { name: 'HRMS navigation' })).not.toBeInTheDocument()
    expect(await screen.findByText('Deployed workers')).toBeInTheDocument()
    expect(screen.getByText('Not yet marked')).toBeInTheDocument()
    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/site/home')
  })

  it('lists what still needs fixing today', async () => {
    signInAsSiteManager()
    mockApi({
      '/projects?limit=100&offset=0': { body: PROJECTS },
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
