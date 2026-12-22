import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { siteConfig } from './config'
import { adminUsers } from './users'
import { auditLog, exportAuditLog } from './audit'
import { API, bodyOf, mockApi, type Call } from '../../test/mockApi'

const ALL = [
  'dashboard:view',
  'finance:view',
  'finance:payments',
  'sales:view',
  'users:invite',
  'users:manage',
  'roles:manage',
  'audit:view',
]

const ROLES = [
  {
    id: 'r-admin',
    name: 'Administrator',
    description: 'Full access.',
    is_system: true,
    permissions: ALL,
    user_count: 1,
  },
  {
    id: 'r-viewer',
    name: 'Viewer',
    description: 'Read only.',
    is_system: false,
    permissions: ['dashboard:view', 'finance:view', 'sales:view'],
    user_count: 1,
  },
]

const member = (over: Record<string, unknown>) => ({
  kind: 'user',
  last_login_at: '2026-11-20T09:15:00Z',
  expires_at: null,
  ...over,
})
const MEMBERS = {
  items: [
    member({
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      role_id: 'r-admin',
      role_name: 'Administrator',
      status: 'active',
    }),
    member({
      id: 'u2',
      name: 'Vic Viewer',
      email: 'vic@acme.test',
      role_id: 'r-viewer',
      role_name: 'Viewer',
      status: 'active',
    }),
    member({
      id: 'i1',
      kind: 'invitation',
      name: '',
      email: 'new@acme.test',
      role_id: 'r-viewer',
      role_name: 'Viewer',
      status: 'invited',
      last_login_at: null,
      expires_at: '2026-11-27T00:00:00Z',
    }),
  ],
  total: 3,
  limit: 100,
  offset: 0,
}
const AUDIT = {
  items: [
    {
      id: 'e1',
      created_at: '2026-11-20T09:15:00Z',
      actor_label: 'Ada Admin',
      category: 'Roles',
      action: 'Updated role',
      detail: 'Viewer: +finance:record',
      ip: '10.0.0.1',
    },
    {
      id: 'e2',
      created_at: '2026-11-20T09:10:00Z',
      actor_label: 'anonymous',
      category: 'Security',
      action: 'Failed sign-in',
      detail: 'wrong password',
      ip: '10.0.0.9',
    },
    {
      id: 'e3',
      created_at: '2026-11-20T09:05:00Z',
      actor_label: 'Ada Admin',
      category: 'Inventory',
      action: 'Opened units for booking',
      detail: '12 units',
      ip: '10.0.0.1',
    },
    {
      id: 'e4',
      created_at: '2026-11-20T09:00:00Z',
      actor_label: 'Ada Admin',
      category: 'Marketing',
      action: 'Voided spend',
      detail: '9999.00 for 2026-11-10',
      ip: '10.0.0.1',
    },
    {
      id: 'e5',
      created_at: '2026-11-20T08:55:00Z',
      actor_label: 'Ada Admin',
      category: 'Organization',
      action: 'Changed company logo',
      detail: 'Logo version 2',
      ip: '10.0.0.1',
    },
  ],
  total: 5,
  limit: 100,
  offset: 0,
}

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string, suffix: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith(suffix))

const AUDIT_FIRST_PAGE = '/admin/audit-log?limit=20&offset=0'

function api(extra: Record<string, unknown> = {}) {
  return mockApi({
    '/admin/roles': (init) =>
      method(init) === 'POST'
        ? { status: 201, body: { ...ROLES[1], id: 'r-new' } }
        : { body: ROLES },
    '/admin/roles/r-viewer': (init) =>
      method(init) === 'DELETE' ? { status: 204 } : { body: ROLES[1] },
    '/admin/users?limit=20&offset=0': { body: MEMBERS },
    '/admin/users/u2': { body: {} },
    '/admin/invitations': { status: 201, body: {} },
    '/admin/invitations/i1/resend': { body: {} },
    '/admin/invitations/i1': { status: 204 },
    [AUDIT_FIRST_PAGE]: { body: { ...AUDIT, limit: 20, offset: 0 } },
    ...extra,
  })
}

function renderAdmin(path = '/admin/site-configuration') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signInWith(permissions: string[]) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme',
      projects: 'All projects',
      permissions,
    },
    'admin-token',
    900,
  )
}

const selectRole = (name: RegExp) =>
  fireEvent.click(within(screen.getByRole('list', { name: 'Roles' })).getByText(name))

beforeEach(() => {
  signInWith(ALL)
  siteConfig.set({ roles: [] })
  adminUsers.set([])
  auditLog.set([])
})

describe('roles and permissions', () => {
  it('loads roles from the server inside the admin portal, outside the project shell', async () => {
    api()
    renderAdmin()
    expect(await screen.findByText('Viewer')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Roles & permissions' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
  })

  it('locks the administrator role', async () => {
    api()
    renderAdmin()
    await screen.findByText('Viewer')
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toBeDisabled()
  })

  it('sends only the changed role to the server when saving', async () => {
    const { calls } = api()
    renderAdmin()
    await screen.findByText('Viewer')
    selectRole(/Viewer/)
    const toggle = screen.getByRole('switch', { name: 'Finance: Record payments' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(toggle)
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/roles/r-viewer')).toHaveLength(1))
    const body = bodyOf(hits(calls, 'PATCH', '/admin/roles/r-viewer')[0]) as {
      permissions: string[]
    }
    expect(body.permissions).toContain('finance:payments') // API keys use module:action
    expect(body.permissions).toContain('dashboard:view')
    expect(hits(calls, 'PATCH', '/admin/roles/r-admin')).toHaveLength(0) // locked role untouched
    expect(await screen.findByText('Site configuration saved')).toBeInTheDocument()
  })

  it('discards unsaved changes', async () => {
    api()
    renderAdmin()
    await screen.findByText('Viewer')
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('switch', { name: 'Finance: Record payments' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('creates a role through the server and rejects a duplicate name', async () => {
    const { calls } = api()
    renderAdmin()
    await screen.findByText('Viewer')
    fireEvent.click(screen.getByRole('button', { name: 'Add role' }))
    const name = screen.getByPlaceholderText('e.g. Site engineer')
    fireEvent.change(name, { target: { value: 'viewer' } })
    expect(screen.getByText('A role with this name already exists')).toBeInTheDocument()
    fireEvent.change(name, { target: { value: 'Site engineer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create role' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/roles')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/roles')[0])).toMatchObject({
      name: 'Site engineer',
      permissions: [],
    })
  })

  it('shows the reason when the server refuses a change', async () => {
    api({
      '/admin/roles/r-viewer': {
        status: 403,
        body: {
          error: { code: 'forbidden', message: 'You cannot grant permissions you do not hold.' },
        },
      },
    })
    renderAdmin()
    await screen.findByText('Viewer')
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('switch', { name: 'Finance: Record payments' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(
      await screen.findByText('You cannot grant permissions you do not hold.'),
    ).toBeInTheDocument()
  })

  it('lists the administration permissions so a role can be given them', async () => {
    api()
    renderAdmin()
    await screen.findByText('Viewer')
    selectRole(/Viewer/)
    expect(screen.getByRole('switch', { name: 'Audit log: View audit log' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
    expect(screen.getByRole('switch', { name: 'Users: Invite users' })).toBeInTheDocument()
  })

  it('grants the Owners permissions under the keys the server knows', async () => {
    const { calls } = api()
    renderAdmin()
    await screen.findByText('Viewer')
    selectRole(/Viewer/)
    expect(screen.getByRole('switch', { name: 'Owners: Generate contracts' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: 'Owners: See extended booking fields' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Owners: Verify KYC' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Owners: Manage contract templates' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/roles/r-viewer')).toHaveLength(1))
    const body = bodyOf(hits(calls, 'PATCH', '/admin/roles/r-viewer')[0]) as {
      permissions: string[]
    }
    expect(body.permissions).toEqual(
      expect.arrayContaining([
        'owners:view_extended',
        'owners:verify_kyc',
        'owners:manage_templates',
      ]),
    )
    expect(body.permissions).not.toContain('owners:extended')
  })
})

describe('users', () => {
  it('lists people and pending invitations from the server', async () => {
    api()
    renderAdmin('/admin/users')
    expect(await screen.findByText('Ada Admin')).toBeInTheDocument()
    expect(screen.getByText('3 of 3 users')).toBeInTheDocument()
    expect(screen.getAllByText('new@acme.test')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Invited').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Role for Vic Viewer')).toHaveValue('Viewer')
  })

  it('filters by search and status', async () => {
    api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'vic' } })
    expect(screen.getByText('1 of 3 users')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Invited' }))
    expect(screen.getByText('1 of 3 users')).toBeInTheDocument()
  })

  it('changes a role (after confirming) and suspends a person through the server', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    fireEvent.change(screen.getByLabelText('Role for Vic Viewer'), {
      target: { value: 'Administrator' },
    })
    // Picking a role only asks; nothing is sent until it is confirmed.
    const dialog = await screen.findByRole('dialog', { name: 'Change role?' })
    expect(hits(calls, 'PATCH', '/admin/users/u2')).toHaveLength(0)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Change role' }))
    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/users/u2')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'PATCH', '/admin/users/u2')[0])).toEqual({ role_id: 'r-admin' })

    const row = screen.getByText('Vic Viewer').closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Suspend' }))
    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/users/u2')).toHaveLength(2))
    expect(bodyOf(hits(calls, 'PATCH', '/admin/users/u2')[1])).toEqual({ status: 'suspended' })
  })

  it('shows the server reason when a change is refused', async () => {
    api({
      '/admin/users/u2': {
        status: 403,
        body: {
          error: { code: 'forbidden', message: 'You cannot change your own role or status.' },
        },
      },
    })
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    const row = screen.getByText('Vic Viewer').closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Suspend' }))
    expect(
      await screen.findByText('You cannot change your own role or status.'),
    ).toBeInTheDocument()
  })

  it('invites a person, and resends or revokes a pending invitation', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    fireEvent.click(screen.getByRole('button', { name: /Invite person/ }))
    fireEvent.change(screen.getByPlaceholderText('name@company.com'), {
      target: { value: 'Sam@Acme.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toMatchObject({
      email: 'Sam@Acme.test',
    })

    const pending = screen.getAllByText('new@acme.test')[0].closest('tr') as HTMLElement
    fireEvent.click(within(pending).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations/i1/resend')).toHaveLength(1))
    fireEvent.click(within(pending).getByRole('button', { name: 'Revoke' }))
    await waitFor(() => expect(hits(calls, 'DELETE', '/admin/invitations/i1')).toHaveLength(1))
  })

  it('will not send an invitation for an invalid email', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    fireEvent.click(screen.getByRole('button', { name: /Invite person/ }))
    fireEvent.change(screen.getByPlaceholderText('name@company.com'), { target: { value: 'nope' } })
    expect(screen.getByRole('button', { name: 'Send invitation' })).toBeDisabled()
    expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(0)
  })
})

describe('audit log', () => {
  it('exports all matching server events independently of the visible page', async () => {
    const { calls } = mockApi({
      '/admin/audit-log/export?category=Security&q=signin': { body: 'csv content' },
    })
    const file = await exportAuditLog({ category: 'Security', query: 'signin' })

    // Not `toBeInstanceOf(Blob)`: the file is made by the fetch implementation, which is not the
    // same class as the test environment's global `Blob` (the same reason fileSource.ts avoids it).
    expect(Object.prototype.toString.call(file)).toBe('[object Blob]')
    expect(file.size).toBeGreaterThan(0)
    expect(calls.map((call) => call.url)).toContain(
      `${API}/admin/audit-log/export?category=Security&q=signin`,
    )
  })

  it('shows what the server recorded, newest first', async () => {
    api()
    renderAdmin('/admin/audit-log')
    expect(await screen.findByText('Updated role')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 5 of 5 results')).toBeInTheDocument()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('Viewer: +finance:record')).toBeInTheDocument()
  })

  it('filters by category and search', async () => {
    api({
      '/admin/audit-log?limit=20&offset=0&category=Security': {
        body: { ...AUDIT, items: [AUDIT.items[1]], total: 1, limit: 20, offset: 0 },
      },
      '/admin/audit-log?limit=20&offset=0&category=Security&q=zzz': {
        body: { ...AUDIT, items: [], total: 0, limit: 20, offset: 0 },
      },
    })
    renderAdmin('/admin/audit-log')
    await screen.findByText('Updated role')
    fireEvent.click(screen.getByRole('button', { name: 'Security' }))
    expect(screen.queryByText('Updated role')).not.toBeInTheDocument()
    expect(await screen.findByText('Failed sign-in')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search audit log'), { target: { value: 'zzz' } })
    expect(await screen.findByText('No events match')).toBeInTheDocument()
  })

  it('can filter the Inventory and Marketing events', async () => {
    api({
      '/admin/audit-log?limit=20&offset=0&category=Inventory': {
        body: { ...AUDIT, items: [AUDIT.items[2]], total: 1, limit: 20, offset: 0 },
      },
      '/admin/audit-log?limit=20&offset=0&category=Marketing': {
        body: { ...AUDIT, items: [AUDIT.items[3]], total: 1, limit: 20, offset: 0 },
      },
    })
    renderAdmin('/admin/audit-log')
    await screen.findByText('Updated role')
    fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
    expect(await screen.findByText('Opened units for booking')).toBeInTheDocument()
    expect(screen.queryByText('Voided spend')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Marketing' }))
    expect(await screen.findByText('Voided spend')).toBeInTheDocument()
    expect(screen.queryByText('Opened units for booking')).not.toBeInTheDocument()
  })

  it('can filter the Organization events', async () => {
    api({
      '/admin/audit-log?limit=20&offset=0&category=Organization': {
        body: { ...AUDIT, items: [AUDIT.items[4]], total: 1, limit: 20, offset: 0 },
      },
    })
    renderAdmin('/admin/audit-log')
    expect(await screen.findByText('Changed company logo')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 5 of 5 results')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Organization' }))
    expect(await screen.findByText('Changed company logo')).toBeInTheDocument()
    expect(screen.queryByText('Updated role')).not.toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 1 of 1 results')).toBeInTheDocument()
    // The category shows as a badge on the event itself.
    const row = screen.getByText('Changed company logo').closest('tr') as HTMLElement
    expect(within(row).getByText('Organization')).toBeInTheDocument()
  })

  it('loads the selected audit page from the server', async () => {
    const first = Array.from({ length: 20 }, (_, index) => ({
      ...AUDIT.items[0],
      id: `page-one-${index}`,
      action: `Page one ${index}`,
    }))
    const { calls } = api({
      [AUDIT_FIRST_PAGE]: {
        body: { items: first, total: 21, limit: 20, offset: 0 },
      },
      '/admin/audit-log?limit=20&offset=20': {
        body: { items: [AUDIT.items[1]], total: 21, limit: 20, offset: 20 },
      },
    })
    renderAdmin('/admin/audit-log')
    expect(await screen.findByText('Page one 0')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 20 of 21 results')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Failed sign-in')).toBeInTheDocument()
    expect(screen.queryByText('Page one 0')).not.toBeInTheDocument()
    expect(calls.some((call) => call.url.endsWith('/admin/audit-log?limit=20&offset=20'))).toBe(
      true,
    )
  })

  it('says so when the log cannot be loaded', async () => {
    api({ [AUDIT_FIRST_PAGE]: { status: 500, body: {} } })
    renderAdmin('/admin/audit-log')
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the audit log')
  })
})

describe('access to the portal', () => {
  it('only shows the sections the person has permission for', async () => {
    signInWith(['audit:view'])
    api()
    renderAdmin('/admin')
    await screen.findByText('Updated role')
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: /Audit log/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Users/ })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Roles & permissions/ })).not.toBeInTheDocument()
  })

  it('orders Admin sections cleanly with Organization first and Roles & permissions renamed', () => {
    signInWith(ALL)
    api()
    renderAdmin()
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent?.trim())
    expect(labels.slice(0, 6)).toEqual([
      'Organization',
      'Projects',
      'Project members',
      'Users',
      'Module access',
      'Roles & permissions',
    ])
  })

  it('turns away someone with no administration permission', () => {
    signInWith(['dashboard:view'])
    renderAdmin('/admin/users')
    expect(screen.getByRole('heading', { name: /do not have access/ })).toBeInTheDocument()
  })

  it('shows the admin link on the profile only to administrators', () => {
    signInWith(['dashboard:view'])
    renderAdmin('/profile')
    expect(screen.queryByRole('link', { name: /Roles & permissions/ })).not.toBeInTheDocument()
  })

  it('filters site configuration modules by group and sends HRMS roles to Module access', async () => {
    signInWith(ALL)
    api()
    renderAdmin('/admin/site-configuration?group=crm')
    await screen.findByRole('tab', { name: 'CRM' })
    expect(screen.getByRole('tab', { name: 'CRM' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'Sales' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Audit log' })).not.toBeInTheDocument()

    // HRMS permissions on an organization role grant nothing: the page points to the HRMS roles.
    fireEvent.click(screen.getByRole('tab', { name: 'HRMS' }))
    expect(screen.getByRole('tab', { name: 'HRMS' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('Manage biometric devices')).not.toBeInTheDocument()
    expect(screen.getByText('HRMS roles are set in Module access')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open HRMS roles' })).toHaveAttribute(
      'href',
      '/admin/module-access?module=hrms',
    )
    expect(screen.queryByRole('heading', { name: 'Sales' })).not.toBeInTheDocument()
  })
})
