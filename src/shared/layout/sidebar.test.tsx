import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../auth/session'

function signInWith(permissions: string[]) {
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

describe('main navigation in the top bar', () => {
  it('shows each item as one link with its icon first and its name beside it', () => {
    signInWith([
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
      expect(link.firstElementChild).toBe(icon)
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

  it('has the project switcher, search, notifications and the account menu on the same bar', () => {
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

  it('has no side rail and no button to hide one', () => {
    signInWith(['dashboard:view'])
    renderApp('/dashboard')
    expect(document.querySelector('aside')).toBeNull()
    expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull()
  })

  it('keeps every page name for screen readers and as a tooltip, but shows only the open one on a laptop', () => {
    signInWith(['dashboard:view', 'sales:view', 'finance:view', 'partners:view'])
    renderApp('/sales/leads')
    const open = within(nav()).getByRole('link', { name: 'Sales' })
    expect(open.querySelector('span')?.className ?? '').not.toContain('sr-only')
    const other = within(nav()).getByRole('link', { name: 'Finance & Collections' })
    expect(other).toHaveAttribute('title', 'Finance & Collections')
    // Visually tucked away between laptop widths, still read out and still in the link's text.
    expect(other.querySelector('span')?.className).toContain('sr-only')
    expect(other).toHaveTextContent('Finance')
  })

  it('shows the active module as plain text in the header across CRM, HRMS, and Control center', () => {
    signInWith(['dashboard:view', 'hrms:view'])
    const crmView = renderApp('/crm/dashboard')
    expect(screen.getByLabelText('Active module')).toHaveTextContent('/CRM')
    crmView.unmount()

    const hrmsView = renderApp('/hrms')
    expect(screen.getByLabelText('Active module')).toHaveTextContent('/HRMS')
    hrmsView.unmount()

    renderApp('/overview')
    expect(screen.getByLabelText('Active module')).toHaveTextContent('/Control center')
  })
})
