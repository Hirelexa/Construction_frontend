import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { bodyOf, mockApi, type Call } from '../../test/mockApi'
import {
  createProject,
  loadAllProjects,
  updateProject,
  type ProjectDetail,
} from '../../shared/projects/projectsApi'
import ProjectForm from './ProjectForm'

const PROJECT: ProjectDetail = {
  id: 'p1',
  code: 'LAKE-VIEW',
  name: 'Lake View',
  city: 'Pune',
  status: 'active',
  address: null,
  rera_number: null,
  launch_date: '2026-01-15',
  possession_date: null,
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-01T00:00:00Z',
}

const sentTo = (calls: Call[], verb: string, suffix: string) =>
  calls.filter((c) => (c.init.method ?? 'GET') === verb && c.url.endsWith(suffix))

const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('projectsApi', () => {
  it('reads every page of projects', async () => {
    const many = (from: number, n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...PROJECT, id: `p${from + i}` }))
    const { calls } = mockApi({
      '/projects?limit=100&offset=0': {
        body: { items: many(0, 100), total: 101, limit: 100, offset: 0 },
      },
      '/projects?limit=100&offset=100': {
        body: { items: many(100, 1), total: 101, limit: 100, offset: 100 },
      },
    })
    const all = await loadAllProjects()
    expect(all).toHaveLength(101)
    expect(calls).toHaveLength(2)
  })

  it('trims text and sends an empty nullable field as null, never a code', async () => {
    const { calls } = mockApi({
      '/projects/p1': { body: PROJECT },
      '/projects': { status: 201, body: PROJECT },
    })
    await updateProject('p1', {
      name: '  Lake View 2 ',
      city: '',
      launch_date: '',
      address: ' Road 1 ',
    })
    expect(bodyOf(sentTo(calls, 'PATCH', '/projects/p1')[0])).toEqual({
      name: 'Lake View 2',
      city: null,
      launch_date: null,
      address: 'Road 1',
    })
    await createProject({ name: 'New one', status: 'planning' })
    expect(bodyOf(sentTo(calls, 'POST', '/projects')[0])).toEqual({
      name: 'New one',
      status: 'planning',
    })
  })
})

describe('ProjectForm', () => {
  it('adds a project and sends exactly what was filled in, without a code', async () => {
    const { calls } = mockApi({ '/projects': { status: 201, body: PROJECT } })
    const onSaved = vi.fn()
    render(<ProjectForm onSaved={onSaved} />)
    expect(screen.queryByLabelText(/code/i)).not.toBeInTheDocument()
    fill(/Project name/, ' Lake View ')
    fill(/City/, 'Pune')
    fill(/Status/, 'Active')
    fill(/Address/, '12 Lake Road')
    fill(/RERA/, 'P52100012345')
    fill(/Launch date/, '2026-01-15')
    fill(/Possession date/, '2027-06-30')
    submit('Add project')
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PROJECT))
    expect(bodyOf(sentTo(calls, 'POST', '/projects')[0])).toEqual({
      name: 'Lake View',
      status: 'active',
      city: 'Pune',
      address: '12 Lake Road',
      rera_number: 'P52100012345',
      launch_date: '2026-01-15',
      possession_date: '2027-06-30',
    })
  })

  it('leaves out what was not filled in, and starts as Planning', async () => {
    const { calls } = mockApi({ '/projects': { status: 201, body: PROJECT } })
    render(<ProjectForm onSaved={vi.fn()} />)
    fill(/Project name/, 'Maple')
    submit('Add project')
    await waitFor(() => expect(sentTo(calls, 'POST', '/projects')).toHaveLength(1))
    expect(bodyOf(sentTo(calls, 'POST', '/projects')[0])).toEqual({
      name: 'Maple',
      status: 'planning',
    })
  })

  it('offers no Archived status and uses the given button label', () => {
    render(<ProjectForm submitLabel="Create and continue" onSaved={vi.fn()} />)
    const options = Array.from(screen.getByLabelText(/Status/).querySelectorAll('option')).map(
      (o) => o.textContent,
    )
    expect(options).toEqual(['Planning', 'Active', 'Completed'])
    expect(screen.getByRole('button', { name: 'Create and continue' })).toBeInTheDocument()
  })

  it('asks for a name and a sensible date order before sending anything', () => {
    const { calls } = mockApi()
    render(<ProjectForm onSaved={vi.fn()} />)
    submit('Add project')
    expect(screen.getByText('Enter a project name.')).toBeInTheDocument()
    fill(/Project name/, 'Maple')
    fill(/Launch date/, '2026-06-01')
    fill(/Possession date/, '2026-05-31')
    submit('Add project')
    expect(
      screen.getByText('The possession date cannot be before the launch date.'),
    ).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('edits and sends only the fields that changed, clearing one with null', async () => {
    const { calls } = mockApi({ '/projects/p1': { body: { ...PROJECT, name: 'Lake View 2' } } })
    const onSaved = vi.fn()
    render(<ProjectForm initial={PROJECT} onSaved={onSaved} />)
    expect(screen.getByLabelText(/Project name/)).toHaveValue('Lake View')
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument()
    fill(/Project name/, 'Lake View 2')
    fill(/City/, '')
    submit('Save changes')
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(bodyOf(sentTo(calls, 'PATCH', '/projects/p1')[0])).toEqual({
      name: 'Lake View 2',
      city: null,
    })
  })

  it('says so when nothing changed and sends nothing', () => {
    const { calls } = mockApi()
    render(<ProjectForm initial={PROJECT} onSaved={vi.fn()} />)
    submit('Save changes')
    expect(screen.getByRole('alert')).toHaveTextContent('You have not changed anything.')
    expect(calls).toHaveLength(0)
  })

  it('does not show a status for an archived project', () => {
    render(<ProjectForm initial={{ ...PROJECT, status: 'archived' }} onSaved={vi.fn()} />)
    expect(screen.queryByLabelText(/Status/)).not.toBeInTheDocument()
  })

  it('shows the server reason for a taken code (409)', async () => {
    mockApi({
      '/projects': {
        status: 409,
        body: { error: { code: 'conflict', message: 'A project with this code already exists.' } },
      },
    })
    const onSaved = vi.fn()
    render(<ProjectForm onSaved={onSaved} />)
    fill(/Project name/, 'Maple')
    submit('Add project')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A project with this code already exists.',
    )
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Add project' })).toBeEnabled()
  })

  it('lists the details of a validation error (422)', async () => {
    mockApi({
      '/projects/p1': {
        status: 422,
        body: {
          error: {
            code: 'validation_error',
            message: 'Invalid request',
            details: [{ message: 'RERA number is too long' }, { message: 'Address is too long' }],
          },
        },
      },
    })
    render(<ProjectForm initial={PROJECT} onSaved={vi.fn()} />)
    fill(/Project name/, 'Other')
    submit('Save changes')
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('RERA number is too long')
    expect(alert).toHaveTextContent('Address is too long')
  })

  it('explains who may add projects when the server says 403', async () => {
    mockApi({
      '/projects': {
        status: 403,
        body: { error: { code: 'forbidden', message: 'Permission denied' } },
      },
    })
    render(<ProjectForm onSaved={vi.fn()} />)
    fill(/Project name/, 'Maple')
    submit('Add project')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only the head of the organization can add or change projects.',
    )
  })

  it('calls onCancel', () => {
    const onCancel = vi.fn()
    render(<ProjectForm onSaved={vi.fn()} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
