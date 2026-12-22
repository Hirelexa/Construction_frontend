import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { bodyOf, mockApi, type Call } from '../../../test/mockApi'
import { siteConfig } from '../config'
import { adminUsers } from '../users'

const ORG_ROLE = (id: string, name: string, is_system = false) => ({
  id,
  name,
  description: '',
  is_system,
  permissions: ['dashboard:view'],
  user_count: 1,
})
const ROLES = [ORG_ROLE('r-admin', 'Administrator', true), ORG_ROLE('r-viewer', 'Viewer')]

const MEMBERS = {
  items: [
    {
      kind: 'user',
      id: 'u2',
      name: 'Vic Viewer',
      email: 'vic@acme.test',
      role_id: 'r-viewer',
      role_name: 'Viewer',
      status: 'active',
      last_login_at: null,
      expires_at: null,
    },
    {
      kind: 'user',
      id: 'u3',
      name: 'Dee Dev',
      email: 'dee@acme.test',
      role_id: 'r-viewer',
      role_name: 'Viewer',
      status: 'active',
      last_login_at: null,
      expires_at: null,
    },
  ],
  total: 2,
  limit: 100,
  offset: 0,
}

const CRM_ROLES = [
  { id: 'cr-admin', name: 'Administrator', description: '', permissions: ['sales:view'] },
  { id: 'cr-viewer', name: 'Viewer', description: '', permissions: ['sales:view'] },
]
const HRMS_ROLES = [
  { id: 'hr-admin', name: 'Administrator', description: '', permissions: ['hrms:view'] },
  { id: 'hr-viewer', name: 'Viewer', description: '', permissions: ['hrms:view'] },
]
const PROJECT_ROLES = [
  { id: 'pr-lead', name: 'Project manager', description: '', permissions: [] },
  { id: 'pr-viewer', name: 'Viewer', description: '', permissions: [] },
]
const PROJECTS = {
  items: [
    { id: 'p1', code: 'CED', name: 'Cedar', city: 'Pune', status: 'active' },
    { id: 'p2', code: 'OAK', name: 'Oak', city: null, status: 'planning' },
  ],
  total: 2,
  limit: 100,
  offset: 0,
}
const CRM_MEMBERS = [
  {
    user_id: 'u2',
    name: 'Vic Viewer',
    email: 'vic@acme.test',
    role_id: 'cr-viewer',
    role_name: 'Viewer',
    status: 'active',
  },
]

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string, suffix: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith(suffix))

function api(extra: Record<string, unknown> = {}) {
  return mockApi({
    '/admin/roles': { body: ROLES },
    '/admin/users?limit=20&offset=0': { body: MEMBERS },
    '/admin/invitations': { status: 201, body: {} },
    '/admin/module-roles?module_id=crm': { body: CRM_ROLES },
    '/admin/module-roles?module_id=hrms': { body: HRMS_ROLES },
    '/projects?limit=20&offset=0': { body: PROJECTS },
    '/admin/projects/p1/roles': { body: PROJECT_ROLES },
    '/admin/projects/p2/roles': { body: PROJECT_ROLES },
    ...extra,
  } as Parameters<typeof mockApi>[0])
}

function renderAt(path: string) {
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
      projects: 'Projects you are a member of',
      permissions,
    },
    'admin-token',
    900,
  )
}

beforeEach(() => {
  signInWith(['users:manage', 'users:invite', 'roles:manage'])
  siteConfig.set({ roles: [] })
  adminUsers.set([])
})

describe('invitations to a module or a project', () => {
  async function openInvite() {
    renderAt('/admin/users')
    fireEvent.click(await screen.findByRole('button', { name: /Invite person/ }))
    await screen.findByRole('dialog')
    fireEvent.change(screen.getByPlaceholderText('name@company.com'), {
      target: { value: 'new@acme.test' },
    })
  }

  it('still invites to the organization with an organization role', async () => {
    const { calls } = api()
    await openInvite()
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for the invitation' }), {
      target: { value: 'Administrator' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toEqual({
      email: 'new@acme.test',
      role_id: 'r-admin',
    })
  })

  it('invites to one module with that module’s role', async () => {
    const { calls } = api()
    await openInvite()
    fireEvent.click(screen.getByRole('button', { name: 'Module' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Module for the invitation' }), {
      target: { value: 'HRMS' },
    })
    await waitFor(() =>
      expect(
        within(screen.getByRole('combobox', { name: 'Role for the invitation' })).getAllByRole(
          'option',
        ),
      ).toHaveLength(2),
    )
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for the invitation' }), {
      target: { value: 'Administrator' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toEqual({
      email: 'new@acme.test',
      target_type: 'module',
      target_module_id: 'hrms',
      module_role_id: 'hr-admin',
    })
  })

  it('asks which contractor an HRMS Contractor-role invitee acts for, and sends it', async () => {
    const { calls } = api({
      '/admin/module-roles?module_id=hrms': {
        body: [
          ...HRMS_ROLES,
          { id: 'hr-contractor', name: 'Contractor', description: '', permissions: [] },
        ],
      },
      '/hrms/labour/contractors?status=active&limit=20&offset=0': {
        body: {
          items: [
            { id: 'c1', name: 'Apex Labour' },
            { id: 'c2', name: 'Birla Works' },
          ],
          total: 2,
          limit: 100,
          offset: 0,
        },
      },
    })
    await openInvite()
    fireEvent.click(screen.getByRole('button', { name: 'Module' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Module for the invitation' }), {
      target: { value: 'HRMS' },
    })
    await waitFor(() =>
      expect(
        within(screen.getByRole('combobox', { name: 'Role for the invitation' })).getAllByRole(
          'option',
        ),
      ).toHaveLength(3),
    )
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for the invitation' }), {
      target: { value: 'Contractor' },
    })
    const pick = await screen.findByRole('combobox', { name: 'Contractor the person acts for' })
    fireEvent.change(pick, { target: { value: 'Birla Works' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toEqual({
      email: 'new@acme.test',
      target_type: 'module',
      target_module_id: 'hrms',
      module_role_id: 'hr-contractor',
      contractor_id: 'c2',
    })
  })

  it('invites to one project with that project’s role', async () => {
    const { calls } = api()
    await openInvite()
    fireEvent.click(screen.getByRole('button', { name: 'Project' }))
    await screen.findByRole('option', { name: 'Oak' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Project for the invitation' }), {
      target: { value: 'Oak' },
    })
    await waitFor(() =>
      expect(hits(calls, 'GET', '/admin/projects/p2/roles').length).toBeGreaterThan(0),
    )
    fireEvent.change(await screen.findByRole('combobox', { name: 'Role for the invitation' }), {
      target: { value: 'Project manager' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }))
    await waitFor(() => expect(hits(calls, 'POST', '/admin/invitations')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'POST', '/admin/invitations')[0])).toEqual({
      email: 'new@acme.test',
      target_type: 'project',
      target_project_id: 'p2',
      project_role_id: 'pr-lead',
    })
  })

  it('cannot be sent while the module has no roles to pick', async () => {
    api({ '/admin/module-roles?module_id=crm': { body: [] } })
    await openInvite()
    fireEvent.click(screen.getByRole('button', { name: 'Module' }))
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Send invitation' })).toBeDisabled(),
    )
  })
})

describe('module access', () => {
  const MODULE_MEMBERS = '/admin/modules/crm/members?limit=20&offset=0'

  it('changes a role on the server only after the admin confirms it', async () => {
    const { calls } = api({
      [MODULE_MEMBERS]: { body: CRM_MEMBERS },
      '/admin/modules/crm/members/u2': { body: {} },
    })
    renderAt('/admin/module-access')
    expect(await screen.findByText('Vic Viewer')).toBeInTheDocument()
    const pick = () =>
      fireEvent.change(screen.getByRole('combobox', { name: 'Role of Vic Viewer in CRM' }), {
        target: { value: 'Administrator' },
      })

    // Picking a role only asks; cancelling sends nothing and keeps the old role.
    pick()
    const dialog = await screen.findByRole('dialog', { name: 'Change role?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Change role?' })).toBeNull()
    expect(hits(calls, 'PUT', '/admin/modules/crm/members/u2')).toHaveLength(0)
    expect(screen.getByRole('combobox', { name: 'Role of Vic Viewer in CRM' })).not.toHaveValue(
      'Administrator',
    )

    pick()
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: 'Change role?' })).getByRole('button', {
        name: 'Change role',
      }),
    )
    await waitFor(() => expect(hits(calls, 'PUT', '/admin/modules/crm/members/u2')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'PUT', '/admin/modules/crm/members/u2')[0])).toEqual({
      role_id: 'cr-admin',
    })
    expect(await screen.findByText('Vic Viewer is now Administrator')).toBeInTheDocument()
  })

  it('removes access and pauses it', async () => {
    const { calls } = api({
      [MODULE_MEMBERS]: { body: CRM_MEMBERS },
      '/admin/modules/crm/members/u2': { body: {}, status: 200 },
    })
    renderAt('/admin/module-access')
    await screen.findByText('Vic Viewer')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    await waitFor(() =>
      expect(hits(calls, 'PATCH', '/admin/modules/crm/members/u2')).toHaveLength(1),
    )
    expect(bodyOf(hits(calls, 'PATCH', '/admin/modules/crm/members/u2')[0])).toEqual({
      status: 'suspended',
    })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Vic Viewer from CRM' }))
    await waitFor(() =>
      expect(hits(calls, 'DELETE', '/admin/modules/crm/members/u2')).toHaveLength(1),
    )
  })

  it('gives an organization member access to the module', async () => {
    const { calls } = api({
      [MODULE_MEMBERS]: { body: CRM_MEMBERS },
      '/admin/modules/crm/members/u3': { body: {} },
    })
    renderAt('/admin/module-access')
    await screen.findByText('Vic Viewer')
    const person = await screen.findByRole('combobox', { name: 'Person to add to CRM' })
    // Vic already has access, so only Dee is offered.
    await waitFor(() => expect(within(person).queryByText(/Vic Viewer/)).not.toBeInTheDocument())
    fireEvent.change(person, { target: { value: 'Dee Dev (dee@acme.test)' } })
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for the new CRM member' }), {
      target: { value: 'Administrator' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Give access' }))
    await waitFor(() => expect(hits(calls, 'PUT', '/admin/modules/crm/members/u3')).toHaveLength(1))
    expect(bodyOf(hits(calls, 'PUT', '/admin/modules/crm/members/u3')[0])).toEqual({
      role_id: 'cr-admin',
    })
  })

  it('shows the other module’s people on its own tab', async () => {
    api({
      [MODULE_MEMBERS]: { body: CRM_MEMBERS },
      '/admin/modules/hrms/members?limit=20&offset=0': {
        body: {
          items: [{ ...CRM_MEMBERS[0], user_id: 'u3', name: 'Dee Dev', role_id: 'hr-viewer' }],
        },
      },
    })
    renderAt('/admin/module-access')
    await screen.findByText('Vic Viewer')
    fireEvent.click(screen.getByRole('tab', { name: 'HRMS' }))
    expect(await screen.findByText('Dee Dev')).toBeInTheDocument()
    expect(screen.queryByText('Vic Viewer')).not.toBeInTheDocument()
  })

  it('shows a member with no role yet as unassigned', async () => {
    api({
      [MODULE_MEMBERS]: {
        body: { items: [{ ...CRM_MEMBERS[0], role_id: null, role_name: 'Unassigned' }], total: 1 },
      },
    })
    renderAt('/admin/module-access')
    await screen.findByText('Vic Viewer')
    expect(screen.getByRole('combobox', { name: 'Role of Vic Viewer in CRM' })).toHaveValue(
      'Unassigned',
    )
  })

  it('opens on the module a link names (?module=hrms), with its roles', async () => {
    api({ '/admin/modules/hrms/members?limit=20&offset=0': { body: { items: [], total: 0 } } })
    renderAt('/admin/module-access?module=hrms')
    expect(await screen.findByRole('button', { name: /Invite to HRMS/ })).toBeInTheDocument()
    expect(await screen.findByText('Nobody has access to HRMS yet')).toBeInTheDocument()
  })

  it('pages module members using the server total and offset', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      ...CRM_MEMBERS[0],
      user_id: `member-${index + 1}`,
      name: `Member ${index + 1}`,
      email: `member-${index + 1}@acme.test`,
    }))
    const { calls } = api({
      '/admin/modules/crm/members?limit=20&offset=0': {
        body: { items: firstPage, total: 21, limit: 20, offset: 0 },
      },
      '/admin/modules/crm/members?limit=20&offset=20': {
        body: {
          items: [{ ...CRM_MEMBERS[0], user_id: 'member-21', name: 'Member 21' }],
          total: 21,
          limit: 20,
          offset: 20,
        },
      },
    })
    renderAt('/admin/module-access')
    expect(await screen.findByText('Member 1')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 20 of 21 results')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Member 21')).toBeInTheDocument()
    expect(screen.queryByText('Member 1')).not.toBeInTheDocument()
    expect(
      calls.some((call) => call.url.endsWith('/admin/modules/crm/members?limit=20&offset=20')),
    ).toBe(true)
  })

  it('says the server cannot list members yet instead of failing quietly', async () => {
    api({
      [MODULE_MEMBERS]: {
        status: 404,
        body: { error: { code: 'not_found', message: 'Not found', details: null } },
      },
    })
    renderAt('/admin/module-access')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The server does not list who has access to CRM yet.',
    )
  })

  it('is read only for someone who can invite but not manage', async () => {
    signInWith(['users:invite'])
    api({ [MODULE_MEMBERS]: { body: CRM_MEMBERS } })
    renderAt('/admin/module-access')
    await screen.findByText('Vic Viewer')
    expect(screen.getByRole('combobox', { name: 'Role of Vic Viewer in CRM' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give access' })).not.toBeInTheDocument()
  })
})

describe('project members', () => {
  it('pages members for the selected project', async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) => ({
      ...CRM_MEMBERS[0],
      user_id: `project-member-${index + 1}`,
      name: `Project member ${index + 1}`,
      email: `project-member-${index + 1}@acme.test`,
      role_id: 'pr-viewer',
    }))
    const { calls } = api({
      '/admin/projects/p1/members?limit=20&offset=0': {
        body: { items: firstPage, total: 21, limit: 20, offset: 0 },
      },
      '/admin/projects/p1/members?limit=20&offset=20': {
        body: {
          items: [
            {
              ...CRM_MEMBERS[0],
              user_id: 'project-member-21',
              name: 'Project member 21',
              role_id: 'pr-viewer',
            },
          ],
          total: 21,
          limit: 20,
          offset: 20,
        },
      },
    })
    renderAt('/admin/project-members')
    expect(await screen.findByText('Project member 1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Project member 21')).toBeInTheDocument()
    expect(
      calls.some((call) => call.url.endsWith('/admin/projects/p1/members?limit=20&offset=20')),
    ).toBe(true)
  })

  it('lists the members of the chosen project and moves between projects', async () => {
    const { calls } = api({
      '/admin/projects/p1/members?limit=20&offset=0': {
        body: [{ ...CRM_MEMBERS[0], role_id: 'pr-viewer' }],
      },
      '/admin/projects/p2/members?limit=20&offset=0': {
        body: [{ ...CRM_MEMBERS[0], user_id: 'u3', name: 'Dee Dev', role_id: 'pr-lead' }],
      },
      '/admin/projects/p2/members/u3': { body: {} },
    })
    renderAt('/admin/project-members')
    expect(await screen.findByText('Vic Viewer')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Project' }), {
      target: { value: 'Oak' },
    })
    expect(await screen.findByText('Dee Dev')).toBeInTheDocument()
    expect(screen.queryByText('Vic Viewer')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Remove Dee Dev from Oak' }))
    await waitFor(() =>
      expect(hits(calls, 'DELETE', '/admin/projects/p2/members/u3')).toHaveLength(1),
    )
  })

  it('opens the invitation already aimed at the chosen project', async () => {
    api({ '/admin/projects/p1/members?limit=20&offset=0': { body: [] } })
    renderAt('/admin/project-members')
    fireEvent.click(await screen.findByRole('button', { name: /Invite to Cedar/ }))
    expect(await screen.findByRole('combobox', { name: 'Project for the invitation' })).toHaveValue(
      'Cedar',
    )
  })
})

describe('roles and pending invitations', () => {
  it('shows the roles a module can give, with what each can do', async () => {
    api({ '/admin/modules/crm/members?limit=20&offset=0': { body: CRM_MEMBERS } })
    renderAt('/admin/module-access')
    const roles = await screen.findByRole('list', { name: 'Roles in CRM' })
    expect(within(roles).getAllByRole('listitem')).toHaveLength(2)
    expect(within(roles).getAllByText('1 permission')).toHaveLength(2)
  })

  it('names what an invitation to one module or project is for', async () => {
    api({
      '/admin/users?limit=20&offset=0': {
        body: {
          ...MEMBERS,
          items: [
            ...MEMBERS.items,
            {
              kind: 'invitation',
              id: 'i7',
              name: '',
              email: 'hr@acme.test',
              role_id: null,
              role_name: 'hrms',
              status: 'invited',
              last_login_at: null,
              expires_at: '2026-12-12T00:00:00Z',
            },
            {
              kind: 'invitation',
              id: 'i8',
              name: '',
              email: 'site@acme.test',
              role_id: null,
              role_name: 'project',
              status: 'invited',
              last_login_at: null,
              expires_at: '2026-12-12T00:00:00Z',
            },
          ],
        },
      },
    })
    renderAt('/admin/users')
    expect(await screen.findByText('HRMS access only')).toBeInTheDocument()
    expect(screen.getByText('One project only')).toBeInTheDocument()
    expect(screen.queryByRole('combobox', { name: 'Role for hr@acme.test' })).toBeNull()
  })

  it('reads the target of an invitation when the server sends it', async () => {
    api({
      '/admin/users?limit=20&offset=0': {
        body: {
          ...MEMBERS,
          items: [
            {
              kind: 'invitation',
              id: 'i9',
              name: '',
              email: 'crm@acme.test',
              role_id: 'r-viewer',
              role_name: 'Viewer',
              target_type: 'module',
              target_module_id: 'crm',
              status: 'invited',
              last_login_at: null,
              expires_at: '2026-12-12T00:00:00Z',
            },
          ],
        },
      },
    })
    renderAt('/admin/users')
    expect(await screen.findByText('CRM access only')).toBeInTheDocument()
  })
})
