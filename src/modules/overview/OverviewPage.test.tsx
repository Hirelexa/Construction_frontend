import { fireEvent, render, screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { mockApi } from '../../test/mockApi'
import ModuleConfigPage from './ModuleConfigPage'
import NotificationsPage from './NotificationsPage'
import OverviewPage from './OverviewPage'

function renderOverview(initialPath = '/overview') {
  window.history.pushState({}, '', initialPath)
  return render(
    <AppProviders>
      <Routes>
        <Route path="/overview" element={<OverviewPage />} />
        <Route path="/overview/configure/:moduleId" element={<ModuleConfigPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/admin/projects" element={<p>Projects admin</p>} />
        <Route path="/admin/users" element={<p>Users admin</p>} />
        <Route path="/admin/site-configuration" element={<p>Site config</p>} />
      </Routes>
    </AppProviders>,
  )
}

const ADMIN_PERMISSIONS = [
  'roles:manage',
  'users:manage',
  'audit:view',
  'dashboard:view',
  'sales:view',
]

function mockAdminOverviewApi(permissions: string[] = ADMIN_PERMISSIONS) {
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

  mockApi({
    '/projects?limit=100&offset=0': {
      body: {
        items: [
          { id: 'p1', code: 'CED', name: 'Cedar', city: 'Hyderabad', status: 'active' },
          { id: 'p2', code: 'OAK', name: 'Oak', city: 'Hyderabad', status: 'planning' },
        ],
        total: 2,
        limit: 100,
        offset: 0,
      },
    },
    '/admin/users?limit=100': {
      body: {
        items: [
          { id: 'u1', status: 'active' },
          { id: 'u2', status: 'active' },
          { id: 'u3', status: 'invited' },
        ],
        total: 3,
        limit: 100,
        offset: 0,
      },
    },
    '/admin/roles': {
      body: [
        {
          id: 'r1',
          name: 'Administrator',
          permissions: ['sales:view', 'finance:view', 'dashboard:view'],
          user_count: 2,
        },
      ],
    },
    '/admin/audit-log?limit=100': {
      body: {
        items: [{ id: 'a1', created_at: new Date().toISOString(), action: 'Updated role' }],
        total: 1,
        limit: 100,
        offset: 0,
      },
    },
    '/notifications/unread-count': {
      body: { unread_count: 5 },
    },
  })
}

describe('OverviewPage', () => {
  beforeEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  afterEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })

  it('renders zero-mock fallback state with all modules marked off when signed out', () => {
    renderOverview()
    expect(screen.getByRole('heading', { name: 'Control center' })).toBeInTheDocument()
    expect(screen.getByText('Sign in to view live workspace metrics')).toBeInTheDocument()
    expect(screen.getAllByText('Module off')).toHaveLength(13)
    expect(screen.getByText('Procurement')).toBeInTheDocument()
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument()
    expect(screen.queryByText('Company A')).not.toBeInTheDocument()
  })

  it('loads live workspace projects, KPIs, Module on/off state, and full-screen configuration', async () => {
    mockAdminOverviewApi()
    renderOverview()

    expect(await screen.findByText('Acme Builders · Live workspace overview')).toBeInTheDocument()
    expect(screen.getByText('2 project(s) · 1 live site(s)')).toBeInTheDocument()
    expect(screen.getAllByText('Module on')).toHaveLength(1)
    expect(screen.getAllByText('Module off')).toHaveLength(12)
    expect(screen.getByText('Cedar')).toBeInTheDocument()
    expect(screen.getByText('Oak')).toBeInTheDocument()
    expect(screen.getByText('Administrator')).toBeInTheDocument()
    expect(screen.getByText('2 users')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Projects: 2' })).toHaveAttribute(
      'href',
      '/admin/projects',
    )
    expect(screen.getByRole('link', { name: 'Live sites: 1' })).toHaveAttribute(
      'href',
      '/admin/projects?status=active',
    )
    expect(screen.getByRole('link', { name: 'Active users: 2' })).toHaveAttribute(
      'href',
      '/admin/users',
    )
    expect(screen.getByRole('link', { name: 'Roles: 1' })).toHaveAttribute(
      'href',
      '/admin/site-configuration',
    )
    expect(screen.getByRole('link', { name: 'Unread alerts: 5' })).toHaveAttribute(
      'href',
      '/notifications',
    )

    const crmCard = screen.getByRole('link', { name: 'CRM' })
    fireEvent.click(within(crmCard).getByRole('button', { name: 'Configure' }))
    expect(await screen.findByRole('heading', { name: 'CRM configuration' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/overview/configure/crm')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open CRM' })).toHaveAttribute('href', '/crm/dashboard')
    expect(screen.getByRole('link', { name: 'Edit CRM roles' })).toHaveAttribute(
      'href',
      '/admin/site-configuration?group=crm',
    )
    expect(screen.getByRole('heading', { name: 'CRM workspaces' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open Inventory' })).toHaveAttribute(
      'href',
      '/crm/inventory',
    )
    expect(screen.getByRole('link', { name: 'Open Owners' })).toHaveAttribute(
      'href',
      '/crm/owners/bookings',
    )

    fireEvent.click(screen.getByRole('link', { name: 'Back to Control center' }))
    expect(await screen.findByRole('heading', { name: 'Control center' })).toBeInTheDocument()
  })

  it('turns HRMS on for a role with an HRMS permission', async () => {
    mockAdminOverviewApi([...ADMIN_PERMISSIONS, 'hrms:view'])
    renderOverview()

    expect(await screen.findByText('Acme Builders · Live workspace overview')).toBeInTheDocument()
    expect(screen.getByText('2 site(s) available · Workforce module active')).toBeInTheDocument()
    expect(screen.getAllByText('Module on')).toHaveLength(2) // CRM and HRMS
    expect(screen.getAllByText('Module off')).toHaveLength(11)
  })

  it('leaves HRMS off for a role without an HRMS permission', async () => {
    mockAdminOverviewApi()
    renderOverview()

    expect(await screen.findByText('Acme Builders · Live workspace overview')).toBeInTheDocument()
    expect(screen.getByText('Module off · Not enabled for your role')).toBeInTheDocument()
    expect(screen.queryByText(/Workforce module active/)).not.toBeInTheDocument()
  })

  it('opens full-screen HRMS configuration page directly', async () => {
    mockAdminOverviewApi()
    renderOverview('/overview/configure/hrms')
    expect(await screen.findByRole('heading', { name: 'HRMS configuration' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open HRMS' })).toHaveAttribute('href', '/hrms')
    expect(screen.getByRole('link', { name: 'Open HRMS roles' })).toHaveAttribute(
      'href',
      '/admin/site-configuration?group=hrms',
    )
  })

  it('opens notification centre showing live notifications', async () => {
    mockAdminOverviewApi()
    mockApi({
      '/notifications?limit=20&unread_only=false': {
        body: {
          items: [
            {
              id: 'n1',
              kind: 'lead',
              title: 'New lead assigned',
              body: 'Asha Rao was assigned to you.',
              link: '/crm/sales/leads/l1',
              project_id: null,
              created_at: new Date().toISOString(),
              read_at: null,
            },
          ],
          next_cursor: null,
          unread_count: 1,
        },
      },
      '/notifications/unread-count': {
        body: { unread_count: 1 },
      },
    })
    renderOverview('/notifications')
    expect(await screen.findByText('New lead assigned')).toBeInTheDocument()
    expect(screen.getByText('Asha Rao was assigned to you.')).toBeInTheDocument()
  })

  it('filters business modules and tools from search and clears via close button', () => {
    renderOverview()
    const input = screen.getByPlaceholderText('Search modules, projects, tools')
    expect(input).not.toHaveAttribute('readonly')
    expect(screen.queryByRole('button', { name: 'Clear search' })).not.toBeInTheDocument()

    fireEvent.change(input, {
      target: { value: 'HRMS' },
    })
    expect(screen.getByRole('link', { name: 'HRMS' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'CRM' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(input).toHaveValue('')
    expect(screen.getByRole('link', { name: 'CRM' })).toBeInTheDocument()
  })
})
