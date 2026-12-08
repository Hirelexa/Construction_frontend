import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API_USER, apiError, mockApi } from '../../test/mockApi'
import UserMenu from '../layout/UserMenu'
import { hasPermission } from './useCan'
import {
  defaultLandingPath,
  isModuleEnabled,
  onAccessReloaded,
  portalFor,
  reloadAccess,
  resetAccessReload,
  resolveLandingPath,
} from './access'
import { authedFetch } from './authedFetch'
import ModuleGate from './ModuleGate'
import { myOrganizations } from './organizations'
import { getSessionUser, startSession, toSessionUser, type SessionUser } from './session'

vi.mock('./organizations', async (original) => ({
  ...(await original<typeof import('./organizations')>()),
  reloadApp: vi.fn(),
}))

const user = (over: Partial<SessionUser> = {}): SessionUser => ({
  id: 'u1',
  name: 'Ada',
  email: 'ada@acme.test',
  roleLabel: 'Administrator',
  organization: 'Acme',
  organizationId: 'o1',
  projects: 'Projects you are a member of',
  permissions: ['dashboard:view'],
  isSystemRole: true,
  modules: ['crm', 'hrms'],
  modulePermissions: { crm: ['dashboard:view'], hrms: ['hrms:view'] },
  ...over,
})

beforeEach(() => {
  resetAccessReload()
  myOrganizations.set([])
  window.localStorage.clear()
})

describe('which modules a person can open', () => {
  it('fails closed when module access is missing and opens only listed modules', () => {
    expect(isModuleEnabled(user(), 'hrms')).toBe(true)
    expect(isModuleEnabled(user({ modules: ['crm'] }), 'crm')).toBe(true)
    expect(isModuleEnabled(user({ modules: ['crm'] }), 'hrms')).toBe(false)
    expect(isModuleEnabled(user({ modules: [] }), 'crm')).toBe(false)
    expect(isModuleEnabled(null, 'crm')).toBe(false)
    expect(isModuleEnabled(toSessionUser({ ...API_USER, modules: null }), 'crm')).toBe(false)
  })

  it('reads the organization and the enabled modules from the server user', () => {
    const mapped = toSessionUser({
      ...API_USER,
      modules: ['hrms', 'finance', 'crm'],
      module_role_names: { hrms: 'HR Manager' },
    })
    expect(mapped.organizationId).toBe('o1')
    expect(mapped.modules).toEqual(['crm', 'hrms']) // unknown ids are dropped
    expect(mapped.moduleRoleLabels?.hrms).toBe('HR Manager')
    expect(toSessionUser(API_USER).modules).toEqual(['crm', 'hrms'])
    expect(toSessionUser({ ...API_USER, modules: null }).modules).toEqual([])
  })

  it('keeps modules on for a backend that predates scoped access', () => {
    // No `modules` or `module_permissions` at all: derive them from the permissions, as before.
    const { modules, module_permissions: perms, ...legacy } = API_USER
    void [modules, perms]
    const pm = toSessionUser({
      ...legacy,
      role: { name: 'Project manager', is_system: false },
      permissions: ['dashboard:view', 'sales:view', 'hrms:view'],
    })
    expect(pm.modules).toEqual(['crm', 'hrms'])
    expect(pm.modulePermissions).toEqual({
      crm: ['dashboard:view', 'sales:view'],
      hrms: ['hrms:view'],
    })
    const sales = toSessionUser({
      ...legacy,
      role: { name: 'Sales executive', is_system: false },
      permissions: ['sales:view'],
    })
    expect(sales.modules).toEqual(['crm'])
    const admin = toSessionUser({ ...legacy, role: { name: 'Administrator', is_system: true } })
    expect(admin.modules).toEqual(['crm', 'hrms'])
    // A backend that does send the field still decides: null or empty means none.
    expect(toSessionUser({ ...legacy, modules: [], module_permissions: {} }).modules).toEqual([])
  })

  it('selects a landing page from active modules without trusting organization permissions', () => {
    const hrmsOnly = user({
      roleLabel: 'HRMS employee',
      isSystemRole: false,
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: ['hrms:view'] },
    })

    const crmOnly = user({
      roleLabel: 'CRM user',
      isSystemRole: false,
      permissions: [],
      modules: ['crm'],
      modulePermissions: { crm: ['dashboard:view'], hrms: [] },
    })
    const both = user({ roleLabel: 'Employee', isSystemRole: false, permissions: [] })

    expect(defaultLandingPath(hrmsOnly)).toBe('/hrms/dashboard')
    expect(defaultLandingPath(crmOnly)).toBe('/crm/dashboard')
    expect(defaultLandingPath(both)).toBe('/overview')
    expect(
      defaultLandingPath(user({ modules: [], modulePermissions: { crm: [], hrms: [] } })),
    ).toBe('/overview') // system administrators retain the organization control center
    expect(
      defaultLandingPath({
        ...user({ roleLabel: 'Viewer', isSystemRole: false, permissions: [], modules: [] }),
        modulePermissions: { crm: [], hrms: [] },
      }),
    ).toBe('/access-denied')
  })

  it('opens the role-specific HRMS portal from module permissions', () => {
    const makeHrmsUser = (permissions: string[]) =>
      user({
        roleLabel: 'HRMS user',
        isSystemRole: false,
        permissions: [],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: permissions },
      })

    expect(portalFor(makeHrmsUser(['hrms:manage']))).toBe('/hrms/dashboard')
    expect(portalFor(makeHrmsUser(['hrms:invoice_submit']))).toBe('/hrms/contractor/home')
    expect(portalFor(makeHrmsUser(['hrms:attendance_record']))).toBe('/hrms/site/home')
    expect(portalFor(makeHrmsUser(['hrms:attendance_view_own']))).toBe('/hrms/me/home')
    expect(portalFor(user())).toBe('/overview')
  })

  it('does not preserve an intended URL into a module the user cannot open', () => {
    const hrmsOnly = user({
      roleLabel: 'HRMS employee',
      isSystemRole: false,
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: ['hrms:view'] },
    })
    expect(resolveLandingPath(hrmsOnly, '/crm/dashboard')).toBe('/hrms/dashboard')
    expect(resolveLandingPath(hrmsOnly, '/overview')).toBe('/hrms/dashboard')
    expect(resolveLandingPath(hrmsOnly, '/profile')).toBe('/profile')
  })

  it('uses module-role permissions independently of organization permissions', () => {
    const hrmsOnly = user({
      roleLabel: 'HRMS employee',
      isSystemRole: false,
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: ['hrms:view'] },
    })
    expect(hasPermission(hrmsOnly, 'hrms:view')).toBe(true)
    expect(hasPermission(hrmsOnly, 'dashboard:view')).toBe(false)
  })
})

describe('permissions follow the module roles', () => {
  const server = {
    ...API_USER,
    permissions: ['users:manage', 'dashboard:view', 'sales:edit', 'hrms:view'],
    modules: ['crm'],
    module_permissions: { crm: ['dashboard:view', 'sales:view'] },
  }

  it('offers what the module roles grant, plus the organization-level permissions', () => {
    const mapped = toSessionUser(server)
    expect([...mapped.permissions].sort()).toEqual(['dashboard:view', 'sales:view', 'users:manage'])
  })

  it('keeps the organization role’s list when the server reports no module permissions', () => {
    expect(toSessionUser({ ...server, module_permissions: undefined }).permissions).toEqual(
      server.permissions,
    )
  })

  it('has no module permissions at all for a person with no module access', () => {
    const mapped = toSessionUser({ ...server, modules: [], module_permissions: {} })
    expect(mapped.permissions).toEqual(['users:manage'])
    expect(mapped.modules).toEqual([])
  })
})

describe('module gate', () => {
  const renderGate = (modules: SessionUser['modules']) => {
    startSession(user({ modules }), 't', 900)
    return render(
      <MemoryRouter initialEntries={['/hrms']}>
        <Routes>
          <Route element={<ModuleGate module="hrms" />}>
            <Route path="/hrms" element={<p>HRMS page</p>} />
          </Route>
          <Route path="/overview" element={<p>Control center</p>} />
        </Routes>
      </MemoryRouter>,
    )
  }

  it('shows the module when it is enabled', () => {
    renderGate(['crm', 'hrms'])
    expect(screen.getByText('HRMS page')).toBeInTheDocument()
  })

  it('replaces the module with a no-access page when it is disabled', () => {
    renderGate(['crm'])
    expect(screen.queryByText('HRMS page')).not.toBeInTheDocument()
    expect(screen.getByText('You do not have access to HRMS')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Back to the control center' }))
    expect(screen.getByText('Control center')).toBeInTheDocument()
  })
})

describe('revoked access', () => {
  it('re-reads what the person can open after a 403 and drops the revoked module', async () => {
    startSession(user({ modules: ['crm', 'hrms'] }), 't', 900)
    const { calls } = mockApi({
      '/hrms/employees': { status: 403, body: apiError('forbidden', 'No.') },
      '/auth/me': { body: { ...API_USER, modules: ['crm'] } },
    })
    await expect(authedFetch('/hrms/employees')).rejects.toMatchObject({ status: 403 })
    await waitFor(() => expect(getSessionUser()?.modules).toEqual(['crm']))
    expect(calls.filter((c) => c.url.endsWith('/auth/me'))).toHaveLength(1)
  })

  it('keeps the session as it was when the check itself fails', async () => {
    startSession(user({ modules: ['crm', 'hrms'] }), 't', 900)
    mockApi({
      '/hrms/employees': { status: 403, body: apiError('forbidden', 'No.') },
      '/auth/me': { status: 500, body: apiError('server_error', 'Oops') },
    })
    await authedFetch('/hrms/employees').catch(() => undefined)
    await reloadAccess({ force: true })
    expect(getSessionUser()?.modules).toEqual(['crm', 'hrms'])
  })

  it('tells listeners (the project list) once the access was re-read', async () => {
    startSession(user(), 't', 900)
    mockApi({ '/auth/me': { body: { ...API_USER, modules: ['crm'] } } })
    let heard = 0
    const stop = onAccessReloaded(() => (heard += 1))
    await reloadAccess({ force: true })
    stop()
    await reloadAccess({ force: true })
    expect(heard).toBe(1)
  })

  it('does not ask again within a few seconds of the last check', async () => {
    startSession(user(), 't', 900)
    const { calls } = mockApi({
      '/auth/me': { body: { ...API_USER, modules: null } },
    })
    await reloadAccess()
    await reloadAccess()
    expect(calls).toHaveLength(1)
  })
})

describe('account menu', () => {
  it('shows the active HRMS role instead of the organization role on HRMS screens', () => {
    startSession(
      user({
        roleLabel: 'Viewer',
        isSystemRole: false,
        moduleRoleLabels: { hrms: 'HR Manager' },
      }),
      'access-1',
      900,
    )
    render(
      <MemoryRouter initialEntries={['/hrms/dashboard']}>
        <UserMenu variant="bar" />
      </MemoryRouter>,
    )

    expect(screen.getByText('HR Manager')).toBeInTheDocument()
    expect(screen.queryByText('Viewer')).not.toBeInTheDocument()
  })

  it('does not show Control center for administrators', async () => {
    startSession(user(), 'access-1', 900)
    mockApi({ '/auth/organizations': { body: [] } })
    render(
      <MemoryRouter>
        <UserMenu variant="bar" />
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))

    expect(await screen.findByRole('menu', { name: 'Account' })).toBeInTheDocument()
    expect(screen.queryByText('Control center')).not.toBeInTheDocument()
    expect(screen.getByText('Profile')).toBeInTheDocument()
  })
})

describe('switching organization', () => {
  const ORGS = [
    { id: 'o1', name: 'Acme Builders', slug: 'acme', logo_version: null },
    { id: 'o2', name: 'Birch Homes', slug: 'birch', logo_version: 3 },
  ]

  const renderMenu = () =>
    render(
      <MemoryRouter>
        <UserMenu variant="bar" />
      </MemoryRouter>,
    )

  it('lists the organizations and starts a session in the one picked', async () => {
    startSession(user(), 'access-1', 900)
    const { calls } = mockApi({
      '/auth/organizations': { body: ORGS },
      '/auth/switch-organization?organization_id=o2': {
        body: {
          access_token: 'access-2',
          expires_in: 900,
          user: {
            ...API_USER,
            organization: { id: 'o2', name: 'Birch Homes', slug: 'birch', logo_version: 3 },
            role: { name: 'HRMS employee', is_system: false },
            permissions: [],
            modules: ['hrms'],
            module_permissions: { crm: [], hrms: ['hrms:view'] },
          },
        },
      },
    })
    const { reloadApp } = await import('./organizations')
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(await screen.findByRole('button', { name: /Birch Homes/ }))

    await waitFor(() => expect(getSessionUser()?.organization).toBe('Birch Homes'))
    expect(getSessionUser()?.organizationId).toBe('o2')
    expect(getSessionUser()?.modules).toEqual(['hrms'])
    expect(resolveLandingPath(getSessionUser(), '/overview')).toBe('/hrms/dashboard')
    expect(reloadApp).toHaveBeenCalledWith('/overview')
    const switched = calls.find((c) => c.url.includes('/auth/switch-organization'))
    expect(switched?.init.method).toBe('POST')
    expect(window.localStorage.getItem('project:selected')).toBeNull()
  })

  it('shows only the current organization to someone who belongs to one', async () => {
    startSession(user(), 'access-1', 900)
    mockApi({ '/auth/organizations': { body: [ORGS[0]] } })
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    const group = await screen.findByRole('group', { name: 'Switch organization' })
    await waitFor(() => expect(myOrganizations.get()).toHaveLength(1))
    expect(within(group).getByText('Acme Builders')).toBeInTheDocument()
    expect(within(group).getByText('Organization')).toBeInTheDocument()
    expect(within(group).getAllByRole('button')).toHaveLength(1)
  })

  it('names the session organization while the list is still on its way', () => {
    startSession(user({ organization: 'Acme' }), 'access-1', 900)
    mockApi({ '/auth/organizations': { status: 500, body: apiError('server_error', 'Oops') } })
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    expect(
      within(screen.getByRole('group', { name: 'Switch organization' })).getByText('Acme'),
    ).toBeInTheDocument()
  })

  it('does not switch when the current organization is picked again', async () => {
    startSession(user(), 'access-1', 900)
    const { calls } = mockApi({ '/auth/organizations': { body: ORGS } })
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(await screen.findByRole('button', { name: /Acme Builders/ }))
    expect(calls.some((c) => c.url.includes('switch-organization'))).toBe(false)
  })

  it('says so and stays put when the server refuses the switch', async () => {
    startSession(user(), 'access-1', 900)
    mockApi({
      '/auth/organizations': { body: ORGS },
      '/auth/switch-organization?organization_id=o2': {
        status: 401,
        body: apiError('unauthorized', 'You cannot switch there.'),
      },
    })
    renderMenu()
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(await screen.findByRole('button', { name: /Birch Homes/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You cannot switch there.')
    expect(getSessionUser()?.organizationId).toBe('o1')
  })
})
