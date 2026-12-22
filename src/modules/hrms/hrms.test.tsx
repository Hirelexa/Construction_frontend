import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { resetProject } from '../../shared/project/project'
import { apiError, bodyOf, mockApi, type Call } from '../../test/mockApi'
import { todayIso } from './helpers'

vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(() => Promise.resolve('data:image/png;base64,AAAA')) },
}))

const PROJECTS = '/projects?limit=20&offset=0'
const ALL = ['hrms:view', 'hrms:manage', 'hrms:recruit', 'hrms:attendance', 'hrms:biometrics']
const TODAY = todayIso()

type Routes = NonNullable<Parameters<typeof mockApi>[0]>

const person = (over: Record<string, unknown> = {}) => ({
  id: 'e1',
  employee_code: 'EMP-0001',
  full_name: 'Asha Rao',
  email: 'asha@example.com',
  phone: '+91 98765 43210',
  designation: 'Engineer',
  department_id: 'd1',
  department_name: 'Engineering',
  manager_id: null,
  manager_name: null,
  projects: [],
  employment_type: 'full_time',
  worker_kind: 'office',
  status: 'active',
  joined_on: '2026-01-05',
  exited_on: null,
  has_login: true,
  ...over,
})
const detail = (over: Record<string, unknown> = {}) => ({
  ...person(),
  user_id: 'u9',
  user_email: 'asha@acme.test',
  address: null,
  emergency_contact_name: null,
  emergency_contact_phone: null,
  notes: null,
  created_at: '2026-12-01T10:00:00Z',
  ...over,
})
const ASHA = person()
const RAVI = person({
  id: 'e2',
  employee_code: 'EMP-0002',
  full_name: 'Ravi Kumar',
  designation: null,
  department_id: null,
  department_name: null,
  worker_kind: 'site',
  status: 'on_notice',
  has_login: false,
})
const EMPLOYEES = {
  items: [ASHA, RAVI],
  total: 2,
  limit: 20,
  offset: 0,
  counts: { active: 1, on_notice: 1, exited: 0 },
}
const PICKER = { ...EMPLOYEES, limit: 100 }
const DEPARTMENT = {
  id: 'd1',
  name: 'Engineering',
  code: 'ENG',
  description: null,
  parent_id: null,
  parent_name: null,
  head_id: 'e1',
  head_name: 'Asha Rao',
  is_active: true,
  headcount: 7,
  open_positions: 2,
}
const SITE = {
  id: 's1',
  project_id: 'pid',
  project_name: 'Cedar',
  name: 'Main gate',
  latitude: '12.971600',
  longitude: '77.594600',
  radius_m: 100,
  is_active: true,
  qr_token: 'token-token-token-token-1',
  checked_in_now: 3,
}

const routes = (over: Routes = {}): Routes => ({
  [PROJECTS]: { body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 } },
  '/hrms/departments?include_inactive=false': { body: [DEPARTMENT] },
  '/hrms/employees?limit=20&offset=0': { body: PICKER },
  '/hrms/linkable-users': { body: [{ id: 'u2', name: 'Meera', email: 'meera@acme.test' }] },
  '/hrms/work-sites': { body: [SITE] },
  ...over,
})

const posts = (all: Call[], suffix: string, method = 'POST') =>
  all.filter((c) => c.url.endsWith(suffix) && c.init.method === method)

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
  signInWith(ALL)
})

/** The figure shown under a tile's label. */
const tile = (group: HTMLElement, label: string) =>
  within(group).getByText(label).nextElementSibling

describe('HRMS shell', () => {
  it('sends an employee away from a previous HR page to employee self-service', async () => {
    startSession(
      {
        id: 'employee',
        name: 'Esha Nair',
        email: 'employee@example.com',
        roleLabel: 'Employee',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:attendance_view_own'] },
      },
      'test-access-token',
      900,
    )
    mockApi(
      routes({
        '/hrms/me/profile': {
          body: {
            id: 'employee',
            employee_code: 'EMP-0001',
            full_name: 'Esha Nair',
            email: 'employee@example.com',
            phone: null,
            designation: null,
            department_id: null,
            employment_type: 'full_time',
            worker_kind: 'office',
            status: 'active',
            joined_on: '2026-01-05',
            exited_on: null,
            address: null,
            emergency_contact_name: null,
            emergency_contact_phone: null,
          },
        },
        '/hrms/me/leave': { body: { policies: [], requests: [] } },
        '/hrms/me/payslips': { body: { items: [], total: 0, limit: 100, offset: 0 } },
      }),
    )
    renderAt('/hrms/employees')

    expect(await screen.findByRole('heading', { name: 'Welcome, Esha Nair' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/me/home')
  })

  it('supports employee quick actions and a return link to the portal home', async () => {
    startSession(
      {
        id: 'employee',
        name: 'Esha Nair',
        email: 'employee@example.com',
        roleLabel: 'Member',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:attendance_view_own'] },
      },
      'test-access-token',
      900,
    )
    mockApi(
      routes({
        '/hrms/me/profile': {
          body: {
            id: 'employee',
            employee_code: 'EMP-0001',
            full_name: 'Esha Nair',
            email: 'employee@example.com',
            phone: null,
            designation: null,
            department_id: null,
            employment_type: 'full_time',
            worker_kind: 'office',
            status: 'active',
            joined_on: '2026-01-05',
            exited_on: null,
            address: null,
            emergency_contact_name: null,
            emergency_contact_phone: null,
          },
        },
        '/hrms/me/leave': {
          body: {
            policies: [
              {
                id: 'leave-casual',
                name: 'Casual Leave',
                code: 'CL',
                annual_quota_days: '12',
                is_paid: true,
              },
            ],
            requests: [],
          },
        },
        '/hrms/me/payslips': { body: { items: [], total: 0, limit: 100, offset: 0 } },
        '/hrms/me/attendance': {
          body: {
            employee_id: 'employee',
            employee_name: 'Esha Nair',
            open_record: null,
            recent: [],
          },
        },
      }),
    )
    renderAt('/hrms/me/home')

    expect(screen.queryByRole('navigation', { name: 'HRMS navigation' })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Welcome, Esha Nair' })).toBeInTheDocument()

    const actions = [
      { label: /View profile/, heading: 'My profile' },
      { label: /My attendance/, heading: 'My attendance' },
      { label: /Request leave/, heading: 'Leave self-service' },
      { label: /View payslips/, heading: 'Payslips' },
    ]

    for (const action of actions) {
      fireEvent.click(screen.getByRole('link', { name: action.label }))
      expect(await screen.findByRole('heading', { name: action.heading })).toBeInTheDocument()
      if (action.heading === 'Leave self-service') {
        expect(screen.getByRole('option', { name: 'Casual Leave' })).toBeInTheDocument()
      }
      fireEvent.click(screen.getByRole('link', { name: 'Back to home' }))
      expect(await screen.findByRole('heading', { name: 'Welcome, Esha Nair' })).toBeInTheDocument()
    }
  })

  it('explains when no active leave types are configured', async () => {
    startSession(
      {
        id: 'employee',
        name: 'Esha Nair',
        email: 'employee@example.com',
        roleLabel: 'Member',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:attendance_view_own'] },
      },
      'test-access-token',
      900,
    )
    mockApi(routes({ '/hrms/me/leave': { body: { policies: [], requests: [] } } }))
    renderAt('/hrms/me/leave')

    expect(await screen.findByRole('status')).toHaveTextContent(
      'No active leave types are configured.',
    )
    expect(screen.getByRole('combobox', { name: 'Leave type' })).toBeDisabled()
  })

  it('opens on the dashboard, as CRM does', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms')
    const heading = await screen.findByRole('heading', { name: 'HRMS dashboard' })
    expect(heading).toHaveClass('sr-only')
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    expect(window.location.pathname).toBe('/hrms/dashboard')
  })

  it('shows the day, people present and headcount when hovering the attendance trend', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms/dashboard')
    await screen.findByRole('heading', { name: 'HRMS dashboard' })
    const days = within(screen.getByRole('list', { name: 'Attendance trend' })).getAllByRole(
      'listitem',
    )
    fireEvent.mouseMove(days[1], { clientX: 30, clientY: 20 })
    const tip = screen.getByRole('status')
    expect(tip).toHaveTextContent('28 Nov')
    expect(tip).toHaveTextContent('People present')
    expect(tip).toHaveTextContent('10')
    fireEvent.mouseLeave(screen.getByRole('list', { name: 'Attendance trend' }).parentElement!)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows all sections in the top bar, with the open one marked and no project switcher', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms/dashboard')
    await screen.findByRole('heading', { name: 'HRMS dashboard' })
    const bar = screen.getByRole('navigation', { name: 'HRMS navigation' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      'Dashboard',
      'Employees',
      'Departments',
      'Recruitment',
      'Attendance',
      'Site assignments',
      'Biometrics',
      'Leave',
      'Shifts & rosters',
      'Timesheets',
      'Contract labour',
      'Workers & deployments',
      'Safety & compliance',
      'Payroll & performance',
      'Labour productivity',
    ])
    expect(within(bar).getByRole('link', { name: 'Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(within(bar).getByRole('link', { name: 'Employees' })).not.toHaveAttribute('aria-current')
    expect(screen.queryByRole('button', { name: 'Project switcher' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'HRMS sections' })).toBeNull()
  })

  it('lists site assignments from the server, not sample data', async () => {
    mockApi(
      routes({
        '/hrms/site/assignment-options': {
          body: {
            people: [{ account_id: 'a1', name: 'Kiran', email: 'kiran@acme.test' }],
            projects: [{ id: 'pid', name: 'Cedar' }],
            sites: [],
          },
        },
        '/hrms/site/assignments': {
          body: [
            {
              id: 'sa1',
              account_id: 'a1',
              person_name: 'Kiran',
              person_email: 'kiran@acme.test',
              project_id: 'pid',
              project_name: 'Cedar',
              work_site_id: null,
              work_site_name: null,
            },
          ],
        },
      }),
    )
    renderAt('/hrms/site-assignments')
    expect(await screen.findByRole('button', { name: 'Remove Kiran from Cedar' })).toBeVisible()
    expect(screen.queryByText(/Demo data only/)).toBeNull()
  })

  it('lists every section in the sidebar, with no scroll arrows', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms/dashboard')
    await screen.findByRole('heading', { name: 'HRMS dashboard' })
    expect(screen.getByRole('navigation', { name: 'HRMS navigation' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Show later sections' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Show earlier sections' })).toBeNull()
  })

  it('moves between the sections from the top bar', async () => {
    mockApi(
      routes({
        '/hrms/dashboard': { body: DASHBOARD },
        '/hrms/employees?limit=20&offset=0': { body: EMPLOYEES },
      }),
    )
    renderAt('/hrms/dashboard')
    await screen.findByRole('heading', { name: 'HRMS dashboard' })
    const bar = screen.getByRole('navigation', { name: 'HRMS navigation' })
    fireEvent.click(within(bar).getByRole('link', { name: 'Employees' }))
    expect(await screen.findByRole('heading', { name: 'Employees' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/employees')
    expect(within(bar).getByRole('link', { name: 'Employees' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('offers only the sections the role may open', async () => {
    signInWith([])
    mockApi(
      routes({
        '/hrms/attendance/me': {
          body: { employee_id: null, employee_name: null, open_record: null, recent: [] },
        },
      }),
    )
    renderAt('/hrms/attendance')
    const bar = await screen.findByRole('navigation', { name: 'HRMS navigation' })
    expect(
      within(bar)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Attendance'])
  })

  it('keeps the overview page at /hrms/overview, with all twelve areas live and linked', async () => {
    mockApi(routes())
    renderAt('/hrms/overview')
    expect(await screen.findByRole('heading', { name: 'HRMS' })).toBeInTheDocument()
    const built: [string, string][] = [
      ['HRMS dashboard', '/hrms/dashboard'],
      ['Employees', '/hrms/employees'],
      ['Departments', '/hrms/departments'],
      ['Recruitment', '/hrms/recruitment'],
      ['Attendance (QR & GPS)', '/hrms/attendance'],
      ['Biometrics', '/hrms/biometrics'],
      ['Leave', '/hrms/leave'],
      ['Shifts & rosters', '/hrms/shifts'],
      ['Timesheets', '/hrms/timesheets'],
      ['Contract labour', '/hrms/contract-labour'],
      ['Safety & compliance', '/hrms/safety'],
      ['Payroll & performance', '/hrms/payroll'],
    ]
    for (const [title, to] of built) {
      expect(screen.getByRole('link', { name: `Open ${title}` })).toHaveAttribute('href', to)
    }
    expect(screen.getAllByText('Live')).toHaveLength(12)
  })

  it('links the dashboard to the overview, and a card to its page', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms/dashboard')
    fireEvent.click(await screen.findByRole('link', { name: 'All modules' }))
    fireEvent.click(await screen.findByRole('link', { name: 'Open HRMS dashboard' }))
    expect(await screen.findByRole('heading', { name: 'HRMS dashboard' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/hrms/dashboard')
  })

  it('opens Payroll & performance at its own address, with the bar in place', async () => {
    mockApi(
      routes({
        '/hrms/performance/appraisals?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
      }),
    )
    renderAt('/hrms/payroll')
    expect(
      await screen.findByRole('heading', { name: 'Payroll & performance' }),
    ).toBeInTheDocument()
    const bar = screen.getByRole('navigation', { name: 'HRMS navigation' })
    expect(within(bar).getByRole('link', { name: 'Payroll & performance' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('opens each workforce ops area from the top bar', async () => {
    mockApi(
      routes({
        '/hrms/leave/policies?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/leave/requests?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/shifts?limit=20&offset=0': { body: { items: [], total: 0, limit: 100, offset: 0 } },
        '/hrms/rosters?limit=20&offset=0': { body: { items: [], total: 0, limit: 100, offset: 0 } },
        '/hrms/timesheets?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/labour/contractors?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/labour/deployments?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/labour/muster-rolls?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/safety/permits?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/safety/toolbox-talks?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
        '/hrms/safety/incidents?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
      }),
    )
    for (const [path, heading] of [
      ['leave', 'Leave management'],
      ['shifts', 'Shifts & rosters'],
      ['timesheets', 'Timesheets'],
      ['contract-labour', 'Contract labour'],
      ['safety', 'Safety & compliance'],
    ]) {
      const view = renderAt(`/hrms/${path}`)
      expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument()
      if (path === 'contract-labour') {
        expect(screen.getByRole('link', { name: 'Manage workers' })).toHaveAttribute(
          'href',
          '/hrms/workforce',
        )
      }
      view.unmount()
    }
  })

  it('gives the QR scan page no section bar', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: () => undefined },
    })
    mockApi(
      routes({
        '/hrms/attendance/me': {
          body: { employee_id: 'e1', employee_name: 'Asha Rao', open_record: null, recent: [] },
        },
      }),
    )
    renderAt('/hrms/scan/token-token-token-token-1')
    expect(await screen.findByRole('button', { name: 'Check in now' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'HRMS navigation' })).toBeNull()
  })

  it('asks for access instead of loading a page the role cannot see', async () => {
    signInWith([])
    const { calls } = mockApi(routes())
    renderAt('/hrms/employees')
    expect(await screen.findByText('You do not have access to this page')).toBeInTheDocument()
    expect(calls.some((c) => c.url.includes('/hrms/employees'))).toBe(false)
  })
})

const DASHBOARD = {
  as_of: TODAY,
  headcount: 12,
  active: 10,
  on_notice: 2,
  exited_this_month: 1,
  by_department: [
    { label: 'Engineering', count: 8 },
    { label: 'Operations', count: 4 },
  ],
  by_kind: [{ label: 'office', count: 9 }],
  by_type: [{ label: 'full_time', count: 11 }],
  attendance: { total: 12, working: 3, present: 6, absent: 3, total_hours: '40.50' },
  attendance_trend: [
    { date: '2026-11-27', present: 9 },
    { date: '2026-11-28', present: 10 },
  ],
  open_positions: 2,
  open_vacancies: 5,
  in_pipeline: 4,
  pipeline: [
    { label: 'applied', count: 2 },
    { label: 'screening', count: 1 },
    { label: 'interview', count: 1 },
    { label: 'offer', count: 0 },
  ],
  devices_active: 2,
  devices_offline: 1,
  enrolled: 14,
  employees_without_login: 3,
  recent_hires: [
    {
      id: 'e5',
      employee_code: 'EMP-0005',
      full_name: 'Meera Nair',
      designation: 'Surveyor',
      department_name: 'Operations',
      joined_on: '2026-11-30',
    },
  ],
}

describe('HRMS dashboard', () => {
  it('shows the server figures and what needs attention', async () => {
    mockApi(routes({ '/hrms/dashboard': { body: DASHBOARD } }))
    renderAt('/hrms/dashboard')
    const totals = await screen.findByLabelText('HRMS totals')
    expect(screen.getByRole('img', { name: 'Headcount: 2 on notice' })).toHaveAttribute(
      'title',
      '2 on notice',
    )
    expect(tile(totals, 'Active')).toHaveTextContent('10')
    expect(tile(totals, 'Left this month')).toHaveTextContent('1')
    expect(tile(totals, 'Working now')).toHaveTextContent('3')
    expect(tile(totals, 'Absent today')).toHaveTextContent('3')
    expect(tile(totals, 'Devices online')).toHaveTextContent('1')

    const departments = screen.getByLabelText('Headcount by department')
    expect(within(departments).getByText('Engineering').closest('li')).toHaveTextContent('67%')
    expect(within(departments).getByText('Operations').closest('li')).toHaveTextContent('33%')

    const attention = screen.getByLabelText('Needs attention')
    expect(within(attention).getByText(/3 people have no attendance today/)).toBeInTheDocument()
    expect(
      within(attention).getByText(/1 biometric device\(s\) have not been heard/),
    ).toBeInTheDocument()
    expect(within(attention).getByText(/3 employees have no login/)).toBeInTheDocument()
    expect(within(attention).getByText(/5 vacancies/)).toBeInTheDocument()

    expect(
      within(screen.getByLabelText('Recent joiners')).getByText('Meera Nair'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByLabelText('Workforce operations')).getByRole('link', {
        name: /Payroll & performance/,
      }),
    ).toHaveAttribute('href', '/hrms/payroll')
  })

  it('says so when nothing needs attention or no employees have joined yet', async () => {
    mockApi(
      routes({
        '/hrms/dashboard': {
          body: {
            ...DASHBOARD,
            attendance: { ...DASHBOARD.attendance, absent: 0 },
            devices_offline: 0,
            employees_without_login: 0,
            open_vacancies: 0,
            by_department: [],
            recent_hires: [],
          },
        },
      }),
    )
    renderAt('/hrms/dashboard')
    expect(await screen.findByText('Nothing needs attention.')).toBeInTheDocument()
    expect(screen.getByText('No one has joined yet.')).toBeInTheDocument()
    expect(screen.getByText('No employees yet.')).toBeInTheDocument()
  })

  it('shows the server message when the figures cannot be loaded', async () => {
    mockApi(
      routes({
        '/hrms/dashboard': { status: 500, body: apiError('internal_error', 'The server is busy.') },
      }),
    )
    renderAt('/hrms/dashboard')
    expect(await screen.findByText('The server is busy.')).toBeInTheDocument()
  })
})

describe('HRMS employees', () => {
  const list = (over: Routes = {}) =>
    routes({ '/hrms/employees?limit=20&offset=0': { body: EMPLOYEES }, ...over })

  it('lists the directory with counts by status', async () => {
    mockApi(list())
    renderAt('/hrms/employees')
    expect(await screen.findByLabelText('Open Asha Rao')).toHaveTextContent('EMP-0001')
    expect(screen.getByLabelText('Open Asha Rao')).not.toHaveTextContent('Engineer')
    expect(screen.getByRole('columnheader', { name: /^Designation/ })).toBeInTheDocument()
    expect(screen.getByText('Engineer')).toBeInTheDocument()
    expect(screen.getByLabelText('Open Ravi Kumar')).toBeInTheDocument()
    for (const name of ['All (2)', 'Active (1)', 'On notice (1)', 'Left (0)']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.getAllByText('On notice').length).toBeGreaterThan(0) // the badge and the tile
  })

  it('asks the server to filter, rather than filtering what it has', async () => {
    const { calls } = mockApi(
      list({
        '/hrms/employees?q=asha&limit=20&offset=0': {
          body: { ...EMPLOYEES, items: [ASHA], total: 1 },
        },
        '/hrms/employees?status=active&limit=20&offset=0': {
          body: { ...EMPLOYEES, items: [ASHA], total: 1 },
        },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Ravi Kumar')
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: 'asha' } })
    await waitFor(() => expect(screen.queryByLabelText('Open Ravi Kumar')).toBeNull())
    expect(calls.some((c) => c.url.endsWith('q=asha&limit=20&offset=0'))).toBe(true)
    fireEvent.change(screen.getByLabelText('Search employees'), { target: { value: '' } })
    fireEvent.click(await screen.findByRole('button', { name: /^Active/ }))
    await waitFor(() =>
      expect(calls.some((c) => c.url.endsWith('status=active&limit=20&offset=0'))).toBe(true),
    )
  })

  it('says so when no one matches', async () => {
    mockApi(
      list({
        '/hrms/employees?limit=20&offset=0': {
          body: {
            ...EMPLOYEES,
            items: [],
            total: 0,
            counts: { active: 0, on_notice: 0, exited: 0 },
          },
        },
      }),
    )
    renderAt('/hrms/employees')
    expect(await screen.findByText('No employees yet')).toBeInTheDocument()
  })

  it('hides what the role cannot do', async () => {
    signInWith(['hrms:view'])
    mockApi(list())
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    expect(screen.queryByRole('button', { name: /Add employee/ })).toBeNull()
  })

  it('adds an employee with the details as typed and blanks as nothing', async () => {
    const { calls } = mockApi(
      list({
        '/hrms/employees': { status: 201, body: detail({ id: 'e3', full_name: 'Meera Nair' }) },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled() // a name is needed
    fireEvent.change(within(dialog).getByLabelText(/Full name/), {
      target: { value: ' Meera Nair ' },
    })
    fireEvent.change(within(dialog).getByLabelText('Kind of work'), { target: { value: 'site' } })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(posts(calls, '/hrms/employees')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees')[0])).toMatchObject({
      full_name: 'Meera Nair',
      worker_kind: 'site',
      employment_type: 'full_time',
      joined_on: TODAY,
      phone: null,
      email: null,
      department_id: null,
      user_id: null,
    })
  })

  it('offers office, site and both as the kind of work, and sends the one chosen', async () => {
    const { calls } = mockApi(
      list({
        '/hrms/employees': { status: 201, body: detail({ id: 'e4', full_name: 'Meera Nair' }) },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    const kind = within(dialog).getByLabelText('Kind of work')
    expect(
      within(kind)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Office', 'Site', 'Both'])
    fireEvent.change(within(dialog).getByLabelText(/Full name/), {
      target: { value: 'Meera Nair' },
    })
    fireEvent.change(kind, { target: { value: 'both' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, '/hrms/employees')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees')[0])).toMatchObject({ worker_kind: 'both' })
  })

  it('lets an employee be put on several projects, and sends them all', async () => {
    const { calls } = mockApi(
      list({
        [PROJECTS]: {
          body: {
            items: [
              { id: 'pid', name: 'Cedar' },
              { id: 'p2', name: 'Maple' },
            ],
            total: 2,
            limit: 100,
            offset: 0,
          },
        },
        '/hrms/employees': { status: 201, body: detail({ id: 'e5', full_name: 'Meera Nair' }) },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    fireEvent.change(within(dialog).getByLabelText(/Full name/), {
      target: { value: 'Meera Nair' },
    })
    const projects = await within(dialog).findByRole('group', { name: 'Projects (sites)' })
    expect(within(projects).getByText('None selected')).toBeInTheDocument()
    fireEvent.click(await within(projects).findByRole('checkbox', { name: 'Cedar' }))
    fireEvent.click(within(projects).getByRole('checkbox', { name: 'Maple' }))
    expect(within(projects).getByText('2 selected')).toBeInTheDocument()
    fireEvent.click(within(projects).getByRole('checkbox', { name: 'Cedar' })) // and take one off
    expect(within(projects).getByText('1 selected')).toBeInTheDocument()
    fireEvent.click(within(projects).getByRole('checkbox', { name: 'Cedar' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, '/hrms/employees')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees')[0])).toMatchObject({
      project_ids: ['p2', 'pid'],
    })
  })

  it('filters the employee list by kind of work, including both', async () => {
    mockApi(list({}))
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    const filter = screen.getByLabelText('Kind of work')
    expect(
      within(filter)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['All kinds of work', 'Office', 'Site', 'Both'])
  })

  it('sends a portal invite when creating an employee with users:invite', async () => {
    signInWith([...ALL, 'users:invite'])
    const { calls } = mockApi(
      list({
        '/admin/module-roles?module_id=hrms': {
          body: [
            { id: 'role-admin', name: 'Administrator', is_system: true },
            { id: 'role-viewer', name: 'Viewer', is_system: false },
          ],
        },
        '/hrms/employees': {
          status: 201,
          body: detail({ id: 'e4', full_name: 'Suraz', email: 'suraz@acme.test', user_id: null }),
        },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    fireEvent.change(within(dialog).getByLabelText(/Full name/), { target: { value: 'Suraz' } })
    expect(within(dialog).queryByLabelText('Login user')).toBeNull()

    const inviteToggle = within(dialog).getByLabelText('Send a sign-in invitation by email')
    fireEvent.click(inviteToggle)
    expect(within(dialog).getByText('Email is needed to send an invitation')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()

    fireEvent.change(within(dialog).getByLabelText(/^Email/), {
      target: { value: 'suraz@acme.test' },
    })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeEnabled()
    fireEvent.click(save)

    await waitFor(() => expect(posts(calls, '/hrms/employees')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees')[0])).toMatchObject({
      full_name: 'Suraz',
      email: 'suraz@acme.test',
      user_id: null,
      invite_module_role_id: 'role-viewer',
    })
  })

  it('offers every HRMS role when adding an employee, and Administrator only to the admin', async () => {
    const roles = [
      { id: 'role-admin', name: 'Administrator' },
      { id: 'role-contractor', name: 'Contractor' },
      { id: 'role-employee', name: 'Employee' },
      { id: 'role-hr', name: 'HR Manager' },
      { id: 'role-safety', name: 'Safety Officer' }, // a custom role
      { id: 'role-site', name: 'Site Manager' },
    ]
    const offered = async () => {
      mockApi(list({ '/admin/module-roles?module_id=hrms': { body: roles } }))
      const view = renderAt('/hrms/employees')
      await screen.findByLabelText('Open Asha Rao')
      fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
      const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
      const select = await within(dialog).findByLabelText('Role in HRMS')
      await waitFor(() => expect(within(select).getAllByRole('option').length).toBeGreaterThan(1))
      const names = within(select)
        .getAllByRole<HTMLOptionElement>('option')
        .filter((o) => o.value !== '') // the empty placeholder
        .map((o) => o.textContent)
      view.unmount()
      return names
    }

    // The HR head: every role but Administrator (the server refuses it to them) and Contractor
    // (invited from the Contractors page, which names their company).
    signInWith([...ALL, 'users:invite'])
    expect(await offered()).toEqual(['Employee', 'HR Manager', 'Safety Officer', 'Site Manager'])

    // The organization's Administrator may give the Administrator role too.
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        isSystemRole: true,
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: [...ALL, 'users:invite'],
      },
      'test-access-token',
      900,
    )
    expect(await offered()).toEqual([
      'Administrator',
      'Employee',
      'HR Manager',
      'Safety Officer',
      'Site Manager',
    ])
  })

  it('shows and updates a linked employee portal role with users:manage', async () => {
    signInWith([...ALL, 'users:manage'])
    const { calls } = mockApi(
      list({
        '/admin/module-roles?module_id=hrms': {
          body: [
            { id: 'role-viewer', name: 'Viewer', is_system: false },
            { id: 'role-pm', name: 'Project manager', is_system: false },
          ],
        },
        '/hrms/employees/e1': (init) => {
          if (init.method === 'PATCH') {
            return {
              body: detail({ user_role_id: 'role-viewer', user_role_name: 'Viewer' }),
            }
          }
          return {
            body: detail({ user_role_id: 'role-viewer', user_role_name: 'Viewer' }),
          }
        },
        '/admin/modules/hrms/members/u9': { status: 200, body: { id: 'u9', role_id: 'role-pm' } },
      }),
    )
    renderAt('/hrms/employees')
    fireEvent.click(await screen.findByLabelText('Open Asha Rao'))
    const dialog = await screen.findByRole('dialog', { name: 'Asha Rao' })
    expect(await within(dialog).findByLabelText('Linked portal account')).toBeInTheDocument()
    const roleSelect = await within(dialog).findByLabelText('Role in HRMS')
    await waitFor(() => expect(roleSelect).toHaveValue('role-viewer'))
    fireEvent.change(roleSelect, { target: { value: 'role-pm' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(posts(calls, '/admin/modules/hrms/members/u9', 'PUT')).toHaveLength(1),
    )
    expect(bodyOf(posts(calls, '/admin/modules/hrms/members/u9', 'PUT')[0])).toEqual({
      role_id: 'role-pm',
    })
  })

  it('will not save a phone number or an email that is not one', async () => {
    mockApi(list())
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    fireEvent.change(within(dialog).getByLabelText(/Full name/), { target: { value: 'Meera' } })
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: 'abc' } })
    expect(within(dialog).getByText('Use digits, +, - and spaces')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), {
      target: { value: '+91 99999 11111' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'nope' } })
    expect(within(dialog).getByText('Not a valid email')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('has an Edit button on every row that opens the employee to change', async () => {
    const { calls } = mockApi(
      list({
        '/hrms/employees/e1': (init) =>
          init.method === 'PATCH'
            ? { body: detail({ designation: 'Lead engineer' }) }
            : { body: detail() },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    expect(screen.getByRole('button', { name: 'Actions for Ravi Kumar' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Actions for Asha Rao' }))
    expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Asha Rao' })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    expect(await within(dialog).findByLabelText('Employee status')).toHaveValue('Active')
    expect(within(dialog).getByLabelText('Platform role')).toBeInTheDocument()

    const designationInput = within(dialog).getByLabelText(/Designation/)
    fireEvent.change(designationInput, {
      target: { value: 'Lead engineer' },
    })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(posts(calls, '/hrms/employees/e1', 'PATCH')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees/e1', 'PATCH')[0])).toMatchObject({
      designation: 'Lead engineer',
    })
  })

  it('shows Employee status and Platform role fields and keeps Save disabled on invalid changes', async () => {
    mockApi(
      list({
        '/hrms/employees/e1': {
          body: detail({
            status: 'exited',
            exited_on: '2026-12-10',
            user_role_name: 'Contractor',
          }),
        },
      }),
    )
    renderAt('/hrms/employees')
    fireEvent.click(await screen.findByLabelText('Open Asha Rao'))
    const dialog = await screen.findByRole('dialog', { name: 'Asha Rao' })
    expect(await within(dialog).findByLabelText('Employee status')).toHaveValue(
      'Left · Left on 10 Dec 2026',
    )
    expect(within(dialog).getByLabelText('Platform role')).toHaveValue('Contractor')

    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()

    // Invalid phone edit must keep Save disabled even though a field changed
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: 'bad' } })
    expect(save).toBeDisabled()

    // Valid phone edit enables Save
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: '9876543210' } })
    expect(save).toBeEnabled()
  })

  it('offers no Edit button to a role that cannot manage employees', async () => {
    signInWith(['hrms:view'])
    mockApi(list())
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    expect(screen.queryByRole('button', { name: /^Actions for / })).toBeNull()
  })

  it('shows the server message when saving fails', async () => {
    mockApi(
      list({
        '/hrms/employees': {
          status: 409,
          body: apiError('conflict', 'This user is already linked to another employee.'),
        },
      }),
    )
    renderAt('/hrms/employees')
    await screen.findByLabelText('Open Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: /Add employee/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add employee' })
    fireEvent.change(within(dialog).getByLabelText(/Full name/), { target: { value: 'Meera' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(
      await within(dialog).findByText('This user is already linked to another employee.'),
    ).toBeInTheDocument()
  })

  it('puts someone on notice, and records an exit with the day', async () => {
    const { calls } = mockApi(
      list({
        '/hrms/employees/e1': { body: detail() },
        '/hrms/employees/e1/status': { body: detail({ status: 'on_notice' }) },
      }),
    )
    renderAt('/hrms/employees')
    fireEvent.click(await screen.findByLabelText('Open Asha Rao'))
    const dialog = await screen.findByRole('dialog', { name: 'Asha Rao' })
    expect(within(dialog).getByText('asha@acme.test')).toBeInTheDocument() // the linked login
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Put on notice' }))
    await waitFor(() => expect(posts(calls, '/hrms/employees/e1/status')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/employees/e1/status')[0])).toEqual({ status: 'on_notice' })

    fireEvent.click(await screen.findByLabelText('Open Asha Rao'))
    const again = await screen.findByRole('dialog', { name: 'Asha Rao' })
    fireEvent.click(await within(again).findByRole('button', { name: 'Record exit' }))
    fireEvent.change(within(again).getByLabelText(/Last day/), { target: { value: '2026-12-02' } })
    fireEvent.click(within(again).getByRole('button', { name: 'Confirm exit' }))
    await waitFor(() => expect(posts(calls, '/hrms/employees/e1/status')).toHaveLength(2))
    expect(bodyOf(posts(calls, '/hrms/employees/e1/status')[1])).toEqual({
      status: 'exited',
      exited_on: '2026-12-02',
    })
  })
})

describe('HRMS departments', () => {
  it('lists departments with their head, people and open positions', async () => {
    mockApi(routes())
    renderAt('/hrms/departments')
    expect(await screen.findByText('Engineering')).toBeInTheDocument()
    expect(screen.getByText('ENG')).toBeInTheDocument() // its code, under the name
    expect(screen.getAllByText('Asha Rao').length).toBeGreaterThan(0)
    expect(screen.getAllByText('7').length).toBeGreaterThan(0) // the people column and the header
    expect(
      screen.getByRole('img', { name: 'People: Not including those who left' }),
    ).toHaveAttribute('title', 'Not including those who left')
  })

  it('adds a department and keeps what the server says when the name is taken', async () => {
    let attempts = 0
    const { calls } = mockApi(
      routes({
        '/hrms/departments': (init) => {
          if (init.method !== 'POST') return { body: [DEPARTMENT] }
          attempts += 1
          return attempts === 1
            ? {
                status: 409,
                body: apiError('conflict', 'A department with this name already exists.'),
              }
            : { status: 201, body: { ...DEPARTMENT, id: 'd2', name: 'Operations' } }
        },
      }),
    )
    renderAt('/hrms/departments')
    fireEvent.click(await screen.findByRole('button', { name: /Add department/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add department' })
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'engineering' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(
      await within(dialog).findByText('A department with this name already exists.'),
    ).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'Operations' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, '/hrms/departments')).toHaveLength(2))
    expect(bodyOf(posts(calls, '/hrms/departments')[1])).toEqual({
      name: 'Operations',
      code: null,
      description: null,
      parent_id: null,
      head_id: null,
    })
  })

  it('closes a department with the one field that changes', async () => {
    const { calls } = mockApi(
      routes({
        '/hrms/departments/d1': { body: { ...DEPARTMENT, is_active: false } },
      }),
    )
    renderAt('/hrms/departments')
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Engineering' }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit Engineering' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close department' }))
    await waitFor(() => expect(posts(calls, '/hrms/departments/d1', 'PATCH')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/departments/d1', 'PATCH')[0])).toEqual({ is_active: false })
  })

  it('blocks deleting a department with mapped employees and deletes an empty one via Actions menu', async () => {
    const emptyDept = { ...DEPARTMENT, id: 'd2', name: 'HR', code: 'HR', headcount: 0 }
    const { calls } = mockApi(
      routes({
        '/hrms/departments?include_inactive=false': { body: [DEPARTMENT, emptyDept] },
        '/hrms/departments/d2': { status: 204, body: null },
      }),
    )
    renderAt('/hrms/departments')

    fireEvent.click(await screen.findByRole('button', { name: 'Actions for Engineering' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const blockedDialog = await screen.findByRole('dialog', { name: 'Delete Engineering' })
    expect(
      within(blockedDialog).getByText(
        /Cannot delete Engineering because 7 employees are still mapped/i,
      ),
    ).toBeInTheDocument()
    expect(within(blockedDialog).getByRole('button', { name: 'Delete department' })).toBeDisabled()
    fireEvent.click(within(blockedDialog).getByRole('button', { name: 'Cancel' }))

    fireEvent.click(screen.getByRole('button', { name: 'Actions for HR' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    const confirmDialog = await screen.findByRole('dialog', { name: 'Delete HR' })
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete department' }))
    await waitFor(() => expect(posts(calls, '/hrms/departments/d2', 'DELETE')).toHaveLength(1))
  })

  it('does not offer to add or edit without the permission', async () => {
    signInWith(['hrms:view'])
    mockApi(routes())
    renderAt('/hrms/departments')
    await screen.findByText('Engineering')
    expect(screen.queryByRole('button', { name: /Add department/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Actions for / })).toBeNull()
  })
})

const POSITION = {
  id: 'p1',
  title: 'Site Engineer',
  department_id: 'd1',
  department_name: 'Engineering',
  projects: [],
  openings: 2,
  employment_type: 'full_time',
  description: null,
  status: 'open',
  opened_on: '2026-11-20',
  closed_on: null,
  hired: 1,
  in_pipeline: 2,
  candidates: 3,
}
const candidate = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  position_id: 'p1',
  position_title: 'Site Engineer',
  department_name: 'Engineering',
  full_name: 'Ravi Kumar',
  email: null,
  phone: '+91 90000 00001',
  source: 'Referral',
  stage: 'applied',
  notes: null,
  rejected_reason: null,
  employee_id: null,
  stage_changed_at: '2026-12-01T10:00:00Z',
  created_at: '2026-12-01T10:00:00Z',
  ...over,
})
const CANDIDATES = {
  items: [candidate(), candidate({ id: 'c2', full_name: 'Sita Rao', stage: 'offer', phone: null })],
  total: 2,
  limit: 100,
  offset: 0,
  by_stage: { applied: 1, screening: 0, interview: 0, offer: 1, hired: 0, rejected: 0 },
}

describe('HRMS recruitment', () => {
  const recruiting = (over: Routes = {}) =>
    routes({
      '/hrms/positions?status=open': { body: [POSITION] },
      '/hrms/candidates?position_id=p1&limit=20&offset=0': { body: CANDIDATES },
      ...over,
    })

  it('shows the position, how many are filled and its candidates by stage', async () => {
    mockApi(recruiting())
    renderAt('/hrms/recruitment')
    const positions = await screen.findByLabelText('Positions')
    expect(
      within(positions).getByText('1 of 2 hired · 1 seat left · 2 candidates in progress'),
    ).toBeInTheDocument()
    const people = await screen.findByLabelText('Candidates')
    expect(within(people).getByText('Ravi Kumar')).toBeInTheDocument()
    expect(within(people).getByText('Sita Rao')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Offer (1)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'All (2)' })).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Open roles: Jobs accepting candidates' }),
    ).toHaveAttribute('title', 'Jobs accepting candidates')
    expect(
      screen.getByRole('img', { name: 'People to hire: Seats still empty in those roles' }),
    ).toHaveAttribute('title', 'Seats still empty in those roles')
    expect(
      screen.getByRole('img', {
        name: 'Candidates in progress: Applied, screening, interview or offer',
      }),
    ).toHaveAttribute('title', 'Applied, screening, interview or offer')
  })

  it('keeps the hiring totals on open roles when another tab is chosen', async () => {
    const closed = {
      ...POSITION,
      id: 'p9',
      title: 'Old Role',
      status: 'closed',
      openings: 5,
      hired: 0,
    }
    mockApi(
      recruiting({
        '/hrms/positions?status=closed': { body: [closed] },
        '/hrms/candidates?position_id=p9&limit=20&offset=0': { body: { ...CANDIDATES, items: [] } },
      }),
    )
    renderAt('/hrms/recruitment')
    await screen.findByLabelText('Positions')
    const totals = () => screen.getByText('People to hire').parentElement as HTMLElement
    expect(within(totals()).getByText('1')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Closed' }))
    expect((await screen.findAllByText('Old Role')).length).toBeGreaterThan(0)
    expect(screen.getByText('Open roles').parentElement).toHaveTextContent('1')
    expect(within(totals()).getByText('1')).toBeInTheDocument()
  })

  it('moves a candidate to another stage', async () => {
    const { calls } = mockApi(
      recruiting({ '/hrms/candidates/c1/stage': { body: candidate({ stage: 'screening' }) } }),
    )
    renderAt('/hrms/recruitment')
    await screen.findByLabelText('Candidates')
    fireEvent.change(await screen.findByLabelText('Move Ravi Kumar'), {
      target: { value: 'screening' },
    })
    await waitFor(() => expect(posts(calls, '/hrms/candidates/c1/stage')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/candidates/c1/stage')[0])).toEqual({ stage: 'screening' })
  })

  it('needs a reason to reject a candidate', async () => {
    const { calls } = mockApi(
      recruiting({ '/hrms/candidates/c1/stage': { body: candidate({ stage: 'rejected' }) } }),
    )
    renderAt('/hrms/recruitment')
    const row = (await screen.findByText('Ravi Kumar')).closest('li') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Reject' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reject Ravi Kumar' })
    const confirm = within(dialog).getByRole('button', { name: 'Reject' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Reason/), {
      target: { value: 'No site experience' },
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(posts(calls, '/hrms/candidates/c1/stage')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/candidates/c1/stage')[0])).toEqual({
      stage: 'rejected',
      rejected_reason: 'No site experience',
    })
  })

  it('offers to hire only a candidate who has an offer', async () => {
    const { calls } = mockApi(
      recruiting({ '/hrms/candidates/c2/hire': { body: candidate({ id: 'c2', stage: 'hired' }) } }),
    )
    renderAt('/hrms/recruitment')
    const applied = (await screen.findByText('Ravi Kumar')).closest('li') as HTMLElement
    expect(within(applied).queryByRole('button', { name: 'Hire' })).toBeNull()
    const offered = screen.getByText('Sita Rao').closest('li') as HTMLElement
    fireEvent.click(within(offered).getByRole('button', { name: 'Hire' }))
    const dialog = await screen.findByRole('dialog', { name: 'Hire Sita Rao' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hire' }))
    await waitFor(() => expect(posts(calls, '/hrms/candidates/c2/hire')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/candidates/c2/hire')[0])).toEqual({
      joined_on: TODAY,
      designation: 'Site Engineer',
      worker_kind: 'office',
    })
  })

  it('opens a position with the openings as a number', async () => {
    const { calls } = mockApi(recruiting({ '/hrms/positions': { status: 201, body: POSITION } }))
    renderAt('/hrms/recruitment')
    fireEvent.click(await screen.findByRole('button', { name: /Open a position/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Open a position' })
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: 'Mason' } })
    fireEvent.change(within(dialog).getByLabelText('Department'), { target: { value: 'd1' } })
    fireEvent.change(within(dialog).getByLabelText(/Openings/), { target: { value: '0' } })
    expect(within(dialog).getByText('From 1 to 500')).toBeInTheDocument()
    expect(save).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText(/Openings/), { target: { value: '4' } })
    fireEvent.click(save)
    await waitFor(() => expect(posts(calls, '/hrms/positions')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/positions')[0])).toMatchObject({
      title: 'Mason',
      department_id: 'd1',
      openings: 4,
    })
  })

  it('opens a position for several projects', async () => {
    const { calls } = mockApi(
      recruiting({
        [PROJECTS]: {
          body: {
            items: [
              { id: 'pid', name: 'Cedar' },
              { id: 'p2', name: 'Maple' },
            ],
            total: 2,
            limit: 100,
            offset: 0,
          },
        },
        '/hrms/positions': { status: 201, body: POSITION },
      }),
    )
    renderAt('/hrms/recruitment')
    fireEvent.click(await screen.findByRole('button', { name: /Open a position/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Open a position' })
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: 'Mason' } })
    fireEvent.change(within(dialog).getByLabelText('Department'), { target: { value: 'd1' } })
    const projects = await within(dialog).findByRole('group', { name: 'For projects (sites)' })
    fireEvent.click(await within(projects).findByRole('checkbox', { name: 'Cedar' }))
    fireEvent.click(within(projects).getByRole('checkbox', { name: 'Maple' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, '/hrms/positions')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/positions')[0])).toMatchObject({
      project_ids: ['pid', 'p2'],
    })
  })

  it('does not offer recruiting actions without the permission', async () => {
    signInWith(['hrms:view'])
    mockApi(recruiting())
    renderAt('/hrms/recruitment')
    await screen.findByLabelText('Candidates')
    expect(screen.queryByRole('button', { name: /Open a position/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hire' })).toBeNull()
    expect(screen.queryByLabelText('Move Ravi Kumar')).toBeNull()
  })
})

const BOARD = {
  date: TODAY,
  summary: { total: 2, working: 0, present: 1, absent: 1, total_hours: '8.00' },
  items: [
    {
      employee_id: 'e1',
      employee_code: 'EMP-0001',
      full_name: 'Asha Rao',
      designation: 'Engineer',
      department_name: 'Engineering',
      status: 'present',
      record_id: 'r1',
      work_site_name: 'Main gate',
      check_in_at: '2026-12-02T03:30:00Z',
      check_out_at: '2026-12-02T11:30:00Z',
      hours: '8.00',
      source: 'qr_gps',
      corrected: false,
    },
    {
      employee_id: 'e2',
      employee_code: 'EMP-0002',
      full_name: 'Ravi Kumar',
      designation: null,
      department_name: null,
      status: 'absent',
      record_id: null,
      work_site_name: null,
      check_in_at: null,
      check_out_at: null,
      hours: null,
      source: null,
      corrected: false,
    },
  ],
}

describe('HRMS attendance', () => {
  const attendance = (over: Routes = {}) =>
    routes({ [`/hrms/attendance/daily?date=${TODAY}`]: { body: BOARD }, ...over })

  it('marks everyone for the day, absent included, and totals what the server says', async () => {
    mockApi(attendance())
    renderAt('/hrms/attendance')
    const totals = await screen.findByLabelText('Attendance totals')
    expect(tile(totals, 'People')).toHaveTextContent('2')
    expect(tile(totals, 'Present')).toHaveTextContent('1')
    expect(tile(totals, 'Absent')).toHaveTextContent('1')
    expect(tile(totals, 'Hours worked')).toHaveTextContent('8 h')
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument()
    expect(screen.getByText('QR + GPS')).toBeInTheDocument()
    expect(screen.getAllByText('Absent').length).toBeGreaterThan(1) // the tile and the row
  })

  it('asks the server for one status when it is chosen', async () => {
    const { calls } = mockApi(
      attendance({
        [`/hrms/attendance/daily?date=${TODAY}&status=absent`]: {
          body: { ...BOARD, items: [BOARD.items[1]] },
        },
      }),
    )
    renderAt('/hrms/attendance')
    await screen.findByText('Asha Rao')
    fireEvent.click(screen.getByRole('button', { name: 'Absent' }))
    await waitFor(() => expect(screen.queryByText('Asha Rao')).toBeNull())
    expect(calls.some((c) => c.url.endsWith(`status=absent`))).toBe(true)
  })

  it('adds an entry for someone who did not scan, with a reason', async () => {
    const { calls } = mockApi(
      attendance({
        '/hrms/attendance/manual': {
          status: 201,
          body: { id: 'r9', employee_id: 'e2' },
        },
      }),
    )
    renderAt('/hrms/attendance')
    fireEvent.click(await screen.findByLabelText('Add attendance for Ravi Kumar'))
    const dialog = await screen.findByRole('dialog', { name: 'Add attendance' })
    expect(within(dialog).getByText('Ravi Kumar')).toBeInTheDocument()
    expect(within(dialog).queryByRole('combobox', { name: 'Employee' })).not.toBeInTheDocument()
    const save = within(dialog).getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled() // a reason is needed
    fireEvent.change(within(dialog).getByLabelText(/Reason/), {
      target: { value: 'Phone was dead' },
    })
    expect(save).toBeEnabled()
    fireEvent.click(save)
    await waitFor(() => expect(posts(calls, '/hrms/attendance/manual')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/attendance/manual')[0])).toEqual({
      employee_id: 'e2',
      check_in_at: new Date(`${TODAY}T09:00`).toISOString(),
      reason: 'Phone was dead',
    })
  })

  it('bulk marks selected unrecorded employees with shared attendance details', async () => {
    const absentRow = BOARD.items[1]
    const bulkBoard = {
      ...BOARD,
      summary: { ...BOARD.summary, total: 3, absent: 2 },
      items: [
        BOARD.items[0],
        absentRow,
        { ...absentRow, employee_id: 'e3', employee_code: 'EMP-0003', full_name: 'Sita Rao' },
      ],
    }
    const { calls } = mockApi(
      attendance({
        [`/hrms/attendance/daily?date=${TODAY}`]: { body: bulkBoard },
        '/hrms/attendance/manual/bulk': { status: 201, body: [] },
      }),
    )
    renderAt('/hrms/attendance')
    expect(
      await screen.findByRole('checkbox', { name: 'Select Asha Rao for bulk attendance' }),
    ).toBeDisabled()
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select unmarked (2)' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Bulk attendance (2)' }))

    const dialog = await screen.findByRole('dialog', { name: 'Bulk attendance for 2 employees' })
    expect(within(dialog).getByText('Ravi Kumar')).toBeInTheDocument()
    expect(within(dialog).getByText('EMP-0002')).toBeInTheDocument()
    expect(within(dialog).getByText('Sita Rao')).toBeInTheDocument()
    expect(within(dialog).getByText('EMP-0003')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText(/Reason/), {
      target: { value: 'Phones unavailable' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save for 2 employees' }))
    await waitFor(() => expect(posts(calls, '/hrms/attendance/manual/bulk')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/attendance/manual/bulk')[0])).toEqual({
      employee_ids: ['e2', 'e3'],
      check_in_at: new Date(`${TODAY}T09:00`).toISOString(),
      reason: 'Phones unavailable',
    })
  })

  it('corrects a recorded time and keeps the reason', async () => {
    const record = {
      id: 'r1',
      employee_id: 'e1',
      employee_code: 'EMP-0001',
      employee_name: 'Asha Rao',
      work_date: TODAY,
      work_site_id: 's1',
      work_site_name: 'Main gate',
      check_in_at: new Date(`${TODAY}T09:00`).toISOString(),
      check_out_at: new Date(`${TODAY}T17:00`).toISOString(),
      hours: '8.00',
      source: 'qr_gps',
      in_distance_m: 5,
      out_distance_m: 7,
      note: null,
      corrected: false,
      corrected_reason: null,
    }
    const { calls } = mockApi(
      attendance({
        [`/hrms/attendance/records?from=${TODAY}&to=${TODAY}&employee_id=e1&limit=20&offset=0`]: {
          body: { items: [record], total: 1 },
        },
        '/hrms/attendance/records/r1': { body: { ...record, corrected: true } },
      }),
    )
    renderAt('/hrms/attendance')
    fireEvent.click(await screen.findByLabelText('Correct attendance for Asha Rao'))
    const dialog = await screen.findByRole('dialog', { name: 'Correct Asha Rao' })
    const out = await within(dialog).findByLabelText('Check-out')
    await waitFor(() => expect(out).toHaveValue(`${TODAY}T17:00`))
    fireEvent.change(out, { target: { value: `${TODAY}T18:00` } })
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Left at six' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(posts(calls, '/hrms/attendance/records/r1', 'PATCH')).toHaveLength(1),
    )
    expect(bodyOf(posts(calls, '/hrms/attendance/records/r1', 'PATCH')[0])).toEqual({
      check_in_at: new Date(`${TODAY}T09:00`).toISOString(),
      check_out_at: new Date(`${TODAY}T18:00`).toISOString(),
      reason: 'Left at six',
    })
  })

  it('shows each site with its QR code to managers, and not to a viewer', async () => {
    mockApi(attendance())
    const first = renderAt('/hrms/attendance')
    fireEvent.click(await screen.findByRole('button', { name: 'Sites & QR codes' }))
    const sites = await screen.findByLabelText('Sites')
    expect(within(sites).getByText('Main gate')).toBeInTheDocument()
    expect(within(sites).getByText('3 checked in now')).toBeInTheDocument()
    expect(await within(sites).findByAltText('QR code for Main gate')).toBeInTheDocument()
    first.unmount()

    signInWith(['hrms:view'])
    mockApi(attendance({ '/hrms/work-sites': { body: [{ ...SITE, qr_token: null }] } }))
    renderAt('/hrms/attendance')
    fireEvent.click(await screen.findByRole('button', { name: 'Sites & QR codes' }))
    const seen = await screen.findByLabelText('Sites')
    expect(within(seen).getByText('Main gate')).toBeInTheDocument()
    expect(screen.queryByAltText('QR code for Main gate')).toBeNull()
    expect(screen.queryByRole('button', { name: /Add site/ })).toBeNull()
  })

  it('adds a site with its position and radius as typed', async () => {
    const { calls } = mockApi(
      attendance({
        '/hrms/work-sites': (init) =>
          init.method === 'POST' ? { status: 201, body: SITE } : { body: [SITE] },
      }),
    )
    renderAt('/hrms/attendance')
    fireEvent.click(await screen.findByRole('button', { name: 'Sites & QR codes' }))
    fireEvent.click(await screen.findByRole('button', { name: /Add site/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a site' })
    fireEvent.change(within(dialog).getByLabelText('Project'), { target: { value: 'pid' } })
    fireEvent.change(within(dialog).getByLabelText(/Site name/), { target: { value: 'Back gate' } })
    fireEvent.change(within(dialog).getByLabelText(/Latitude/), { target: { value: '95' } })
    expect(within(dialog).getByText('From -90 to 90')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText(/Latitude/), { target: { value: '12.9716' } })
    fireEvent.change(within(dialog).getByLabelText(/Longitude/), { target: { value: '77.5946' } })
    fireEvent.change(within(dialog).getByLabelText(/Radius/), { target: { value: '5' } })
    expect(within(dialog).getByText('From 10 to 5000 metres')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText(/Radius/), { target: { value: '150' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(posts(calls, '/hrms/work-sites')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/work-sites')[0])).toEqual({
      project_id: 'pid',
      name: 'Back gate',
      latitude: '12.9716',
      longitude: '77.5946',
      radius_m: 150,
    })
  })

  it('shows only my own attendance to someone without HRMS access', async () => {
    signInWith([])
    mockApi(
      routes({
        '/hrms/attendance/me': {
          body: { employee_id: null, employee_name: null, open_record: null, recent: [] },
        },
      }),
    )
    renderAt('/hrms/attendance')
    expect(
      await screen.findByText('Your login is not linked to an employee record'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Daily board' })).toBeNull()
  })

  it('opens the personal check-in guidance first for a Viewer', async () => {
    signInWith(['hrms:view'])
    mockApi(
      attendance({
        '/hrms/attendance/me': {
          body: {
            employee_id: 'e1',
            employee_name: 'Suraz Employee',
            open_record: null,
            recent: [],
          },
        },
      }),
    )
    renderAt('/hrms/attendance')
    expect(await screen.findByText('Suraz Employee')).toBeInTheDocument()
    expect(screen.getByText('Not checked in')).toBeInTheDocument()
    expect(
      screen.getByText(/Scan the QR code at your site's gate with your phone camera to check in/),
    ).toBeInTheDocument()
  })
})

describe('HRMS check-in by QR code', () => {
  const TOKEN = 'token-token-token-token-1'
  const at = (latitude: number, longitude: number, accuracy: number) =>
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (ok: (p: unknown) => void) =>
          ok({ coords: { latitude, longitude, accuracy } }),
      },
    })
  const ME = {
    employee_id: 'e1',
    employee_name: 'Asha Rao',
    open_record: null,
    recent: [],
  }
  const RESULT = {
    action: 'check_in',
    distance_m: 4,
    site_name: 'Main gate',
    record: {
      id: 'r1',
      employee_id: 'e1',
      employee_code: 'EMP-0001',
      employee_name: 'Asha Rao',
      work_date: TODAY,
      work_site_id: 's1',
      work_site_name: 'Main gate',
      check_in_at: new Date().toISOString(),
      check_out_at: null,
      hours: null,
      source: 'qr_gps',
      in_distance_m: 4,
      out_distance_m: null,
      note: null,
      corrected: false,
      corrected_reason: null,
    },
  }

  it('sends where the phone is and shows the result', async () => {
    at(12.9716, 77.5946, 8)
    const { calls } = mockApi(
      routes({
        '/hrms/attendance/me': { body: ME },
        '/hrms/attendance/punch': { body: RESULT },
      }),
    )
    renderAt(`/hrms/scan/${TOKEN}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Check in now' }))
    const done = await screen.findByRole('status')
    expect(done).toHaveTextContent('Checked in at')
    expect(done).toHaveTextContent('Main gate · 4 m from the marker')
    expect(bodyOf(posts(calls, '/hrms/attendance/punch')[0])).toEqual({
      qr_token: TOKEN,
      latitude: '12.971600',
      longitude: '77.594600',
      accuracy_m: '8.0',
    })
  })

  it('shows what the server says when the person is too far away', async () => {
    at(12.98, 77.6, 8)
    mockApi(
      routes({
        '/hrms/attendance/me': { body: ME },
        '/hrms/attendance/punch': {
          status: 422,
          body: apiError(
            'unprocessable',
            'You are 820 m from Main gate. Check in within 100 m of the site.',
          ),
        },
      }),
    )
    renderAt(`/hrms/scan/${TOKEN}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Check in now' }))
    expect(await screen.findByText(/You are 820 m from Main gate/)).toBeInTheDocument()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('offers to check out when the person is already in', async () => {
    at(12.9716, 77.5946, 8)
    mockApi(
      routes({
        '/hrms/attendance/me': { body: { ...ME, open_record: RESULT.record } },
        '/hrms/attendance/punch': { body: { ...RESULT, action: 'check_out' } },
      }),
    )
    renderAt(`/hrms/scan/${TOKEN}`)
    expect(await screen.findByRole('button', { name: 'Check out now' })).toBeInTheDocument()
  })

  it('explains when the phone cannot share its position', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_ok: unknown, fail: () => void) => fail() },
    })
    const { calls } = mockApi(routes({ '/hrms/attendance/me': { body: ME } }))
    renderAt(`/hrms/scan/${TOKEN}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Check in now' }))
    expect(await screen.findByText(/Allow location access/)).toBeInTheDocument()
    expect(posts(calls, '/hrms/attendance/punch')).toHaveLength(0)
  })
})

const DEVICE = {
  id: 'd1',
  work_site_id: 's1',
  work_site_name: 'Main gate',
  name: 'Gate reader',
  vendor: 'ZK',
  serial_number: 'SN-0001',
  status: 'active',
  key_last4: 'abcd',
  last_seen_at: null,
  online: false,
  enrolled: 1,
}

describe('HRMS biometrics', () => {
  const devices = (over: Routes = {}) =>
    routes({ '/hrms/biometric/devices': { body: [DEVICE] }, ...over })

  it('lists devices with their state and the last four characters of the key', async () => {
    mockApi(devices())
    renderAt('/hrms/biometrics')
    expect(await screen.findByText('Gate reader')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Devices: 0 online (24h)' })).toHaveAttribute(
      'title',
      '0 online (24h)',
    )
    expect(
      screen.getByRole('img', {
        name: 'People enrolled: Total employee and worker mappings across devices',
      }),
    ).toHaveAttribute('title', 'Total employee and worker mappings across devices')
    expect(
      screen.getByRole('img', {
        name: 'Sync batches: Processed / received punches · 0 failed punches',
      }),
    ).toHaveAttribute('title', 'Processed / received punches · 0 failed punches')
    expect(screen.getByText('ZK · SN-0001')).toBeInTheDocument()
    expect(screen.getByText('No signal')).toBeInTheDocument()
    expect(screen.getByText('Never')).toBeInTheDocument()
    expect(screen.getByText('…abcd')).toBeInTheDocument()
    expect(screen.getByText(/X-Device-Key/, { selector: 'code' })).toBeInTheDocument()
  })

  it('shows the key once, after adding a device', async () => {
    const { calls } = mockApi(
      devices({
        '/hrms/biometric/devices': (init) =>
          init.method === 'POST'
            ? { status: 201, body: { ...DEVICE, api_key: 'hbk_secret-key-value' } }
            : { body: [DEVICE] },
      }),
    )
    renderAt('/hrms/biometrics')
    fireEvent.click(await screen.findByRole('button', { name: /Add device/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Add a device' })
    const add = within(dialog).getByRole('button', { name: 'Add device' })
    expect(add).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('Site'), { target: { value: 's1' } })
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'Gate reader' } })
    fireEvent.change(within(dialog).getByLabelText(/Serial number/), {
      target: { value: 'SN-0001' },
    })
    fireEvent.click(add)
    await waitFor(() => expect(posts(calls, '/hrms/biometric/devices')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/biometric/devices')[0])).toEqual({
      work_site_id: 's1',
      name: 'Gate reader',
      serial_number: 'SN-0001',
    })
    expect(await screen.findByLabelText('Device key')).toHaveTextContent('hbk_secret-key-value')
    fireEvent.click(screen.getByRole('button', { name: 'I have copied it' }))
    await waitFor(() => expect(screen.queryByLabelText('Device key')).toBeNull())
    expect(screen.queryByText('hbk_secret-key-value')).toBeNull()
  })

  it('replaces a key only after asking', async () => {
    const { calls } = mockApi(
      devices({
        '/hrms/biometric/devices/d1/rotate-key': { body: { ...DEVICE, api_key: 'hbk_new-key' } },
      }),
    )
    renderAt('/hrms/biometrics')
    fireEvent.click(await screen.findByRole('button', { name: /New key/ }))
    const dialog = await screen.findByRole('dialog', { name: 'New key for Gate reader' })
    expect(posts(calls, '/hrms/biometric/devices/d1/rotate-key')).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace key' }))
    expect(await screen.findByLabelText('Device key')).toHaveTextContent('hbk_new-key')
  })

  it('enrols a person by the code the device uses, and removes them', async () => {
    const { calls } = mockApi(
      devices({
        '/hrms/biometric/devices/d1/enrolments': {
          body: [
            {
              id: 'n1',
              device_id: 'd1',
              employee_id: 'e2',
              employee_code: 'EMP-0002',
              employee_name: 'Ravi Kumar',
              device_user_code: '9',
              enrolled_at: '2026-12-01T10:00:00Z',
            },
          ],
        },
        '/hrms/biometric/enrolments': { status: 201, body: { id: 'n2' } },
        '/hrms/biometric/enrolments/n1': { status: 204 },
      }),
    )
    renderAt('/hrms/biometrics')
    fireEvent.click(await screen.findByRole('button', { name: /People/ }))
    const dialog = await screen.findByRole('dialog', { name: 'People on Gate reader' })
    expect(await within(dialog).findByText('EMP-0002 · code 9')).toBeInTheDocument()
    // Ravi is enrolled already, so only Asha is on offer.
    const person = within(dialog).getByLabelText('Person')
    expect(within(person).queryByRole('option', { name: /Ravi Kumar/ })).toBeNull()
    fireEvent.change(person, { target: { value: 'e1' } })
    fireEvent.change(within(dialog).getByLabelText('Device user code'), { target: { value: '17' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enrol' }))
    await waitFor(() => expect(posts(calls, '/hrms/biometric/enrolments')).toHaveLength(1))
    expect(bodyOf(posts(calls, '/hrms/biometric/enrolments')[0])).toEqual({
      device_id: 'd1',
      employee_id: 'e1',
      device_user_code: '17',
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove Ravi Kumar' }))
    await waitFor(() =>
      expect(posts(calls, '/hrms/biometric/enrolments/n1', 'DELETE')).toHaveLength(1),
    )
  })

  it('does not offer to add devices or replace keys without the permission', async () => {
    signInWith(['hrms:view'])
    mockApi(devices())
    renderAt('/hrms/biometrics')
    await screen.findByText('Gate reader')
    expect(screen.queryByRole('button', { name: /Add device/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /New key/ })).toBeNull()
    expect(screen.getByRole('button', { name: /People/ })).toBeInTheDocument()
  })
})
