import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { startSession } from '@shared/auth/session'
import { setProjects } from '@shared/project/project'
import { mockApi } from '../test/mockApi'
import App from './App'
import AppProviders from './AppProviders'

function renderApp(path = '/') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('app routes', () => {
  it('opens the organization control center at the root for a system administrator', () => {
    renderApp('/')
    expect(screen.getByRole('heading', { level: 1, name: 'Control center' })).toBeInTheDocument()
  })

  it('keeps the control center available to dual-module users without CRM projects', async () => {
    setProjects([])
    startSession(
      {
        id: 'u2',
        name: 'Alex Employee',
        email: 'alex@example.com',
        roleLabel: 'Employee',
        organization: 'Acme',
        projects: 'Projects you are a member of',
        permissions: ['dashboard:view'],
        modules: ['crm', 'hrms'],
        modulePermissions: { crm: ['dashboard:view'], hrms: ['hrms:view'] },
      },
      'employee-token',
      900,
    )

    renderApp('/')

    expect(await screen.findByRole('heading', { level: 1, name: 'Control center' })).toBeVisible()
    expect(window.location.pathname).toBe('/overview')
  })

  it('renders a not-found page for unknown routes', () => {
    renderApp('/unknown')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('shows the top-nav items in order inside /crm routes, with Campaigns next to Marketing', () => {
    startSession(
      {
        id: 'u-crm',
        name: 'CRM Admin',
        email: 'crm@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: [
          'dashboard:view',
          'marketing:view',
          'presales:view',
          'sales:view',
          'partners:view',
          'inventory:view',
          'postsales:view',
          'milestones:view',
          'finance:view',
          'commhub:view',
          'reports:view',
        ],
      },
      'test-token',
      900,
    )
    renderApp('/crm/dashboard')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual([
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
      'Communication Hub',
      'Reports & Admin',
    ])
  })

  it('opens the campaign lists from its /crm route and supports legacy redirects', async () => {
    startSession(
      {
        id: 'u-crm',
        name: 'CRM Admin',
        email: 'crm@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['dashboard:view', 'marketing:view', 'marketing:campaign'],
      },
      'test-token',
      900,
    )
    mockApi({
      '/projects?limit=100&offset=0': {
        body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
      },
      '/projects/pid/lead-lists?limit=100&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    })
    renderApp('/campaign')
    expect(await screen.findByRole('heading', { level: 1, name: 'Lists' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/crm/campaign/lists')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'Campaigns' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('mounts the consolidated Bookings hub tabs at /crm/bookings', () => {
    renderApp('/crm/bookings')
    const subNav = screen.getByRole('navigation', { name: 'Bookings sections' })
    expect(
      within(subNav)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual([
      'Bookings',
      'Owners list',
      'Owner directory',
      'Inventory',
      'Car parking',
      'Milestones',
      'Documents',
      'Communication',
      'Overdue units',
    ])
  })

  it('hides CRM navigation on /overview and links header logo to /overview', () => {
    renderApp('/overview')
    expect(screen.getByRole('heading', { level: 1, name: 'Control center' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Project switcher' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Construction OS' })).toHaveAttribute(
      'href',
      '/overview',
    )
  })

  it('mounts the HRMS overview at /hrms/overview without CRM navigation', () => {
    renderApp('/hrms/overview')
    expect(screen.getByRole('heading', { level: 1, name: 'HRMS' })).toBeInTheDocument()
    expect(screen.getByText('Attendance (QR & GPS)')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Construction OS' })).toHaveAttribute(
      'href',
      '/overview',
    )
  })
})
