import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { getProjectId, setProjects } from '../../shared/project/project'
import { bodyOf, mockApi } from '../../test/mockApi'

const NEW = {
  id: 'p-new',
  code: 'maple',
  name: 'Maple Residency',
  city: null,
  status: 'planning',
  address: null,
  rera_number: null,
  launch_date: null,
  possession_date: null,
  created_at: '2026-11-24T00:00:00Z',
  updated_at: '2026-11-24T00:00:00Z',
}

const SETUP = {
  project_id: 'p-new',
  complete: false,
  steps: [
    { id: 'project', label: 'Project details', required: true, done: true, detail: null },
    { id: 'structure', label: 'Towers', required: true, done: false, detail: 'No towers yet' },
    { id: 'units', label: 'Flats', required: true, done: false, detail: 'No flats yet' },
  ],
}

const signInWith = (permissions: string[]) =>
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Employee',
      organization: 'Acme',
      projects: 'All projects',
      permissions,
      modules: ['crm'],
      modulePermissions: { crm: permissions, hrms: [] },
    },
    'admin-token',
    900,
  )

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

/** A server whose list starts empty and gains the project once it is created. */
function backend() {
  let list: (typeof NEW)[] = []
  return mockApi({
    '/projects?limit=100&offset=0': () => ({
      body: { items: list, total: list.length, limit: 100, offset: 0 },
    }),
    '/projects': (init: RequestInit) => {
      if ((init.method ?? 'GET') !== 'POST') return { body: { items: list } }
      list = [{ ...NEW, ...(JSON.parse(String(init.body)) as object) }]
      return { status: 201, body: list[0] }
    },
    '/projects/p-new/structure': { body: { towers: [], unit_types: [], parking_areas: [] } },
    '/projects/p-new/setup': { body: SETUP },
  })
}

beforeEach(() => setProjects([]))

describe('First-time setup', () => {
  it('takes an administrator of a company with no project to the first-project form', async () => {
    signInWith(['roles:manage', 'inventory:manage', 'inventory:view'])
    backend()
    renderAt('/dashboard')
    expect(await screen.findByRole('heading', { name: 'Add your first project' })).toBeVisible()
    expect(window.location.pathname).toBe('/setup')
  })

  it('creates the project, selects it and moves on to towers and flats', async () => {
    signInWith(['roles:manage', 'inventory:manage', 'inventory:view'])
    const { calls } = backend()
    renderAt('/setup')
    await screen.findByRole('heading', { name: 'Add your first project' })

    fireEvent.change(screen.getByLabelText(/Project name/), {
      target: { value: 'Maple Residency' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }))

    expect(
      await screen.findByRole('button', { name: 'Create towers and flats' }),
    ).toBeInTheDocument()
    const post = calls.find((c) => c.url.endsWith('/projects') && c.init.method === 'POST')
    expect(bodyOf(post!)).toMatchObject({ name: 'Maple Residency' })
    expect(bodyOf(post!)).not.toHaveProperty('code')
    await waitFor(() => expect(getProjectId()).toBe('p-new'))
    expect(window.location.pathname).toBe('/setup')
  })

  it('lets the administrator skip to what is left, then open the dashboard', async () => {
    signInWith(['roles:manage', 'inventory:manage', 'inventory:view'])
    backend()
    renderAt('/setup')
    await screen.findByRole('heading', { name: 'Add your first project' })
    fireEvent.change(screen.getByLabelText(/Project name/), {
      target: { value: 'Maple Residency' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }))

    expect(await screen.findByText('No towers yet')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Go to the dashboard' }))
    await waitFor(() => expect(window.location.pathname).toBe('/crm/dashboard'))
  })

  it('tells everyone else that they are not a member of any project yet', async () => {
    signInWith(['inventory:view'])
    backend()
    renderAt('/dashboard')
    expect(await screen.findByRole('heading', { name: 'No project access yet' })).toBeVisible()
    expect(screen.getByText('Organization role')).toBeInTheDocument()
    expect(screen.getByText('HRMS access')).toBeInTheDocument()
    expect(screen.getAllByText('Not assigned')).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Create project' })).not.toBeInTheDocument()
  })

  it('explains active HRMS access and links to the HRMS workspace without project membership', async () => {
    startSession(
      {
        id: 'u2',
        name: 'Mahesh Rao',
        email: 'mahesh@acme.test',
        roleLabel: 'Viewer',
        organization: 'Acme',
        projects: 'Projects you are a member of',
        permissions: ['hrms:view'],
        modules: ['hrms'],
        modulePermissions: { crm: [], hrms: ['hrms:view'] },
        moduleRoleLabels: { hrms: 'HR Manager' },
      },
      'hr-token',
      900,
    )
    backend()
    renderAt('/setup')

    expect(await screen.findByRole('heading', { name: 'No project access yet' })).toBeVisible()
    expect(screen.getByText(/You have HRMS access as HR Manager/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open HRMS workspace' })).toHaveAttribute(
      'href',
      '/hrms/dashboard',
    )
    expect(screen.getAllByText('HR Manager')).toHaveLength(2)
  })
})
