import type { ReactNode } from 'react'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { apiError, mockApi, type Call } from '../../test/mockApi'
import {
  endSession,
  refreshSession,
  setLogoVersion,
  startSession,
  toSessionUser,
} from '../auth/session'
import CompanyMark from './CompanyMark'

const logoCalls = (calls: Call[]) => calls.filter((c) => c.url.includes('/organization/logo'))

function signInWith(logoVersion: number | null | undefined, permissions = ['dashboard:view']) {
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
    'token',
    900,
  )
}

/** The sidebar shows the product mark, not the organization's logo, so the mark is rendered on its own. */
function renderHeader(extra?: ReactNode) {
  window.history.pushState({}, '', '/nowhere')
  return render(
    <AppProviders>
      <CompanyMark to="/overview" />
      {extra}
    </AppProviders>,
  )
}

let urls = 0
beforeEach(() => {
  urls = 0
  // jsdom has no object URLs.
  Object.assign(URL, {
    createObjectURL: vi.fn(() => `blob:logo-${(urls += 1)}`),
    revokeObjectURL: vi.fn(),
  })
})

const logoRoutes = (version = 3) => ({
  [`/organization/logo?v=${version}`]: { body: {}, headers: { 'Content-Type': 'image/png' } },
})

describe('company logo in the header', () => {
  it('keeps the product mark and asks for nothing when the organization has no logo', async () => {
    signInWith(null)
    const { calls } = mockApi()
    renderHeader()
    expect(screen.getByRole('link', { name: 'Construction OS' })).toHaveAttribute(
      'href',
      '/overview',
    )
    expect(screen.getByText('Construction')).toBeInTheDocument()
    await Promise.resolve()
    expect(logoCalls(calls)).toHaveLength(0)
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('treats a session without a logo version as having no logo', () => {
    signInWith(undefined)
    const { calls } = mockApi()
    renderHeader()
    expect(screen.getByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(logoCalls(calls)).toHaveLength(0)
  })

  it('shows the logo with the organization name, fetched once however many marks are mounted', async () => {
    signInWith(3)
    const { calls } = mockApi(logoRoutes())
    renderHeader(<CompanyMark />) // a second mark, as if the admin header were mounted as well
    const images = await screen.findAllByRole('img', { name: 'Acme Builders' })
    expect(images).toHaveLength(2)
    expect(images[0]).toHaveAttribute('src', 'blob:logo-1')
    expect(images[1]).toHaveAttribute('src', 'blob:logo-1')
    expect(screen.getByRole('link', { name: 'Acme Builders' })).toHaveAttribute('href', '/overview')
    expect(screen.queryByText('Construction')).not.toBeInTheDocument()
    expect(logoCalls(calls)).toHaveLength(1)
    expect(logoCalls(calls)[0].init.headers).toMatchObject({ Authorization: 'Bearer token' })
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
  })

  it('keeps the space and does not flash the product mark while the logo loads', async () => {
    signInWith(3)
    let release: () => void = () => undefined
    const held = new Promise<void>((resolve) => (release = resolve))
    mockApi({
      '/organization/logo?v=3': async () => {
        await held
        return { body: {} }
      },
    })
    renderHeader()
    expect(screen.queryByText('Construction')).not.toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    release()
    expect(await screen.findByRole('img', { name: 'Acme Builders' })).toBeInTheDocument()
  })

  it('falls back to the product mark when there is no logo on the server', async () => {
    signInWith(3)
    mockApi({ '/organization/logo?v=3': { status: 404, body: apiError('not_found', 'No logo') } })
    renderHeader()
    expect(await screen.findByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(screen.getByText('Construction')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Acme Builders' })).not.toBeInTheDocument()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('falls back to the product mark when the server cannot be reached', async () => {
    signInWith(3)
    mockApi({
      '/organization/logo?v=3': () => {
        throw new Error('offline')
      },
    })
    renderHeader()
    expect(await screen.findByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Acme Builders' })).not.toBeInTheDocument()
  })

  it('falls back to the product mark when the image itself is broken', async () => {
    signInWith(3)
    mockApi(logoRoutes())
    renderHeader()
    fireEvent.error(await screen.findByRole('img', { name: 'Acme Builders' }))
    expect(await screen.findByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Acme Builders' })).not.toBeInTheDocument()
  })

  it('fetches again when the version changes and revokes the old object URL', async () => {
    signInWith(3)
    const { calls } = mockApi({ ...logoRoutes(3), ...logoRoutes(4) })
    renderHeader()
    expect(await screen.findByRole('img', { name: 'Acme Builders' })).toHaveAttribute(
      'src',
      'blob:logo-1',
    )
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()

    act(() => setLogoVersion(4))
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'Acme Builders' })).toHaveAttribute(
        'src',
        'blob:logo-2',
      ),
    )
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-1')
    expect(logoCalls(calls).map((c) => c.url.split('/api/v1')[1])).toEqual([
      '/organization/logo?v=3',
      '/organization/logo?v=4',
    ])
  })

  it('goes back to the product mark when the logo is removed', async () => {
    signInWith(3)
    mockApi(logoRoutes())
    renderHeader()
    await screen.findByRole('img', { name: 'Acme Builders' })
    act(() => setLogoVersion(null))
    expect(screen.getByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-1')
  })

  it('revokes the object URL on sign-out', async () => {
    signInWith(3)
    mockApi(logoRoutes())
    renderHeader()
    await screen.findByRole('img', { name: 'Acme Builders' })
    act(() => endSession())
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-1')
  })

  it('shares the logo already loaded when another screen mounts the mark', async () => {
    signInWith(3)
    const { calls } = mockApi(logoRoutes())
    const first = renderHeader()
    await screen.findByRole('img', { name: 'Acme Builders' })
    first.unmount()
    renderHeader()
    expect(screen.getByRole('img', { name: 'Acme Builders' })).toHaveAttribute('src', 'blob:logo-1')
    expect(logoCalls(calls)).toHaveLength(1)
  })
})

describe('the product mark before sign-in', () => {
  it('stays on the sign-in page, whatever the last session had', () => {
    endSession()
    const { calls } = mockApi()
    window.history.pushState({}, '', '/sign-in')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    expect(screen.getAllByText('Construction').length).toBeGreaterThan(0)
    expect(logoCalls(calls)).toHaveLength(0)
  })
})

describe('the session carries the logo version', () => {
  const apiUser = (organization: Record<string, unknown>) => ({
    id: 'u1',
    name: 'Ada',
    email: 'ada@acme.test',
    role: { name: 'Administrator' },
    organization: { name: 'Acme Builders', ...organization },
    permissions: [],
  })

  it('reads logo_version from the server and treats a missing one as none', () => {
    expect(toSessionUser(apiUser({ logo_version: 5 })).logoVersion).toBe(5)
    expect(toSessionUser(apiUser({ logo_version: null })).logoVersion).toBeNull()
    expect(toSessionUser(apiUser({})).logoVersion).toBeNull()
  })

  it('updates when the session is refreshed', async () => {
    signInWith(3)
    mockApi({
      ...logoRoutes(3),
      ...logoRoutes(7),
      '/auth/refresh': {
        body: {
          access_token: 'next',
          expires_in: 900,
          user: apiUser({ logo_version: 7 }),
        },
      },
    })
    renderHeader()
    await screen.findByRole('img', { name: 'Acme Builders' })
    await act(async () => {
      await refreshSession()
    })
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalledTimes(2))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo-1')
  })
})
