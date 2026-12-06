import { render, renderHook, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { canOpenModule, firstOpenModule } from '../auth/modules'
import { startSession, toSessionUser, type SessionUser } from '../auth/session'
import { useCan } from '../auth/useCan'

function signInWith(extra: Partial<SessionUser>, permissions = ['dashboard:view', 'hrms:view']) {
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Member',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions,
      ...extra,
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

describe('modules a person can open', () => {
  it('reads the module fields of the session from the server', () => {
    const user = toSessionUser({
      id: 'u1',
      name: 'Asha',
      email: 'asha@acme.test',
      role: { name: 'Member' },
      organization: { name: 'Acme' },
      permissions: ['hrms:view'],
      is_org_admin: true,
      subscribed_modules: ['crm', 'hrms'],
      modules: ['hrms'],
      module_roles: { hrms: 'employee' },
    })
    expect(user).toMatchObject({
      isOrgAdmin: true,
      subscribedModules: ['crm', 'hrms'],
      modules: ['hrms'],
      moduleRoles: { hrms: 'employee' },
      permissions: ['hrms:view'],
    })
    expect(canOpenModule(user, 'crm')).toBe(false)
    expect(canOpenModule(user, 'hrms')).toBe(true)
    expect(firstOpenModule(user)).toBe('hrms')
  })

  it('leaves useCan working off the permissions only', () => {
    signInWith({ modules: [], moduleRoles: {} }, ['sales:view'])
    expect(renderHook(() => useCan('sales:view')).result.current).toBe(true)
    expect(renderHook(() => useCan('sales:edit')).result.current).toBe(false)
  })

  it('hides CRM and explains when the person has no CRM role', () => {
    signInWith({ subscribedModules: ['crm', 'hrms'], modules: ['hrms'] })
    renderApp('/crm/dashboard')
    expect(
      screen.getByRole('heading', { name: "You don't have access to CRM" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Project switcher' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open HRMS' })).toHaveAttribute('href', '/hrms')
  })

  it('says HRMS is not in the plan when the company does not pay for it', () => {
    signInWith({ subscribedModules: ['crm'], modules: ['crm'] })
    renderApp('/hrms/attendance')
    expect(
      screen.getByRole('heading', { name: "HRMS isn't in your company's plan" }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'HRMS navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open CRM' })).toHaveAttribute('href', '/crm/dashboard')
  })

  it('shows the CRM sections to someone with a CRM role', () => {
    signInWith({ subscribedModules: ['crm', 'hrms'], modules: ['crm'] })
    renderApp('/crm/dashboard')
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
  })

  it('greets someone with no module at all, and still offers the profile', () => {
    signInWith({ subscribedModules: ['crm', 'hrms'], modules: [] })
    renderApp('/')
    expect(screen.getByRole('heading', { name: 'No modules yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Your profile' })).toHaveAttribute('href', '/profile')
    expect(screen.getByRole('button', { name: 'Account menu' })).toBeInTheDocument()
  })
})
