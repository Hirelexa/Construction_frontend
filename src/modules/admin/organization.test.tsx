import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { apiError, mockApi, type Call } from '../../test/mockApi'

const method = (init: RequestInit) => init.method ?? 'GET'
const hits = (calls: Call[], verb: string) =>
  calls.filter((c) => method(c.init) === verb && c.url.endsWith('/organization/logo'))

function signInWith(permissions: string[], logoVersion: number | null = null, isSystemRole = true) {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: isSystemRole ? 'Administrator' : 'Role editor',
      isSystemRole,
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
  fireEvent.change(screen.getAllByTestId('file-input')[0], { target: { files: [file] } }) // the logo's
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
    for (const input of screen.getAllByTestId('file-input')) {
      expect(input).toHaveAttribute('accept', 'image/png,image/jpeg')
    }
    expect(calls.filter((c) => c.url.includes('/organization/logo'))).toHaveLength(0)
  })

  it('saves the authorized signature with its signatory, and removes it', async () => {
    signInWith(['roles:manage'])
    let saved: unknown = null
    const { calls } = mockApi({
      '/organization/signature': (init) => {
        if (method(init) === 'GET') return { body: saved }
        const body = init.body as FormData | undefined
        saved = body
          ? {
              data_url: 'data:image/png;base64,AAAA',
              width: 40,
              height: 20,
              name: body.get('name'),
              title: body.get('title'),
            }
          : null
        return { status: 204 }
      },
    })
    renderCompany()
    const card = await screen.findByLabelText('Authorized signature')
    expect(await within(card).findByText('No signature yet')).toBeInTheDocument()
    const save = within(card).getByRole('button', { name: 'Save signature' })
    fireEvent.change(within(card).getByLabelText(/Signatory name/), {
      target: { value: ' Ravi Kumar ' },
    })
    fireEvent.change(within(card).getByLabelText('Designation'), { target: { value: 'Director' } })
    expect(save).toBeDisabled() // no picture yet

    const picture = within(card).getByTestId('file-input')
    fireEvent.change(picture, { target: { files: [png('sign.gif', 10, 'image/gif')] } })
    expect(within(card).getByRole('alert')).toHaveTextContent('not a PNG or JPEG')
    expect(save).toBeDisabled()
    const file = png('sign.png')
    fireEvent.change(picture, { target: { files: [file] } })
    expect(within(card).getByAltText('Chosen signature')).toBeInTheDocument()
    fireEvent.click(save)

    expect(await within(card).findByAltText('Signature of Ravi Kumar')).toBeInTheDocument()
    const sent = calls.find((c) => method(c.init) === 'PUT')?.init.body as FormData
    expect([sent.get('name'), sent.get('title')]).toEqual(['Ravi Kumar', 'Director'])
    expect(sent.get('file')).toBe(file)

    fireEvent.click(within(card).getByRole('button', { name: 'Remove signature' }))
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove signature' }),
    )
    expect(await within(card).findByText('No signature yet')).toBeInTheDocument()
  })

  it('takes a drawn signature, and forgets it when cleared', async () => {
    signInWith(['roles:manage'])
    const ink = { stroke: vi.fn(), drawImage: vi.fn(), clearRect: vi.fn() }
    const pen = { ...ink, beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn() }
    const canvas = HTMLCanvasElement.prototype
    const spies = [
      vi.spyOn(canvas, 'getContext').mockReturnValue(pen as never),
      vi.spyOn(canvas, 'toBlob').mockImplementation((done) => done(new Blob(['png']))),
      vi
        .spyOn(canvas, 'getBoundingClientRect')
        .mockReturnValue({ left: 0, top: 0, width: 520, height: 160 } as DOMRect),
    ]
    const { calls } = mockApi({
      '/organization/signature': (init) =>
        method(init) === 'GET' ? { body: null } : { status: 204 },
    })
    renderCompany()
    const card = await screen.findByLabelText('Authorized signature')
    fireEvent.change(within(card).getByLabelText(/Signatory name/), { target: { value: 'Manoj' } })
    fireEvent.click(within(card).getByRole('button', { name: 'Draw it' }))
    const pad = within(card).getByRole('img', { name: 'Draw your signature here' })
    const save = within(card).getByRole('button', { name: 'Save signature' })
    const sign = () => {
      fireEvent.pointerDown(pad, { clientX: 50, clientY: 40, button: 0 })
      fireEvent.pointerMove(pad, { clientX: 250, clientY: 90 })
      fireEvent.pointerUp(pad)
    }
    fireEvent.pointerMove(pad, { clientX: 5, clientY: 5 }) // not pressed: nothing is drawn
    expect(ink.stroke).not.toHaveBeenCalled()
    sign()
    expect(within(card).getByAltText('Chosen signature')).toBeInTheDocument()
    // Cropped to the ink: 100..500 by 80..180 on the pad, with a margin of 12 around it.
    expect(ink.drawImage).toHaveBeenLastCalledWith(pad, 88, 68, 424, 124, 0, 0, 424, 124)
    expect(save).toBeEnabled()

    fireEvent.click(within(card).getByRole('button', { name: 'Clear' }))
    expect(within(card).queryByAltText('Chosen signature')).not.toBeInTheDocument()
    expect(save).toBeDisabled()

    sign()
    fireEvent.click(save)
    expect(await screen.findByText('Signature saved')).toBeInTheDocument()
    const sent = calls.find((c) => method(c.init) === 'PUT')?.init.body as FormData
    expect((sent.get('file') as File).type).toBe('image/png')
    spies.forEach((spy) => spy.mockRestore())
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
    expect(hits(calls, 'PUT')).toHaveLength(0)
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
    expect(hits(calls, 'PUT')).toHaveLength(0)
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

  it('keeps the signature to the Administrator role, even for people who manage roles', async () => {
    signInWith(['roles:manage'], null, false)
    const { calls } = mockApi()
    renderCompany()
    expect(await screen.findByRole('button', { name: 'Upload logo' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Authorized signature')).not.toBeInTheDocument()
    expect(calls.filter((c) => c.url.includes('/organization/signature'))).toHaveLength(0)
  })

  it('is read-only without the roles:manage permission', async () => {
    signInWith(['audit:view'], 3, false)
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
