import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../auth/session'

function signInWith(permissions: string[], roleLabel = 'Administrator') {
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel,
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
    },
    'test-access-token',
    900,
  )
}

function renderApp(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const nav = () => screen.getByRole('navigation', { name: 'Main navigation' })

describe('main navigation in the left sidebar', () => {
  it('shows each item as one link with its icon first and its name beside it', () => {
    signInWith([
      'dashboard:view',
      'marketing:view',
      'marketing:campaign',
      'presales:view',
      'sales:view',
      'partners:view',
      'inventory:view',
      'postsales:view',
      'milestones:view',
      'finance:view',
      'commhub:view',
      'reports:view',
      'sales_planning:view',
      'marketing_planning:view',
      'payment_evidence:view',
      'forecast:view',
    ])
    renderApp('/dashboard')
    const labels = [
      'Dashboards',
      'Marketing',
      'Campaigns',
      'Pre-Sales',
      'Sales',
      'Channel Partners',
      'Inventory',
      'Post-Sales CRM',
      'Milestones',
      'Finance & Collections',
      'Management Overview',
      'Action Center',
      'Sales Plans',
      'Marketing Projections',
      'Customer Payments',
      'Rolling Cash Forecast',
      'Communication Hub',
      'Reports & Admin',
    ]
    const links = within(nav()).getAllByRole('link')
    expect(links.map((a) => a.textContent)).toEqual(labels)
    labels.forEach((label, i) => {
      const link = within(nav()).getByRole('link', { name: label })
      expect(link).toBe(links[i])
      expect(link.querySelectorAll('svg')).toHaveLength(1)
      const icon = link.querySelector('svg')
      const text = within(link).getByText(label)
      expect(icon?.getAttribute('aria-hidden')).toBe('true')
      // Icon comes first, the name after it, both inside the same link.
      expect(link.firstElementChild).toContainElement(icon as SVGElement | null)
      expect(icon?.compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })
  })

  it('marks only the current page as active', () => {
    signInWith(['dashboard:view', 'partners:view'])
    renderApp('/partners')
    const current = within(nav())
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page')
    expect(current).toHaveLength(1)
    expect(current[0]).toHaveAccessibleName('Channel Partners')
    expect(within(nav()).getByRole('link', { name: 'Dashboards' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('hides Partners from a role without partners:view', () => {
    signInWith(['dashboard:view'])
    renderApp('/dashboard')
    expect(within(nav()).queryByRole('link', { name: 'Channel Partners' })).not.toBeInTheDocument()
    expect(within(nav()).getByRole('link', { name: 'Dashboards' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('has the project switcher, search, notifications and the account menu on the top bar', () => {
    signInWith(['dashboard:view'])
    renderApp('/dashboard')
    const bar = screen.getAllByRole('banner')[0]
    expect(within(bar).getByRole('button', { name: 'Project switcher' })).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: 'Search or jump to' })).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: /^Notifications/ })).toBeInTheDocument()
    const account = within(bar).getByRole('button', { name: 'Account menu' })
    // The person's name and role show on the bar itself.
    expect(account).toHaveTextContent('Praveena K')
    expect(account).toHaveTextContent('Administrator')
  })

  it('keeps the navigation in a sidebar, outside the top bar', () => {
    signInWith(['dashboard:view'])
    renderApp('/dashboard')
    const side = document.querySelector('aside')
    expect(side).not.toBeNull()
    expect(side).toContainElement(nav())
    expect(screen.getAllByRole('banner')[0]).not.toContainElement(nav())
  })

  it('shows every page name in full, with the name as a tooltip too', () => {
    signInWith(['dashboard:view', 'sales:view', 'finance:view', 'partners:view'])
    renderApp('/sales/leads')
    const other = within(nav()).getByRole('link', { name: 'Finance & Collections' })
    expect(other).toHaveAttribute('title', 'Finance & Collections')
    expect(other.querySelector('span')?.className ?? '').not.toContain('sr-only')
  })

  it('does not show the redundant active module breadcrumb in the top header', () => {
    signInWith(['dashboard:view', 'hrms:view'])
    const crmView = renderApp('/crm/dashboard')
    expect(screen.queryByLabelText('Active module')).not.toBeInTheDocument()
    crmView.unmount()

    const hrmsView = renderApp('/hrms')
    expect(screen.queryByLabelText('Active module')).not.toBeInTheDocument()
    hrmsView.unmount()

    renderApp('/overview')
    expect(screen.queryByLabelText('Active module')).not.toBeInTheDocument()
  })

  it.each([
    ['Employee', ['hrms:leave_own'], '/hrms/me/home', 'HRMS'],
    ['Site Manager', ['hrms:attendance_record'], '/hrms/site/home', 'Daily attendance'],
    ['Contractor', ['hrms:invoice_submit'], '/hrms/contractor/home', 'My workers'],
  ] as const)(
    'hides Control center from the sidebar and brand link for %s',
    (roleLabel, permissions, homePath, expectedLink) => {
      signInWith([...permissions], roleLabel)
      renderApp(homePath)
      expect(screen.queryByRole('link', { name: 'Control center' })).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: expectedLink })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Construction OS' })).toHaveAttribute(
        'href',
        homePath,
      )
    },
  )

  it('shows permission-granted CRM sections and hides Control center for Sales executive and Accounts', () => {
    signInWith(['presales:view', 'sales:view', 'inventory:view', 'commhub:view'], 'Sales executive')
    const salesView = renderApp('/crm/sales/opportunities')
    expect(screen.queryByRole('link', { name: 'Control center' })).not.toBeInTheDocument()
    const navigation = nav()
    expect(within(navigation).getByRole('link', { name: 'Sales' })).toBeInTheDocument()
    expect(within(navigation).getByRole('link', { name: 'Inventory' })).toBeInTheDocument()
    expect(within(navigation).queryByRole('link', { name: 'Marketing' })).not.toBeInTheDocument()
    expect(
      within(navigation).queryByRole('link', { name: 'Finance & Collections' }),
    ).not.toBeInTheDocument()
    salesView.unmount()

    signInWith(['finance:view', 'postsales:view', 'milestones:view'], 'Accounts')
    renderApp('/crm/finance/invoices')
    expect(screen.queryByRole('link', { name: 'Control center' })).not.toBeInTheDocument()
    const accountsNav = nav()
    expect(
      within(accountsNav).getByRole('link', { name: 'Finance & Collections' }),
    ).toBeInTheDocument()
    expect(within(accountsNav).getByRole('link', { name: 'Post-Sales CRM' })).toBeInTheDocument()
    expect(within(accountsNav).queryByRole('link', { name: 'Sales' })).not.toBeInTheDocument()
  })

  it('shows exact 1-to-1 CRM sections matching granted permissions for Viewer', () => {
    signInWith(['dashboard:view', 'reports:view'], 'Viewer')
    renderApp('/crm/dashboard')
    expect(screen.queryByRole('link', { name: 'Control center' })).not.toBeInTheDocument()
    const viewerNav = nav()
    expect(within(viewerNav).getByRole('link', { name: 'Dashboards' })).toBeInTheDocument()
    expect(within(viewerNav).getByRole('link', { name: 'Reports & Admin' })).toBeInTheDocument()
    expect(within(viewerNav).queryByRole('link', { name: 'Marketing' })).not.toBeInTheDocument()
    expect(within(viewerNav).queryByRole('link', { name: 'Sales' })).not.toBeInTheDocument()
  })

  it('has no Workspace block inside a module, and no Control center for dual-module non-admin users', () => {
    startSession(
      {
        id: 'u-dual',
        name: 'crm employee1',
        email: 'crm@mailinator.com',
        roleLabel: 'Member',
        organization: 'Demo Constructions',
        projects: 'my home',
        permissions: ['sales:view', 'presales:view', 'inventory:view', 'hrms:leave_own'],
        modules: ['crm', 'hrms'],
        moduleRoles: { crm: 'Sales executive', hrms: 'Employee' },
        modulePermissions: {
          crm: ['sales:view', 'presales:view', 'inventory:view'],
          hrms: ['hrms:leave_own'],
        },
      },
      'test-access-token',
      900,
    )
    renderApp('/crm/sales/opportunities')
    expect(screen.queryByRole('navigation', { name: 'Workspace' })).not.toBeInTheDocument()
    expect(screen.queryByText('Workspace', { selector: 'div' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Control center' })).not.toBeInTheDocument()
  })

  it('lists Project setup first among the modules for people who manage projects', () => {
    signInWith(['roles:manage', 'users:manage'])
    renderApp('/overview')
    const workspace = screen.getByRole('navigation', { name: 'Workspace navigation' })
    expect(within(workspace).getByRole('link', { name: 'Project setup' })).toHaveAttribute(
      'href',
      '/project-management',
    )
    expect(within(workspace).getAllByRole('link')[0]).toHaveAccessibleName('Project setup')
    expect(within(workspace).queryByRole('link', { name: 'Control center' })).toBeNull()
  })

  it('shows each module as a card with a line about it, and who is signed in', () => {
    signInWith(['roles:manage', 'users:manage', 'dashboard:view'], 'Administrator')
    renderApp('/overview')
    const workspace = screen.getByRole('navigation', { name: 'Workspace navigation' })
    expect(within(workspace).getByText('Modules')).toBeInTheDocument()
    expect(within(workspace).getByText('Set up the project, step by step')).toBeInTheDocument()
    expect(within(workspace).getByText('Leads, sales and collections')).toBeInTheDocument()
    // The links are still named by the module alone, not by the line under it.
    expect(within(workspace).getByRole('link', { name: 'Project setup' })).toBeInTheDocument()
    // The organization and role come from the sign-in, with two letters as its picture.
    expect(within(workspace).getByText('Demo Constructions')).toBeInTheDocument()
    expect(within(workspace).getByText('Administrator')).toBeInTheDocument()
    expect(within(workspace).getByText('DC')).toBeInTheDocument()
  })

  it('leaves Project setup out for a role that manages neither projects nor inventory', () => {
    signInWith(['users:manage', 'audit:view'])
    renderApp('/overview')
    const workspace = screen.getByRole('navigation', { name: 'Workspace navigation' })
    expect(within(workspace).queryByRole('link', { name: 'Project setup' })).not.toBeInTheDocument()
  })

  it('highlights only My workers and not Work orders on /hrms/contractor/workers', () => {
    startSession(
      {
        id: 'u-contractor',
        name: 'Contractor1',
        email: 'contractor@acme.test',
        roleLabel: 'Member',
        organization: 'Acme Builders',
        projects: 'All projects',
        permissions: [],
        modules: ['hrms'],
        moduleRoles: { hrms: 'Contractor' },
        modulePermissions: {
          crm: [],
          hrms: [
            'hrms:worker_submit',
            'hrms:invoice_submit',
            'hrms:payment_track',
            'hrms:wage_view',
            'hrms:muster_view',
          ],
        },
      },
      'test-access-token',
      900,
    )
    renderApp('/hrms/contractor/workers')
    const hrmsNav = screen.getByRole('navigation', { name: 'HRMS navigation' })
    const active = within(hrmsNav)
      .getAllByRole('link')
      .filter((a) => a.getAttribute('aria-current') === 'page')
    expect(active).toHaveLength(1)
    expect(active[0]).toHaveAccessibleName('My workers')
    expect(within(hrmsNav).getByRole('link', { name: 'Work orders' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('collapses and expands the desktop sidebar', () => {
    window.localStorage.removeItem('sidebar.collapsed')
    signInWith(['dashboard:view'])
    renderApp('/crm/dashboard')
    const collapseBtn = screen.getByRole('button', { name: 'Collapse sidebar' })
    fireEvent.click(collapseBtn)
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
    expect(window.localStorage.getItem('sidebar.collapsed')).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }))
    expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeInTheDocument()
    expect(window.localStorage.getItem('sidebar.collapsed')).toBe('0')
  })
})

describe('light and dark mode', () => {
  it('flips between the light and dark BuildAxis themes from the top bar', () => {
    signInWith(['dashboard:view'])
    renderApp('/dashboard')
    const root = document.documentElement
    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(root.dataset.palette).toBe('buildaxis-dark')
    expect(root.dataset.tone).toBe('dark')
    fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(root.dataset.palette).toBe('buildaxis')
    expect(root.dataset.tone).toBe('light')
  })
})
