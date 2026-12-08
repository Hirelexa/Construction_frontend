import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, startSession } from '../../shared/auth/session'
import { resetProject, setProjects } from '../../shared/project/project'
import { mockApi, type Call } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

/** An HRMS-only person: the Member organization role (no permissions) plus an HRMS role. */
function signIn(hrmsPermissions: string[], roleLabel = 'Member') {
  startSession(
    {
      id: 'u1',
      name: 'Hema Rao',
      email: 'hema@acme.test',
      organization: 'Acme Builders',
      roleLabel,
      projects: 'All projects',
      permissions: [],
      modules: ['hrms'],
      modulePermissions: { crm: [], hrms: hrmsPermissions },
    },
    'tok',
    600,
  )
}

const page = <T,>(items: T[]) => ({ items, total: items.length, limit: 100, offset: 0 })
const role = (id: string, name: string, isDefault = true) => ({
  id,
  name,
  description: `${name} role`,
  permissions: ['hrms:view'],
  is_default: isDefault,
})
const ROLES = [
  role('r-admin', 'Administrator', false),
  role('r-hr', 'HR Manager'),
  role('r-site', 'Site Manager'),
  role('r-contractor', 'Contractor'),
]
const MEMBERS = page([
  {
    user_id: 'u-admin',
    name: 'Demo Admin',
    email: 'admin@acme.test',
    role_id: 'r-admin',
    role_name: 'Administrator',
    status: 'active',
  },
  {
    user_id: 'u-site',
    name: 'Sanjay Menon',
    email: 'sanjay@acme.test',
    role_id: 'r-site',
    role_name: 'Site Manager',
    status: 'active',
  },
])
const sent = (calls: Call[], suffix: string, method: string) =>
  calls.filter((c) => c.url.endsWith(suffix) && (c.init.method ?? 'GET') === method)

describe('HRMS team access (the module head)', () => {
  beforeEach(() => {
    endSession()
    setProjects([])
    resetProject()
    window.localStorage.clear()
  })
  afterEach(() => {
    endSession()
    window.localStorage.clear()
  })

  it('shows only HRMS roles and people, and keeps the Administrator out of reach', async () => {
    signIn(['hrms:view', 'hrms:access_manage'])
    mockApi({
      '/projects?limit=100&offset=0': { body: page([]) },
      '/admin/module-roles?module_id=hrms': { body: ROLES },
      '/admin/modules/hrms/members?limit=100&offset=0': { body: MEMBERS },
    })

    renderAt('/hrms/access')
    expect(await screen.findByText('Sanjay Menon')).toBeInTheDocument()
    const roles = screen.getByRole('list', { name: 'Roles in HRMS' })
    expect(roles).toHaveTextContent('HR Manager')
    expect(roles).not.toHaveTextContent('Sales executive')
    // The organization Administrator's access cannot be changed from here.
    expect(screen.getByLabelText('Role of Demo Admin in HRMS')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Remove Demo Admin from HRMS' })).toBeNull()
    // Nobody is offered the Administrator role, and a contractor is invited elsewhere.
    const invite = screen.getByLabelText('Role for the invitation') as HTMLSelectElement
    expect([...invite.options].map((o) => o.value)).toEqual(['HR Manager', 'Site Manager'])
  })

  it('changes a role and invites into HRMS only', async () => {
    signIn(['hrms:view', 'hrms:access_manage'])
    const { calls } = mockApi({
      '/projects?limit=100&offset=0': { body: page([]) },
      '/admin/module-roles?module_id=hrms': { body: ROLES },
      '/admin/modules/hrms/members?limit=100&offset=0': { body: MEMBERS },
      '/admin/modules/hrms/members/u-site': { status: 204 },
      '/admin/invitations': { status: 201, body: { id: 'i1' } },
    })

    renderAt('/hrms/access')
    await screen.findByText('Sanjay Menon')
    fireEvent.change(screen.getByLabelText('Role of Sanjay Menon in HRMS'), {
      target: { value: 'HR Manager' },
    })
    // Picking a role only asks; nothing is sent until it is confirmed.
    const dialog = await screen.findByRole('dialog', { name: 'Change role?' })
    expect(sent(calls, '/admin/modules/hrms/members/u-site', 'PUT')).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }))
    await waitFor(() =>
      expect(sent(calls, '/admin/modules/hrms/members/u-site', 'PUT')).toHaveLength(1),
    )
    expect(
      JSON.parse(String(sent(calls, '/admin/modules/hrms/members/u-site', 'PUT')[0].init.body)),
    ).toEqual({
      role_id: 'r-hr',
    })

    fireEvent.change(screen.getByPlaceholderText('name@company.com'), {
      target: { value: 'new@acme.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(sent(calls, '/admin/invitations', 'POST')).toHaveLength(1))
    expect(
      JSON.parse(String(sent(calls, '/admin/invitations', 'POST')[0].init.body)),
    ).toMatchObject({
      email: 'new@acme.test',
      target_type: 'module',
      target_module_id: 'hrms',
      module_role_id: 'r-hr',
    })
  })

  it('has no Team access entry for someone who is not the head', async () => {
    signIn(['hrms:view'])
    mockApi({
      '/projects?limit=100&offset=0': { body: page([]) },
      '/hrms/dashboard': { body: {} },
    })
    renderAt('/hrms/overview')
    await waitFor(() => expect(window.location.pathname).toBe('/hrms/overview'))
    expect(screen.queryByRole('link', { name: 'Team access' })).toBeNull()
  })
})
