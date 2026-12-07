import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { getProjectId, useProjects } from '../../shared/project/project'
import type { ProjectDetail } from '../../shared/projects/projectsApi'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'

const project = (over: Partial<ProjectDetail>): ProjectDetail => ({
  id: 'p1',
  code: 'LAKE-VIEW',
  name: 'Lake View',
  city: 'Pune',
  status: 'active',
  address: null,
  rera_number: null,
  launch_date: '2026-01-15',
  possession_date: '2027-06-30',
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
  ...over,
})

const LAKE = project({})
const OLD = project({
  id: 'p2',
  code: 'OLD-HEIGHTS',
  name: 'Old Heights',
  city: 'Mumbai',
  status: 'archived',
  launch_date: null,
  possession_date: null,
})
const GREEN = project({
  id: 'p3',
  code: 'GREEN-PARK',
  name: 'Green Park',
  city: null,
  status: 'planning',
  launch_date: null,
  possession_date: null,
})

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string, suffix: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith(suffix))

/** A server that keeps the list, so a change shows up in the next read. */
function backend(initial: ProjectDetail[], extra: Record<string, unknown> = {}) {
  let list = [...initial]
  const page = () => ({ body: { items: list, total: list.length, limit: 100, offset: 0 } })
  const routes: Record<string, unknown> = {
    '/projects?limit=100&offset=0': () => page(),
    '/projects': (init: RequestInit) => {
      if (method(init) !== 'POST') return page()
      const created = project({
        id: 'p-new',
        code: 'MAPLE',
        launch_date: null,
        possession_date: null,
        city: null,
        status: 'planning',
        ...(JSON.parse(String(init.body)) as Partial<ProjectDetail>),
      })
      list = [...list, created]
      return { status: 201, body: created }
    },
  }
  for (const id of ['p1', 'p2', 'p3']) {
    routes[`/projects/${id}`] = (init: RequestInit) => {
      const changes = JSON.parse(String(init.body)) as Partial<ProjectDetail>
      list = list.map((p) => (p.id === id ? { ...p, ...changes } : p))
      return { body: list.find((p) => p.id === id) }
    }
  }
  return mockApi({ ...routes, ...extra } as Parameters<typeof mockApi>[0])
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

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement
const dialog = (name: string) => screen.getByRole('dialog', { name })

describe('Projects page', () => {
  it('lists the projects with code, city, status and dates, hiding archived ones', async () => {
    signInWith(['roles:manage'])
    backend([LAKE, OLD, GREEN])
    renderAt('/admin/projects')
    expect(await screen.findByText('Lake View')).toBeInTheDocument()
    const lake = within(rowOf('Lake View'))
    expect(lake.getByText('LAKE-VIEW')).toBeInTheDocument()
    expect(lake.getByText('Pune')).toBeInTheDocument()
    expect(lake.getByText('Active')).toBeInTheDocument()
    expect(lake.getByText('15 Jan 2026')).toBeInTheDocument()
    expect(lake.getByText('30 Jun 2027')).toBeInTheDocument()
    expect(within(rowOf('Green Park')).getByText('Planning')).toBeInTheDocument()
    expect(screen.queryByText('Old Heights')).not.toBeInTheDocument()
    expect(screen.getByText('2 projects (1 archived hidden)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    expect(within(rowOf('Old Heights')).getByText('Archived')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    expect(screen.queryByText('Old Heights')).not.toBeInTheDocument()
  })

  it('is a section of the admin portal for everyone who can open it', async () => {
    signInWith(['audit:view'])
    backend([LAKE])
    renderAt('/admin/projects')
    expect(await screen.findByText('Lake View')).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: /Projects/ })).toBeInTheDocument()
  })

  it('adds a project, shows it at once and updates the project switcher', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend([LAKE, OLD])
    const switcher = renderHook(() => useProjects())
    renderAt('/admin/projects')
    await screen.findByText('Lake View')

    fireEvent.click(screen.getByRole('button', { name: 'Add project' }))
    const form = within(dialog('Add project'))
    fireEvent.click(form.getByRole('button', { name: 'Add project' }))
    expect(form.getByText('Enter a project name.')).toBeInTheDocument()
    fireEvent.change(form.getByLabelText(/Project name/), { target: { value: 'Maple' } })
    fireEvent.click(form.getByRole('button', { name: 'Add project' }))

    expect(await screen.findByText('Maple was added.')).toBeInTheDocument()
    expect(bodyOf(hits(calls, 'POST', '/projects')[0])).toEqual({
      name: 'Maple',
      status: 'planning',
    })
    expect(await screen.findByText('MAPLE')).toBeInTheDocument()
    await waitFor(() =>
      expect(switcher.result.current.map((p) => p.name)).toEqual(['Lake View', 'Maple']),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the new project: selects it and goes to the dashboard', async () => {
    signInWith(['roles:manage'])
    backend([LAKE])
    renderAt('/admin/projects')
    await screen.findByText('Lake View')
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }))
    fireEvent.change(within(dialog('Add project')).getByLabelText(/Project name/), {
      target: { value: 'Maple' },
    })
    fireEvent.click(within(dialog('Add project')).getByRole('button', { name: 'Add project' }))
    await screen.findByText('Maple was added.')
    await waitFor(() => expect(getProjectId()).not.toBe(''))
    await screen.findByText('MAPLE')
    fireEvent.click(screen.getByRole('button', { name: 'Open project' }))
    expect(getProjectId()).toBe('p-new')
    expect(window.location.pathname).toBe('/crm/dashboard')
  })

  it('shows the reason inside the form when adding is refused', async () => {
    signInWith(['roles:manage'])
    backend([LAKE], {
      '/projects': (init: RequestInit) =>
        method(init) === 'POST'
          ? {
              status: 403,
              body: { error: { code: 'forbidden', message: 'Permission denied' } },
            }
          : { body: { items: [LAKE], total: 1, limit: 100, offset: 0 } },
    })
    renderAt('/admin/projects')
    await screen.findByText('Lake View')
    fireEvent.click(screen.getByRole('button', { name: 'Add project' }))
    const form = within(dialog('Add project'))
    fireEvent.change(form.getByLabelText(/Project name/), { target: { value: 'Maple' } })
    fireEvent.click(form.getByRole('button', { name: 'Add project' }))
    expect(await form.findByRole('alert')).toHaveTextContent(
      'Only the head of the organization can add or change projects.',
    )
    expect(screen.queryByText('Maple was added.')).not.toBeInTheDocument()
  })

  it('edits a project and sends only the changed fields', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend([LAKE, GREEN])
    renderAt('/admin/projects')
    await screen.findByText('Lake View')
    fireEvent.click(screen.getByRole('button', { name: 'Edit Green Park' }))
    const form = within(dialog('Edit project'))
    fireEvent.change(form.getByLabelText(/City/), { target: { value: 'Nashik' } })
    fireEvent.click(form.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Green Park saved')).toBeInTheDocument()
    expect(bodyOf(hits(calls, 'PATCH', '/projects/p3')[0])).toEqual({ city: 'Nashik' })
    expect(await within(rowOf('Green Park')).findByText('Nashik')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks before archiving, then archives and takes the project off the switcher', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend([LAKE, GREEN])
    const switcher = renderHook(() => useProjects())
    renderAt('/admin/projects')
    await screen.findByText('Lake View')

    fireEvent.click(screen.getByRole('button', { name: 'Archive Lake View' }))
    const confirm = within(dialog('Archive this project?'))
    expect(confirm.getByText(/disappear from the project switcher/)).toBeInTheDocument()
    expect(confirm.getByText(/keeps all its data/)).toBeInTheDocument()
    fireEvent.click(confirm.getByRole('button', { name: 'Cancel' }))
    expect(hits(calls, 'PATCH', '/projects/p1')).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Archive Lake View' }))
    fireEvent.click(
      within(dialog('Archive this project?')).getByRole('button', { name: 'Archive project' }),
    )
    expect(await screen.findByText('Lake View archived')).toBeInTheDocument()
    expect(bodyOf(hits(calls, 'PATCH', '/projects/p1')[0])).toEqual({ status: 'archived' })
    await waitFor(() => expect(screen.queryByText('Lake View', { selector: 'div' })).toBeNull())
    await waitFor(() => expect(switcher.result.current.map((p) => p.name)).toEqual(['Green Park']))
  })

  it('shows why archiving failed and keeps the confirmation open', async () => {
    signInWith(['roles:manage'])
    backend([LAKE], {
      '/projects/p1': {
        status: 403,
        body: { error: { code: 'forbidden', message: 'You may not change projects.' } },
      },
    })
    renderAt('/admin/projects')
    await screen.findByText('Lake View')
    fireEvent.click(screen.getByRole('button', { name: 'Archive Lake View' }))
    fireEvent.click(
      within(dialog('Archive this project?')).getByRole('button', { name: 'Archive project' }),
    )
    expect(await within(dialog('Archive this project?')).findByRole('alert')).toHaveTextContent(
      'You may not change projects.',
    )
  })

  it('restores an archived project and puts it back on the switcher', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend([LAKE, OLD])
    const switcher = renderHook(() => useProjects())
    renderAt('/admin/projects')
    await screen.findByText('Lake View')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    expect(screen.queryByRole('button', { name: 'Archive Old Heights' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Restore Old Heights' }))
    expect(await screen.findByText('Old Heights restored')).toBeInTheDocument()
    expect(bodyOf(hits(calls, 'PATCH', '/projects/p2')[0])).toEqual({ status: 'planning' })
    expect(await within(rowOf('Old Heights')).findByText('Planning')).toBeInTheDocument()
    await waitFor(() =>
      expect(switcher.result.current.map((p) => p.name)).toEqual(['Lake View', 'Old Heights']),
    )
  })

  it('is read-only without permission to manage roles', async () => {
    signInWith(['users:manage'])
    backend([LAKE, OLD])
    renderAt('/admin/projects')
    expect(await screen.findByText('Lake View')).toBeInTheDocument()
    expect(
      screen.getByText('Only the head of the organization can add or change projects.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add project/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Archive / })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    expect(screen.queryByRole('button', { name: /^Restore / })).not.toBeInTheDocument()
  })

  it('offers to add the first project when there are none', async () => {
    signInWith(['roles:manage'])
    backend([])
    renderAt('/admin/projects')
    expect(await screen.findByText('No projects yet')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Add project' })[1])
    expect(dialog('Add project')).toBeInTheDocument()
  })

  it('does not offer to add when there are none and the person cannot add', async () => {
    signInWith(['audit:view'])
    backend([])
    renderAt('/admin/projects')
    expect(await screen.findByText('No projects yet')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Add project' })).not.toBeInTheDocument()
  })

  it('says so when every project is archived', async () => {
    signInWith(['roles:manage'])
    backend([OLD])
    renderAt('/admin/projects')
    expect(await screen.findByText('No active projects')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show archived' }))
    expect(screen.getByText('Old Heights')).toBeInTheDocument()
  })

  it('filters between All, Active, and Inactive projects including ?status=active links', async () => {
    signInWith(['roles:manage'])
    backend([LAKE, GREEN, OLD])
    renderAt('/admin/projects?status=active')
    expect(await screen.findByText('Lake View')).toBeInTheDocument()
    expect(screen.queryByText('Green Park')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Active (1)' })).toHaveAttribute('aria-selected', 'true')

    fireEvent.click(screen.getByRole('tab', { name: 'Inactive (1)' }))
    expect(screen.getByText('Green Park')).toBeInTheDocument()
    expect(screen.queryByText('Lake View')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'All (2)' }))
    expect(screen.getByText('Lake View')).toBeInTheDocument()
    expect(screen.getByText('Green Park')).toBeInTheDocument()
  })

  it('says so when the projects cannot be loaded', async () => {
    signInWith(['roles:manage'])
    mockApi({
      '/projects?limit=100&offset=0': {
        status: 403,
        body: { error: { code: 'forbidden', message: 'Not allowed to see projects.' } },
      },
    })
    renderAt('/admin/projects')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the projects. Not allowed to see projects.',
    )
  })
})

describe('Settings in the account menu', () => {
  const openMenu = async () => {
    renderAt('/profile')
    fireEvent.click(await screen.findByRole('button', { name: 'Account menu' }))
    return within(screen.getByRole('menu', { name: 'Account' }))
  }

  it.each([['roles:manage'], ['users:manage'], ['users:invite'], ['audit:view']])(
    'is offered to someone who holds %s, and opens the admin portal',
    async (permission) => {
      signInWith(['dashboard:view', permission])
      mockApi({
        '/projects?limit=100&offset=0': { body: { items: [], total: 0, limit: 100, offset: 0 } },
      })
      const menu = await openMenu()
      fireEvent.click(menu.getByRole('button', { name: 'Settings' }))
      await waitFor(() => expect(window.location.pathname).toMatch(/^\/admin/))
    },
  )

  it('is not offered to a role with none of the administration permissions', async () => {
    signInWith(['dashboard:view', 'finance:view'])
    mockApi({
      '/projects?limit=100&offset=0': { body: { items: [], total: 0, limit: 100, offset: 0 } },
    })
    const menu = await openMenu()
    expect(menu.getByRole('button', { name: 'Profile' })).toBeInTheDocument()
    expect(menu.queryByRole('button', { name: 'Settings' })).not.toBeInTheDocument()
  })
})
