import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { bodyOf, mockApi, type Call } from '../../../test/mockApi'
import type { GeneralInfo } from './foundationApi'
import { financialYears } from './generalOptions'

const MISSING = [
  'legal_name',
  'company',
  'project_type',
  'development_model',
  'country',
  'state',
  'district',
  'locality',
  'planned_start_date',
  'planned_completion_date',
  'measurement_system',
  'financial_year',
]

const INFO: GeneralInfo = {
  id: 'p1',
  project_number: 1,
  code: 'fernet',
  name: 'Fernet',
  status: 'planning',
  legal_name: null,
  company: null,
  business_unit: null,
  project_type: null,
  development_model: null,
  description: null,
  country: null,
  state: null,
  district: null,
  city: 'Hyderabad',
  locality: null,
  pin_code: null,
  latitude: null,
  longitude: null,
  address: 'Kokapet',
  planned_start_date: null,
  planned_completion_date: null,
  actual_start_date: null,
  measurement_system: null,
  financial_year: null,
  logo_version: null,
  cover_version: null,
  missing: MISSING,
  updated_at: '2026-12-01T00:00:00Z',
}

const LIST = {
  items: [
    {
      id: 'p1',
      code: 'fernet',
      name: 'Fernet',
      city: 'Hyderabad',
      status: 'planning',
      address: 'Kokapet',
      rera_number: null,
      launch_date: null,
      possession_date: null,
      created_at: '2026-11-01T00:00:00Z',
      updated_at: '2026-11-01T00:00:00Z',
    },
  ],
  total: 1,
  limit: 100,
  offset: 0,
}

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string, suffix: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith(suffix))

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

/** A server that keeps the page, so a save shows up in the next read. */
function backend(initial: GeneralInfo = INFO, extra: Record<string, unknown> = {}) {
  let info = { ...initial }
  return mockApi({
    '/projects?limit=100&offset=0': { body: LIST },
    '/projects/general-options': { body: { companies: ['Bonsai'], business_units: [] } },
    '/projects/p1/foundation-summary': {
      body: {
        general: { status: 'in_progress', missing: MISSING },
        land: { status: 'not_started' },
        legal: { status: 'not_started' },
        approvals: { status: 'not_started' },
      },
    },
    '/projects/p1/general': (init: RequestInit) => {
      if (method(init) === 'PATCH') {
        const changes = JSON.parse(String(init.body)) as Partial<GeneralInfo>
        info = { ...info, ...changes }
        info = { ...info, missing: info.missing.filter((f) => !info[f as keyof GeneralInfo]) }
      }
      return { body: info }
    },
    ...extra,
  } as Parameters<typeof mockApi>[0])
}

const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:image')
  URL.revokeObjectURL = vi.fn()
})

describe('Project foundation: General Information', () => {
  it('opens from the Projects list and shows the id, the page status and what is missing', async () => {
    signInWith(['roles:manage'])
    backend()
    renderAt('/admin/projects')
    fireEvent.click(await screen.findByRole('link', { name: 'Fernet' }))

    expect(await screen.findByRole('heading', { name: 'General Information' })).toBeInTheDocument()
    expect(screen.getByLabelText('Project ID')).toHaveValue('PRJ-0001')
    expect(screen.getByLabelText('Project code')).toHaveValue('fernet')
    expect(screen.getByLabelText(/Project name/)).toHaveValue('Fernet')
    expect(screen.getByLabelText(/^City/)).toHaveValue('Hyderabad')
    expect(screen.getByText('In progress', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText(/Still to fill in: Legal project name, Company/)).toBeInTheDocument()
    const nav = screen.getByRole('navigation', { name: 'Project foundation' })
    expect(within(nav).getByRole('link', { name: /General Information/ })).toBeInTheDocument()
    expect(within(nav).getByRole('img', { name: 'In progress' })).toBeInTheDocument()
  })

  it('shows the details in Settings without a way to change them, and links to where they are changed', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend({ ...INFO, logo_version: 1 })
    renderAt('/admin/projects/p1/general')
    await screen.findByLabelText(/Legal project name/)
    expect(screen.getByLabelText(/Project name/)).toHaveValue('Fernet')
    expect(screen.getByLabelText(/Project name/)).toBeDisabled()
    expect(screen.getByLabelText(/Legal project name/)).toBeDisabled()
    expect(screen.getByLabelText(/Project status/)).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Replace|Choose file|Remove/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Edit in Project setup' })).toHaveAttribute(
      'href',
      '/project-management/general',
    )
    expect(hits(calls, 'PATCH', '/projects/p1/general')).toHaveLength(0)
  })

  it('saves only what changed and turns Complete once nothing is missing', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend({ ...INFO, missing: ['financial_year'] })
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)

    save()
    expect(await screen.findByText('You have not changed anything.')).toBeInTheDocument()
    expect(hits(calls, 'PATCH', '/projects/p1/general')).toHaveLength(0)

    const year = financialYears(null)[4]
    fill(/Financial year/, year)
    fill(/Business unit/, '  Residential  ')
    save()
    expect(await screen.findByText('General information saved')).toBeInTheDocument()
    expect(bodyOf(hits(calls, 'PATCH', '/projects/p1/general')[0])).toEqual({
      business_unit: 'Residential',
      financial_year: year,
    })
    expect(await screen.findByText('Complete', { selector: 'span' })).toBeInTheDocument()
    expect(screen.queryByText(/Still to fill in/)).not.toBeInTheDocument()
  })

  it('sends a project type by its stored value and clears an emptied field with null', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend({ ...INFO, company: 'Bonsai', project_type: 'commercial' })
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)
    fill(/Project type/, 'Residential – Apartments')
    fill(/Company/, '')
    fill(/Development model/, 'Joint development')
    save()
    await screen.findByText('General information saved')
    expect(bodyOf(hits(calls, 'PATCH', '/projects/p1/general')[0])).toEqual({
      project_type: 'residential_apartments',
      company: null,
      development_model: 'joint_development',
    })
  })

  it('checks the name, the dates and the position before asking the server', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend()
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)
    fill(/Project name/, '  ')
    fill(/Planned start date/, '2027-06-01')
    fill(/Planned completion date/, '2027-01-01')
    fill(/Latitude/, '95')
    fill(/Longitude/, 'east')
    save()
    expect(await screen.findByText('Enter a project name.')).toBeInTheDocument()
    expect(
      screen.getByText('The completion date cannot be before the start date.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Latitude is a number between -90 and 90.')).toBeInTheDocument()
    expect(screen.getByText('Longitude is a number between -180 and 180.')).toBeInTheDocument()
    expect(hits(calls, 'PATCH', '/projects/p1/general')).toHaveLength(0)
  })

  it("shows the server's reason when a save is refused", async () => {
    signInWith(['roles:manage'])
    backend(INFO, {
      '/projects/p1/general': (init: RequestInit) =>
        method(init) === 'PATCH'
          ? {
              status: 422,
              body: {
                error: {
                  code: 'unprocessable',
                  message: 'The planned completion date cannot be before the planned start date.',
                  details: null,
                  request_id: 'r1',
                },
              },
            }
          : { body: INFO },
    })
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)
    fill(/Company/, 'Bonsai')
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The planned completion date cannot be before the planned start date.',
    )
  })

  it('is closed to people who do not manage projects, and asks the server nothing', async () => {
    signInWith(['audit:view'])
    const { calls } = backend()
    renderAt('/admin/projects/p1/general')
    expect(
      await screen.findByText(
        /Only the people who manage projects can open the project foundation/,
      ),
    ).toBeInTheDocument()
    expect(calls.some((c) => c.url.endsWith('/general'))).toBe(false)
  })

  it('does not link a project name for people who cannot manage projects', async () => {
    signInWith(['audit:view'])
    backend()
    renderAt('/admin/projects')
    await screen.findByText('Fernet')
    expect(screen.queryByRole('link', { name: 'Fernet' })).not.toBeInTheDocument()
  })

  it('uploads a logo, shows it, and removes it', async () => {
    signInWith(['roles:manage'])
    let logo: number | null = null
    const { calls } = backend(INFO, {
      '/projects/p1/media/logo': (init: RequestInit) => {
        if (method(init) === 'PUT') logo = 1
        if (method(init) === 'DELETE') logo = null
        return { body: { ...INFO, logo_version: logo } }
      },
      '/projects/p1/media/logo?v=1': { body: {} },
    })
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)
    expect(screen.getAllByText('No file chosen', { selector: 'span' })).toHaveLength(2)

    const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose project logo'), { target: { files: [file] } })
    expect(await screen.findByAltText('Project logo preview')).toBeInTheDocument()
    const put = hits(calls, 'PUT', '/projects/p1/media/logo')[0]
    expect(put.init.body).toBeInstanceOf(FormData)

    fireEvent.click(screen.getByRole('button', { name: /Remove/ }))
    await waitFor(() =>
      expect(screen.queryByAltText('Project logo preview')).not.toBeInTheDocument(),
    )
    expect(hits(calls, 'DELETE', '/projects/p1/media/logo')).toHaveLength(1)
  })

  it('refuses a file that is not a PNG or JPEG, or is too large, without uploading it', async () => {
    signInWith(['roles:manage'])
    const { calls } = backend()
    renderAt('/project-management/general')
    await screen.findByLabelText(/Legal project name/)
    const pdf = new File(['x'], 'plan.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Choose project logo'), { target: { files: [pdf] } })
    expect(await screen.findByText('Choose a PNG or JPEG image.')).toBeInTheDocument()

    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Choose project logo'), { target: { files: [big] } })
    expect(await screen.findByText('Keep the image to 2 MB or less.')).toBeInTheDocument()
    expect(hits(calls, 'PUT', '/projects/p1/media/logo')).toHaveLength(0)
  })
})

describe('financialYears', () => {
  it('starts the year in April and keeps a saved year that is out of range', () => {
    const years = financialYears('2010-11', new Date(2027, 1, 1))
    expect(years).toContain('2026-27')
    expect(years).not.toContain('2022-23') // three years back from 2026-27 is 2023-24
    expect(years).toContain('2023-24')
    expect(years).toContain('2010-11')
  })
})
