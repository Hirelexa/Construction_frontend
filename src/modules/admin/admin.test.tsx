import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession, type SessionUser } from '../../shared/auth/session'
import { accessCatalogue, adminUsers } from './users'
import { auditLog } from './audit'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'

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

/** Only the modules enabled for the company; here CRM and HRMS. */
const CATALOGUE = {
  modules: [
    {
      id: 'crm',
      label: 'CRM',
      roles: [
        {
          key: 'sales_manager',
          label: 'Sales manager',
          description: 'Runs the sales team.',
          permissions: ['sales:view', 'sales:assign'],
        },
        {
          key: 'sales_executive',
          label: 'Sales executive',
          description: 'Works their own leads.',
          permissions: ['sales:view', 'sales:edit', 'custom:thing'],
        },
      ],
    },
    {
      id: 'hrms',
      label: 'HRMS',
      roles: [
        {
          key: 'hr_manager',
          label: 'HR manager',
          description: 'Runs HR.',
          permissions: ['hrms:view', 'hrms:manage'],
        },
        {
          key: 'team_lead',
          label: 'Team Lead / Manager',
          description: 'Their own team only.',
          permissions: ['hrms:team', 'hrms:leave', 'hrms:shifts', 'hrms:performance'],
        },
        {
          key: 'finance',
          label: 'Finance',
          description: 'Approves pay runs.',
          permissions: ['hrms:view', 'hrms:payroll_approve'],
        },
        {
          key: 'employee',
          label: 'Employee',
          description: 'Own attendance and leave.',
          permissions: [],
        },
      ],
    },
  ],
}

const member = (over: Record<string, unknown>) => ({
  kind: 'user',
  is_org_admin: false,
  module_roles: {},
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
      is_org_admin: true,
      module_roles: { crm: 'sales_manager' },
      status: 'active',
    }),
    member({
      id: 'u2',
      name: 'Vic Viewer',
      email: 'vic@acme.test',
      module_roles: { crm: 'sales_executive', hrms: 'employee' },
      status: 'active',
    }),
    member({
      id: 'i1',
      kind: 'invitation',
      name: '',
      email: 'new@acme.test',
      module_roles: { hrms: 'employee' },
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

function api(extra: Record<string, unknown> = {}) {
  return mockApi({
    '/admin/access/catalogue': { body: CATALOGUE },
    '/admin/users?limit=100': { body: MEMBERS },
    '/admin/users/u2': { body: {} },
    '/admin/invitations': { status: 201, body: {} },
    '/admin/invitations/i1/resend': { body: {} },
    '/admin/invitations/i1': { status: 204 },
    '/admin/audit-log?limit=100': { body: AUDIT },
    ...extra,
  })
}

function renderAdmin(path = '/admin/users') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function signInWith(permissions: string[], extra: Partial<SessionUser> = {}) {
  startSession(
    {
      ...extra,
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

beforeEach(() => {
  signInWith(ALL)
  accessCatalogue.set({ modules: [] })
  adminUsers.set([])
  auditLog.set([])
})

describe('users and module access', () => {
  it('lists people and invitations with their role in each enabled module, outside the project shell', async () => {
    api()
    renderAdmin('/admin/users')
    expect(await screen.findByText('Ada Admin')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Users & access' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(screen.getByText('3 of 3 users')).toBeInTheDocument()
    expect(await screen.findByRole('columnheader', { name: 'CRM' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'HRMS' })).toBeInTheDocument()

    const ada = screen.getByText('Ada Admin').closest('tr') as HTMLElement
    expect(within(ada).getByText('Org admin')).toBeInTheDocument()
    expect(within(ada).getByText('Sales manager')).toBeInTheDocument()
    expect(within(ada).getByText('No access')).toBeInTheDocument()
    const vic = screen.getByText('Vic Viewer').closest('tr') as HTMLElement
    expect(within(vic).getByText('Sales executive')).toBeInTheDocument()
    expect(within(vic).getByText('Employee')).toBeInTheDocument()
    expect(within(vic).queryByText('Org admin')).not.toBeInTheDocument()
    expect(screen.getAllByText('Invited').length).toBeGreaterThan(0)
  })

  it('shows a column only for the modules enabled for the company', async () => {
    api({ '/admin/access/catalogue': { body: { modules: [CATALOGUE.modules[1]] } } })
    renderAdmin('/admin/users')
    expect(await screen.findByRole('columnheader', { name: 'HRMS' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'CRM' })).not.toBeInTheDocument()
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

  it('invites with one dropdown per enabled module and posts the chosen roles', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: /Invite person/ }))
    const dialog = screen.getByRole('dialog', { name: 'Invite a person' })
    const crm = within(dialog).getByLabelText('CRM role')
    expect(
      within(crm)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['No access', 'Sales manager', 'Sales executive'])
    expect(within(dialog).getByLabelText('HRMS role')).toHaveValue('No access')

    fireEvent.change(within(dialog).getByPlaceholderText('name@company.com'), {
      target: { value: 'Sam@Acme.test' },
    })
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'Sam' } })
    fireEvent.change(crm, { target: { value: 'Sales executive' } })
    // What the chosen role is for, and what it can do (friendly names where the app has them).
    expect(within(dialog).getByText('Works their own leads.')).toBeInTheDocument()
    const perms = within(dialog).getByRole('list', { name: 'Sales executive permissions' })
    expect(within(perms).getByText('Sales: View leads and bookings')).toBeInTheDocument()
    expect(within(perms).getByText('custom:thing')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByLabelText('Org admin'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send invitation' }))

    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toEqual({
      email: 'Sam@Acme.test',
      name: 'Sam',
      is_org_admin: true,
      module_roles: { crm: 'sales_executive' },
    })
  })

  it('names the team lead and finance HRMS permissions under the role dropdown', async () => {
    api()
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: /Invite person/ }))
    const dialog = screen.getByRole('dialog', { name: 'Invite a person' })
    const hrms = within(dialog).getByLabelText('HRMS role')

    fireEvent.change(hrms, { target: { value: 'Team Lead / Manager' } })
    const lead = within(dialog).getByRole('list', { name: 'Team Lead / Manager permissions' })
    expect(within(lead).getByText('HRMS: Own team only')).toBeInTheDocument()
    expect(within(lead).getByText('HRMS: Write appraisals')).toBeInTheDocument()

    fireEvent.change(hrms, { target: { value: 'Finance' } })
    const finance = within(dialog).getByRole('list', { name: 'Finance permissions' })
    expect(within(finance).getByText('HRMS: Approve and release pay runs')).toBeInTheDocument()
  })

  it('offers no dropdown for a module the company does not have', async () => {
    api({ '/admin/access/catalogue': { body: { modules: [CATALOGUE.modules[1]] } } })
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: /Invite person/ }))
    const dialog = screen.getByRole('dialog', { name: 'Invite a person' })
    expect(within(dialog).getByLabelText('HRMS role')).toBeInTheDocument()
    expect(within(dialog).queryByLabelText('CRM role')).not.toBeInTheDocument()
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

  it('edits a person: sends only what changed, null to take a module away', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Vic Viewer' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit Vic Viewer' })
    expect(within(dialog).getByLabelText('CRM role')).toHaveValue('Sales executive')
    expect(within(dialog).getByRole('button', { name: 'Save changes' })).toBeDisabled()
    fireEvent.change(within(dialog).getByLabelText('CRM role'), {
      target: { value: 'Sales manager' },
    })
    fireEvent.change(within(dialog).getByLabelText('HRMS role'), {
      target: { value: 'No access' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/users/u2')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'PATCH', '/admin/users/u2')[0])).toEqual({
      module_roles: { crm: 'sales_manager', hrms: null },
    })
  })

  it('suspends a person from the edit dialog', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Vic Viewer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }))
    await waitFor(() => expect(hits(calls, 'PATCH', '/admin/users/u2')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'PATCH', '/admin/users/u2')[0])).toEqual({ status: 'suspended' })
  })

  it('deletes a person only after confirming', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByRole('columnheader', { name: 'HRMS' })
    fireEvent.click(screen.getByRole('button', { name: 'Edit Vic Viewer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText(/This cannot be undone/)).toBeInTheDocument()
    expect(hits(calls, 'DELETE', '/admin/users/u2')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete user' }))
    await waitFor(() => expect(hits(calls, 'DELETE', '/admin/users/u2')).toHaveLength(1))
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
    fireEvent.click(screen.getByRole('button', { name: 'Edit Vic Viewer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }))
    expect(
      await screen.findByText('You cannot change your own role or status.'),
    ).toBeInTheDocument()
  })

  it('resends or revokes a pending invitation', async () => {
    const { calls } = api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    const pending = screen.getAllByText('new@acme.test')[0].closest('tr') as HTMLElement
    fireEvent.click(within(pending).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations/i1/resend')).toHaveLength(1))
    fireEvent.click(within(pending).getByRole('button', { name: 'Revoke' }))
    await waitFor(() => expect(hits(calls, 'DELETE', '/admin/invitations/i1')).toHaveLength(1))
  })
})

describe('audit log', () => {
  it('shows what the server recorded, newest first', async () => {
    api()
    renderAdmin('/admin/audit-log')
    expect(await screen.findByText('Updated role')).toBeInTheDocument()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('Viewer: +finance:record')).toBeInTheDocument()
  })

  it('filters by category and search', async () => {
    api()
    renderAdmin('/admin/audit-log')
    await screen.findByText('Updated role')
    fireEvent.click(screen.getByRole('button', { name: 'Security' }))
    expect(screen.queryByText('Updated role')).not.toBeInTheDocument()
    expect(screen.getByText('Failed sign-in')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search audit log'), { target: { value: 'zzz' } })
    expect(screen.getByText('No events match')).toBeInTheDocument()
  })

  it('can filter the Inventory and Marketing events', async () => {
    api()
    renderAdmin('/admin/audit-log')
    await screen.findByText('Updated role')
    fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
    expect(screen.getByText('Opened units for booking')).toBeInTheDocument()
    expect(screen.queryByText('Voided spend')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Marketing' }))
    expect(screen.getByText('Voided spend')).toBeInTheDocument()
    expect(screen.queryByText('Opened units for booking')).not.toBeInTheDocument()
  })

  it('can filter the Organization events', async () => {
    api()
    renderAdmin('/admin/audit-log')
    expect(await screen.findByText('Changed company logo')).toBeInTheDocument()
    expect(screen.getByText('5 of 5 events')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Organization' }))
    expect(screen.getByText('Changed company logo')).toBeInTheDocument()
    expect(screen.queryByText('Updated role')).not.toBeInTheDocument()
    expect(screen.getByText('1 of 1 events')).toBeInTheDocument()
    // The category shows as a badge on the event itself.
    const row = screen.getByText('Changed company logo').closest('tr') as HTMLElement
    expect(within(row).getByText('Organization')).toBeInTheDocument()
  })

  it('says so when the log cannot be loaded', async () => {
    api({ '/admin/audit-log?limit=100': { status: 500, body: {} } })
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
  })

  it('opens every section to an org admin, with no role editor', async () => {
    signInWith(['dashboard:view'], { isOrgAdmin: true })
    api()
    renderAdmin('/admin/users')
    await screen.findByText('Ada Admin')
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: /Users & access/ })).toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: /Audit log/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Site configuration/ })).not.toBeInTheDocument()
  })

  it('turns away someone with no administration permission', () => {
    signInWith(['dashboard:view'])
    renderAdmin('/admin/users')
    expect(screen.getByRole('heading', { name: /do not have access/ })).toBeInTheDocument()
  })

  it('shows the admin link on the profile only to administrators', () => {
    signInWith(['dashboard:view'])
    renderAdmin('/profile')
    expect(screen.queryByRole('link', { name: /Site configuration/ })).not.toBeInTheDocument()
  })
})
