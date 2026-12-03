import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { apiError, mockApi, type Call } from '../../test/mockApi'

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith('/organization/logo'))

function signInWith(permissions: string[], logoVersion: number | null = null) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Administrator',
      organization: 'Acme Builders',
      logoVersion,
      projects: 'All projects',
      permissions,
    },
    'admin-token',
    900,
  )
}

function renderCompany(path = '/admin/organization') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const png = (name = 'logo.png', bytes = 2048, type = 'image/png') =>
  new File([new Uint8Array(bytes)], name, { type })
const choose = (file: File) =>
  fireEvent.change(screen.getByTestId('file-input'), { target: { files: [file] } })
const MB = 1024 * 1024

let urls = 0
beforeEach(() => {
  urls = 0
  Object.assign(URL, {
    createObjectURL: vi.fn(() => `blob:company-${(urls += 1)}`),
    revokeObjectURL: vi.fn(),
  })
})

describe('Organization page', () => {
  it('still opens from the old Company address', () => {
    signInWith(['roles:manage'])
    mockApi()
    renderCompany('/admin/company')
    expect(window.location.pathname).toBe('/admin/organization')
    expect(screen.getByRole('heading', { name: 'Organization' })).toBeInTheDocument()
  })

  it('is in the admin navigation and says there is no logo yet', async () => {
    signInWith(['roles:manage'])
    const { calls } = mockApi()
    renderCompany()
    const nav = screen.getByRole('navigation', { name: 'Admin sections' })
    expect(within(nav).getByRole('link', { name: /Organization/ })).toHaveAttribute(
      'href',
      '/admin/organization',
    )
    expect(within(nav).queryByRole('link', { name: /Company/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Organization' })).toBeInTheDocument()
    expect(screen.getByText('Organization name')).toBeInTheDocument()
    expect(screen.getByLabelText('Organization name')).toHaveValue('Acme Builders')
    expect(screen.getByRole('button', { name: 'Save name' })).toBeDisabled()
    expect(screen.getByText('No logo yet')).toBeInTheDocument()
    expect(
      screen.getByText(/PNG or JPEG, up to 2 MB, at least 16 and at most 4000 pixels/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument()
    expect(screen.getByTestId('file-input')).toHaveAttribute('accept', 'image/png,image/jpeg')
    expect(calls).toHaveLength(0)
  })

  it('shows the current logo and offers Replace and Remove', async () => {
    signInWith(['roles:manage'], 3)
    mockApi({ '/organization/logo?v=3': { body: {} } })
    renderCompany()
    expect(await screen.findByRole('img', { name: 'Acme Builders logo' })).toHaveAttribute(
      'src',
      'blob:company-1',
    )
    expect(screen.queryByText('No logo yet')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Replace logo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove logo' })).toBeInTheDocument()
  })

  it('uploads the file as multipart and updates the header at once', async () => {
    signInWith(['roles:manage'])
    const { calls } = mockApi({
      '/organization/logo': () => ({ body: { logo_version: 5 } }),
      '/organization/logo?v=5': { body: {} },
    })
    renderCompany()
    const file = png()
    choose(file)
    expect(screen.getByText(/Selected: logo\.png/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Upload logo' }))

    expect(await screen.findByText('Logo uploaded')).toBeInTheDocument()
    const put = hits(calls, 'PUT')
    expect(put).toHaveLength(1)
    const body = put[0].init.body
    expect(body).toBeInstanceOf(FormData)
    expect((body as FormData).get('file')).toBe(file)
    expect(put[0].init.headers).toMatchObject({ Authorization: 'Bearer admin-token' })
    expect(put[0].init.headers).not.toHaveProperty('Content-Type') // the browser adds the boundary

    // The header shows the new logo straight away, from the version in the response.
    const header = await screen.findByRole('img', { name: 'Acme Builders' })
    expect(header).toHaveAttribute('src', 'blob:company-1')
    expect(calls.filter((c) => c.url.endsWith('/organization/logo?v=5'))).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Replace logo' })).toBeInTheDocument()
    expect(screen.queryByText(/Selected:/)).not.toBeInTheDocument()
  })

  it('refuses a file over 2 MB without sending anything', () => {
    signInWith(['roles:manage'])
    const { calls } = mockApi()
    renderCompany()
    choose(png('big.png', 2 * MB + 1))
    expect(screen.getByRole('alert')).toHaveTextContent('larger than 2 MB')
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeDisabled()
    expect(calls).toHaveLength(0)
  })

  it('accepts a file of exactly 2 MB', () => {
    signInWith(['roles:manage'])
    mockApi()
    renderCompany()
    choose(png('edge.png', 2 * MB))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeEnabled()
  })

  it('refuses a file that is not a PNG or JPEG without sending anything', () => {
    signInWith(['roles:manage'])
    const { calls } = mockApi()
    renderCompany()
    choose(png('logo.gif', 1024, 'image/gif'))
    expect(screen.getByRole('alert')).toHaveTextContent('not a PNG or JPEG')
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeDisabled()
    // A good file afterwards clears the message.
    choose(png('logo.jpg', 1024, 'image/jpeg'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upload logo' })).toBeEnabled()
    expect(calls).toHaveLength(0)
  })

  it.each([
    [413, 'payload_too_large', 'The logo is larger than 2 MB.'],
    [415, 'unsupported_media_type', 'Only PNG and JPEG logos are accepted.'],
    [422, 'invalid_image', 'The logo must be between 16 and 4000 pixels on each side.'],
    [403, 'forbidden', 'You do not have permission to change the logo.'],
  ])('shows the server message for a %i', async (status, code, message) => {
    signInWith(['roles:manage'])
    const { calls } = mockApi({
      '/organization/logo': { status, body: apiError(code, message) },
    })
    renderCompany()
    choose(png())
    fireEvent.click(screen.getByRole('button', { name: 'Upload logo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(hits(calls, 'PUT')).toHaveLength(1)
    // Nothing changed: still no logo anywhere.
    expect(screen.getByText('No logo yet')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Acme Builders' })).not.toBeInTheDocument()
  })

  it('asks for confirmation, then removes the logo and restores the product mark', async () => {
    signInWith(['roles:manage'], 3)
    const { calls } = mockApi({
      '/organization/logo?v=3': { body: {} },
      '/organization/logo': { status: 204 },
    })
    renderCompany()
    await screen.findByRole('img', { name: 'Acme Builders logo' })
    fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove the logo?' })
    expect(hits(calls, 'DELETE')).toHaveLength(0)

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(hits(calls, 'DELETE')).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Remove the logo?' })).getByRole('button', {
        name: 'Remove logo',
      }),
    )
    expect(await screen.findByText('Logo removed')).toBeInTheDocument()
    expect(hits(calls, 'DELETE')).toHaveLength(1)
    expect(screen.getByText('No logo yet')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Acme Builders' })).not.toBeInTheDocument()
    expect(screen.getByText('Construction')).toBeInTheDocument() // the product mark is back
    expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:company-1')
  })

  it('shows the server message when removing fails', async () => {
    signInWith(['roles:manage'], 3)
    mockApi({
      '/organization/logo?v=3': { body: {} },
      '/organization/logo': { status: 403, body: apiError('forbidden', 'Not allowed.') },
    })
    renderCompany()
    await screen.findByRole('img', { name: 'Acme Builders logo' })
    fireEvent.click(screen.getByRole('button', { name: 'Remove logo' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove logo' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not allowed.')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('img', { name: 'Acme Builders logo' })).toBeInTheDocument()
  })

  it('is read-only without the roles:manage permission', async () => {
    signInWith(['audit:view'], 3)
    mockApi({ '/organization/logo?v=3': { body: {} } })
    renderCompany()
    expect(await screen.findByRole('img', { name: 'Acme Builders logo' })).toBeInTheDocument()
    expect(screen.getByText('Acme Builders')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save name' })).not.toBeInTheDocument()
    expect(screen.getByText(/Only people who can manage roles can change the logo/)).toBeVisible()
    expect(screen.queryByTestId('file-input')).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Upload logo|Replace logo/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove logo' })).not.toBeInTheDocument()
  })

  it('edits and updates the organization name through the server', async () => {
    signInWith(['roles:manage'])
    const { calls } = mockApi({
      '/organization': {
        body: { id: 'org-1', name: 'Hirelexa Builders', slug: 'acme', logo_version: null },
      },
    })
    renderCompany()
    const input = screen.getByLabelText('Organization name')
    fireEvent.change(input, { target: { value: '  Hirelexa Builders  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save name' }))
    expect(await screen.findByText('Organization name updated')).toBeInTheDocument()
    const patch = calls.find((c) => c.init.method === 'PATCH' && c.url.endsWith('/organization'))
    expect(patch).toBeDefined()
    expect(JSON.parse(String(patch!.init.body))).toEqual({ name: 'Hirelexa Builders' })
    expect(screen.getByLabelText('Organization name')).toHaveValue('Hirelexa Builders')
  })
})
