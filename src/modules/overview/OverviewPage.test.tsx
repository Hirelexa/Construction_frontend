import { fireEvent, render, screen, within } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import AppProviders from '../../app/AppProviders'
import { ToastProvider } from '@shared/components'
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
      <ToastProvider>
        <Routes>
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/overview/configure/:moduleId" element={<ModuleConfigPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/admin/projects" element={<p>Projects admin</p>} />
          <Route path="/admin/users" element={<p>Users admin</p>} />
          <Route path="/admin/site-configuration" element={<p>Site config</p>} />
        </Routes>
      </ToastProvider>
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

function mockAdminOverviewApi(
  permissions: string[] = ADMIN_PERMISSIONS,
  modules?: readonly ('crm' | 'hrms')[],
) {
  const organizationPermissions = new Set(['roles:manage', 'users:manage', 'audit:view'])
  const crmPermissions = permissions.filter(
    (permission) => !permission.startsWith('hrms:') && !organizationPermissions.has(permission),
  )
  const hrmsPermissions = permissions.filter((permission) => permission.startsWith('hrms:'))
  const enabledModules = modules ?? [
    ...(crmPermissions.length > 0 ? (['crm'] as const) : []),
    ...(hrmsPermissions.length > 0 ? (['hrms'] as const) : []),
  ]
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      organization: 'Acme Builders',
      roleLabel: 'Administrator',
      projects: 'All projects',
      permissions,
      modules: enabledModules,
      modulePermissions: { crm: crmPermissions, hrms: hrmsPermissions },
    },
    'tok',
    600,
  )

  mockApi({
    '/projects?limit=100&offset=0': {
      body: {
        items: [
          {
            id: 'p1',
            code: 'CED',
            name: 'Cedar',
            city: 'Hyderabad',
            status: 'active',
            launch_date: '2026-01-01',
            possession_date: '2028-01-01',
            updated_at: new Date().toISOString(),
          },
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
    '/admin/audit-log?limit=20': {
      body: {
        items: [
          {
            id: 'a1',
            created_at: new Date().toISOString(),
            actor_label: 'Ada Admin',
            category: 'Roles',
            action: 'Updated role',
            detail: 'Changed Viewer permissions',
          },
        ],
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

    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    // The cards carry no usage line: the badge says on or off, and that is all.
    expect(screen.queryByText(/live site\(s\)/)).not.toBeInTheDocument()
    // CRM and Project management are on, HRMS is off for this role, and the other ten are not built yet.
    expect(screen.getAllByText('Module on')).toHaveLength(2)
    expect(screen.getAllByText('Module off')).toHaveLength(1)
    expect(screen.getAllByText('Not developed')).toHaveLength(10)
    expect(screen.getByText('Cedar')).toBeInTheDocument()
    expect(screen.getByText('Oak')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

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
    expect(screen.getByRole('img', { name: 'Projects: 1 in planning' })).toHaveAttribute(
      'title',
      '1 in planning',
    )
    expect(screen.getByRole('img', { name: 'Live sites: of 2 project(s)' })).toHaveAttribute(
      'title',
      'of 2 project(s)',
    )
    expect(
      screen.getByRole('img', { name: 'Active users: 1 invited, not yet joined' }),
    ).toHaveAttribute('title', '1 invited, not yet joined')
    expect(screen.getByRole('img', { name: 'Roles: 2 people assigned' })).toHaveAttribute(
      'title',
      '2 people assigned',
    )
    expect(screen.getByRole('img', { name: 'Unread alerts: Waiting for you' })).toHaveAttribute(
      'title',
      'Waiting for you',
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

    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    expect(screen.queryByText(/Workforce module active/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Module on')).toHaveLength(3) // CRM, Project management and HRMS
    expect(screen.getAllByText('Not developed')).toHaveLength(10)
    expect(screen.queryByText('Module off')).not.toBeInTheDocument()
  })

  it('leaves HRMS off for a role without an HRMS permission', async () => {
    mockAdminOverviewApi()
    renderOverview()

    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    const hrms = screen.getByRole('heading', { name: 'HRMS' }).closest('div[class*="group"]')!
    expect(within(hrms as HTMLElement).getByText('Module off')).toBeVisible()
    expect(within(hrms as HTMLElement).queryByRole('button', { name: 'Open' })).toBeNull()
    expect(screen.queryByText(/Not enabled for your role/)).not.toBeInTheDocument()
  })

  it('turns Project management on for a role that manages projects, and it opens the page', async () => {
    mockAdminOverviewApi()
    renderOverview()

    const card = await screen.findByRole('link', { name: 'Project management' })
    expect(within(card).getByText('Module on')).toBeVisible()
    // It has no settings or roles page of its own, so the card carries no such buttons.
    expect(within(card).queryByRole('button', { name: 'Configure' })).toBeNull()
    expect(within(card).queryByRole('button', { name: 'Roles' })).toBeNull()
  })

  it('leaves Project management off for a role that manages neither projects nor inventory', async () => {
    mockAdminOverviewApi(['users:manage', 'audit:view', 'dashboard:view'])
    renderOverview()

    expect(await screen.findByText('Cedar')).toBeInTheDocument()
    const card = screen
      .getByRole('heading', { name: 'Project management' })
      .closest('div[class*="group"]') as HTMLElement
    expect(within(card).getByText('Module off')).toBeVisible()
    expect(within(card).queryByText('Not developed')).toBeNull()
  })

  it('opens full-screen HRMS configuration page directly', async () => {
    mockAdminOverviewApi()
    renderOverview('/overview/configure/hrms')
    expect(await screen.findByRole('heading', { name: 'HRMS configuration' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open HRMS' })).toHaveAttribute('href', '/hrms')
    expect(screen.getByRole('link', { name: 'Open HRMS roles' })).toHaveAttribute(
      'href',
      '/admin/module-access?module=hrms',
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

  it('greets the signed-in person and says which organization and role they are in', async () => {
    mockAdminOverviewApi()
    renderOverview()
    expect(await screen.findByText(/^Good (morning|afternoon|evening), Ada Admin$/)).toBeVisible()
    expect(screen.getByText(/Welcome to your organization control center/)).toBeVisible()
    // No organization, role or status badges: the greeting stands alone.
    expect(screen.queryByText('Live workspace overview')).not.toBeInTheDocument()
    expect(screen.queryByText(/in this workspace$/)).not.toBeInTheDocument()
  })

  it('shows every module as a card, with the working ones first-class and no counts card', async () => {
    mockAdminOverviewApi()
    renderOverview()
    const crm = await screen.findByRole('link', { name: 'CRM' })
    expect(within(crm).getByText('Module on')).toBeVisible()
    // The card is the way in; there is no separate Open button.
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
    expect(within(crm).getByRole('button', { name: 'Roles' })).toBeEnabled()

    // All thirteen modules are on the page, in one list, not tucked away.
    for (const name of ['Procurement', 'Finance', 'Client billing', 'Subcontractors']) {
      expect(screen.getByRole('heading', { name })).toBeVisible()
    }
    expect(screen.queryByRole('group', { name: 'Available modules' })).not.toBeInTheDocument()
    expect(screen.queryByText('Enabled modules')).not.toBeInTheDocument()
  })

  it('says a module still being built is still developing, when pointed at or clicked', async () => {
    mockAdminOverviewApi()
    renderOverview()
    const finance = await screen.findByRole('link', { name: 'Finance, still developing' })
    expect(within(finance).getByText('Not developed')).toBeVisible()
    expect(within(finance).getByRole('tooltip')).toHaveTextContent('Still developing')

    fireEvent.click(finance)
    expect(await screen.findByText('Finance is still developing')).toBeVisible()
    // Nothing opened.
    expect(window.location.pathname).toBe('/overview')
  })

  it('shows each project with its dates, timeline and when it last changed', async () => {
    mockAdminOverviewApi()
    renderOverview()
    expect(await screen.findByText('Cedar')).toBeVisible()
    expect(screen.getByText('Launch 1 Jan 2026 · Possession 1 Jan 2028')).toBeVisible()
    expect(screen.getByRole('progressbar', { name: 'Cedar timeline elapsed' })).toBeVisible()
    // Oak has no dates, so it shows no timeline rather than a made-up one.
    expect(screen.queryByRole('progressbar', { name: 'Oak timeline elapsed' })).toBeNull()
    expect(screen.getAllByText(/^Updated /).length).toBeGreaterThan(0)
    // Projects scroll along like the modules: arrows at the sides and a count underneath.
    expect(screen.getByRole('button', { name: 'Previous projects' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next projects' })).toBeInTheDocument()
    expect(screen.getByText(/of 2 projects$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Show all/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View all projects' })).toHaveAttribute(
      'href',
      '/admin/projects',
    )
  })

  it('lists recent audit activity with who did what', async () => {
    mockAdminOverviewApi()
    renderOverview()
    const feed = await screen.findByRole('list', { name: 'Recent activity' })
    expect(within(feed).getByText('Ada Admin')).toBeVisible()
    expect(within(feed).getByText(/Updated role/)).toBeVisible()
    expect(within(feed).getByText('Changed Viewer permissions')).toBeVisible()
    expect(screen.getByRole('link', { name: 'View audit log' })).toHaveAttribute(
      'href',
      '/admin/audit-log',
    )
  })

  it('asks for audit access instead of showing activity a role may not read', async () => {
    mockAdminOverviewApi(['roles:manage', 'users:manage', 'dashboard:view'])
    renderOverview()
    expect(await screen.findByText('Audit access is needed to see recent activity.')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'View audit log' })).toBeNull()
  })

  it('links what needs attention to the page that deals with it', async () => {
    mockAdminOverviewApi()
    renderOverview()
    expect(await screen.findByRole('link', { name: /Unread notifications/ })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(screen.getByRole('link', { name: /Pending user invitations/ })).toHaveAttribute(
      'href',
      '/admin/users',
    )
  })

  it('offers only the quick actions the role is allowed to use', async () => {
    mockAdminOverviewApi()
    renderOverview()
    const glance = within(await screen.findByRole('region', { name: 'At a glance' }))
    expect(glance.getByRole('link', { name: /^Create project/ })).toHaveAttribute(
      'href',
      '/admin/projects',
    )
    expect(glance.getByRole('link', { name: /^Invite team member/ })).toHaveAttribute(
      'href',
      '/admin/users',
    )
    expect(glance.getByRole('link', { name: /^Manage roles/ })).toBeVisible()
    expect(glance.getByRole('link', { name: /^Configure modules/ })).toHaveAttribute(
      'href',
      '/overview/configure/crm',
    )
  })

  it('hides administrator quick actions and tools from a role that cannot use them', async () => {
    mockAdminOverviewApi(['dashboard:view', 'sales:view'])
    renderOverview()
    expect(await screen.findByText('Cedar')).toBeVisible()
    const glance = within(screen.getByRole('region', { name: 'At a glance' }))
    expect(glance.queryByRole('link', { name: /^Create project/ })).toBeNull()
    expect(glance.queryByRole('link', { name: /^Invite team member/ })).toBeNull()
    expect(glance.queryByRole('link', { name: /^Manage roles/ })).toBeNull()
    // Everyone still has the notification centre and the setup checklist.
    expect(glance.getByRole('link', { name: /^Workspace setup/ })).toBeVisible()
    const admin = screen
      .getByRole('heading', { name: 'Administration and governance' })
      .closest('section')!
    expect(within(admin).getByRole('link', { name: /Notification centre/ })).toBeVisible()
    expect(within(admin).queryByRole('link', { name: /Audit log/ })).toBeNull()
    expect(within(admin).queryByRole('link', { name: /Users & invitations/ })).toBeNull()
  })

  it('groups the administration tools by what they are for', async () => {
    mockAdminOverviewApi()
    renderOverview()
    const admin = (
      await screen.findByRole('heading', { name: 'Administration and governance' })
    ).closest('section')!
    for (const group of ['Organization', 'Access', 'Security and audit', 'Notifications']) {
      expect(within(admin).getByRole('heading', { name: group })).toBeVisible()
    }
    expect(within(admin).getByRole('link', { name: /Audit log/ })).toHaveAttribute(
      'href',
      '/admin/audit-log',
    )
  })

  describe('search', () => {
    const box = () => screen.getByRole('combobox', { name: 'Search modules and tools' })
    const type = (value: string) => {
      fireEvent.focus(box())
      fireEvent.change(box(), { target: { value } })
    }

    it('shows nothing until something is typed, then lists matches by group', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(box()).toHaveAttribute('aria-expanded', 'false')

      type('fin')
      const list = screen.getByRole('listbox', { name: 'Search results' })
      expect(box()).toHaveAttribute('aria-expanded', 'true')
      const modules = within(list).getByRole('group', { name: 'Modules' })
      expect(within(modules).getByRole('option', { name: /Finance/ })).toBeVisible()
      expect(within(modules).getByText('Not developed')).toBeVisible()
      // The letters that matched are marked.
      expect(list.querySelector('mark')).toHaveTextContent('Fin')
      expect(screen.getAllByText(/\d+ results?/).length).toBeGreaterThan(0)
    })

    it('leaves the page as it is while searching', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('procurement')
      expect(screen.getByRole('link', { name: 'CRM' })).toBeVisible()
      expect(screen.getByText('Oak')).toBeVisible()
    })

    it('finds a project by name, code or city and opens it', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('hyderabad')
      const projects = within(screen.getByRole('listbox')).getByRole('group', { name: 'Projects' })
      expect(within(projects).getAllByRole('option')).toHaveLength(2)
      fireEvent.click(within(projects).getByRole('option', { name: /Cedar/ }))
      expect(window.location.pathname).toBe('/crm/dashboard')
    })

    it('moves with the arrow keys, wraps round, and opens the highlighted result with Enter', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('o')
      const options = () => within(screen.getByRole('listbox')).getAllByRole('option')
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
      expect(box()).toHaveAttribute('aria-activedescendant', options()[0].id)

      fireEvent.keyDown(box(), { key: 'ArrowDown' })
      expect(options()[1]).toHaveAttribute('aria-selected', 'true')
      fireEvent.keyDown(box(), { key: 'ArrowUp' })
      fireEvent.keyDown(box(), { key: 'ArrowUp' })
      expect(options().at(-1)).toHaveAttribute('aria-selected', 'true')

      fireEvent.keyDown(box(), { key: 'ArrowDown' })
      expect(options()[0]).toHaveAttribute('aria-selected', 'true')
    })

    it('says a module still being built is still developing when it is chosen', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('finance')
      fireEvent.keyDown(box(), { key: 'Enter' })
      expect(await screen.findByText('Finance is still developing')).toBeVisible()
      expect(window.location.pathname).toBe('/overview')
      // Choosing a result empties the box and closes the list.
      expect(box()).toHaveValue('')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('opens a working module and an administration tool', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('audit log')
      fireEvent.keyDown(box(), { key: 'Enter' })
      expect(window.location.pathname).toBe('/admin/audit-log')
    })

    it('needs every word, whatever order they come in', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('log audit')
      expect(
        within(screen.getByRole('listbox')).getByRole('option', { name: /Audit log/ }),
      ).toBeVisible()
      type('audit zzzz')
      expect(screen.getByText('No results for “audit zzzz”')).toBeVisible()
    })

    it('says so when nothing matches, and offers a way to look', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('qqqq')
      expect(screen.getByText('No results for “qqqq”')).toBeVisible()
      expect(screen.getByText(/Try a module such as CRM/)).toBeVisible()
      // Enter with nothing to open does nothing.
      fireEvent.keyDown(box(), { key: 'Enter' })
      expect(window.location.pathname).toBe('/overview')
    })

    it('closes the list on the first Escape and empties the box on the second', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('crm')
      fireEvent.keyDown(box(), { key: 'Escape' })
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(box()).toHaveValue('crm')
      fireEvent.keyDown(box(), { key: 'Escape' })
      expect(box()).toHaveValue('')
      // Typing again brings the list back.
      type('hr')
      expect(screen.getByRole('listbox')).toBeVisible()
    })

    it('clears from the clear button', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('crm')
      fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
      expect(box()).toHaveValue('')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('is reached from anywhere with / or Ctrl+K, but not while typing in another box', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      expect(box()).not.toHaveFocus()
      fireEvent.keyDown(document.body, { key: '/' })
      expect(box()).toHaveFocus()

      box().blur()
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })
      expect(box()).toHaveFocus()

      // A slash typed into a field is just a slash.
      const other = document.createElement('input')
      document.body.append(other)
      other.focus()
      fireEvent.keyDown(other, { key: '/' })
      expect(other).toHaveFocus()
      other.remove()
    })

    it('never offers a tool this role is not allowed to use', async () => {
      mockAdminOverviewApi(['dashboard:view', 'sales:view'])
      renderOverview()
      await screen.findByText('Cedar')
      type('audit')
      expect(screen.getByText('No results for “audit”')).toBeVisible()
      type('notification')
      expect(
        within(screen.getByRole('listbox')).getByRole('option', { name: /Notification centre/ }),
      ).toBeVisible()
    })

    it('finds modules by what they do, not only by their name', async () => {
      mockAdminOverviewApi()
      renderOverview()
      await screen.findByText('Cedar')
      type('petty cash')
      expect(
        within(screen.getByRole('listbox')).getByRole('option', { name: /Finance/ }),
      ).toBeVisible()
    })

    it('finds the pages inside HRMS and CRM: "bio" finds Biometrics', async () => {
      mockAdminOverviewApi([...ADMIN_PERMISSIONS, 'hrms:view'])
      renderOverview()
      await screen.findByText('Cedar')
      type('bio')
      const pages = within(screen.getByRole('listbox')).getByRole('group', { name: 'Pages' })
      const option = within(pages).getByRole('option', { name: /Biometrics/ })
      expect(option).toHaveTextContent('HRMS')
      expect(option).toHaveTextContent('Site biometric devices that sync attendance')
      fireEvent.click(option)
      expect(window.location.pathname).toBe('/hrms/biometrics')
    })

    it('finds a page by another name for it, or by what it does', async () => {
      mockAdminOverviewApi([...ADMIN_PERMISSIONS, 'hrms:view', 'hrms:payroll'])
      renderOverview()
      await screen.findByText('Cedar')
      for (const [word, page] of [
        ['biometric attendance', /Biometrics/],
        ['fingerprint', /Biometrics/],
        ['payslip', /Payroll & performance/],
        ['roster', /Shifts & rosters/],
        ['demand letter', /Post-Sales CRM/],
        ['gps', /Attendance/],
      ] as const) {
        type(word)
        expect(
          within(screen.getByRole('listbox')).getByRole('option', { name: page }),
        ).toBeVisible()
      }
    })

    it('names the module on a page that exists in both, such as Dashboard', async () => {
      mockAdminOverviewApi([...ADMIN_PERMISSIONS, 'hrms:view'])
      renderOverview()
      await screen.findByText('Cedar')
      type('dashboard')
      const pages = within(screen.getByRole('listbox')).getByRole('group', { name: 'Pages' })
      const options = within(pages).getAllByRole('option')
      expect(options.map((o) => (o.textContent ?? '').includes('HRMS'))).toContain(true)
      expect(options.map((o) => (o.textContent ?? '').includes('CRM'))).toContain(true)
    })

    it('offers only the pages this role can open', async () => {
      // No HRMS permission: the pages that need one are not offered, Attendance still is.
      mockAdminOverviewApi(['dashboard:view', 'sales:view'], ['crm', 'hrms'])
      renderOverview()
      await screen.findByText('Cedar')
      type('bio')
      expect(screen.getByText('No results for “bio”')).toBeVisible()
      type('attendance')
      const pages = within(screen.getByRole('listbox')).getByRole('group', { name: 'Pages' })
      expect(within(pages).getByRole('option', { name: /Attendance/ })).toBeVisible()
      // Partners needs partners:view, which this role does not hold.
      type('partners')
      expect(screen.queryByRole('option', { name: /Partners/ })).not.toBeInTheDocument()
    })
  })
})
