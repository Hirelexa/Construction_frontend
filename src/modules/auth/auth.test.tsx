import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { ApiError } from '../../shared/api/client'
import { authedFetch } from '../../shared/auth/authedFetch'
import {
  endSession,
  getAccessToken,
  refreshSession,
  restoreSession,
  startSession,
  useSession,
} from '../../shared/auth/session'
import {
  API,
  API_USER,
  apiError,
  apiSession,
  bodyOf,
  deferred,
  headerOf,
  mockApi,
} from '../../test/mockApi'

function renderApp(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: email } })
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } })
}

function submit(email: string, password: string) {
  fill(email, password)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

const wrongPassword = {
  status: 401,
  body: apiError('invalid_credentials', 'Incorrect email or password.'),
}

describe('signed out', () => {
  beforeEach(() => endSession())

  it('sends a signed-out visitor to the sign-in page', () => {
    renderApp('/dashboard')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/sign-in')
  })

  it('protects the admin portal too', () => {
    renderApp('/admin/users')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('is branded as the product, not as a client', () => {
    renderApp('/sign-in')
    expect(screen.getAllByText(/^Construction/, { selector: 'span' })).toHaveLength(2)
    expect(document.body.textContent).toContain('Construction OS follows leads')
    expect(document.body.textContent).not.toMatch(/bonsai/i)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('shows the animated welcome panel next to the form, every time', () => {
    renderApp('/sign-in')
    expect(screen.getByTestId('welcome-scene')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('has no demo credentials: it is a real sign-in now', () => {
    renderApp('/sign-in')
    expect(document.body.textContent).not.toMatch(/prototype|password123|fill in these details/i)
  })

  it('asks for the missing fields without calling the server', () => {
    const { calls } = mockApi()
    renderApp('/sign-in')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('rejects a malformed email without calling the server', () => {
    const { calls } = mockApi()
    renderApp('/sign-in')
    submit('not-an-email', 'x')
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('toggles password visibility', () => {
    renderApp('/sign-in')
    const field = screen.getByLabelText(/^password/i)
    expect(field).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(field).toHaveAttribute('type', 'text')
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(field).toHaveAttribute('type', 'password')
  })

  describe('talking to the backend', () => {
    it('signs in, sends the right request and opens the organization control center', async () => {
      const { calls } = mockApi({ '/auth/login': { body: apiSession() } })
      renderApp('/sign-in')
      submit('  praveena@example.com ', 'a good long password')
      expect(await screen.findByRole('heading', { name: 'Control center' })).toBeInTheDocument()
      expect(window.location.pathname).toBe('/overview')

      // The shell also asks for the project list and the bell's counts; only the login is checked here.
      expect(calls.filter((c) => c.url.endsWith('/auth/login'))).toHaveLength(1)
      expect(calls[0].url).toBe(`${API}/auth/login`)
      expect(calls[0].init.method).toBe('POST')
      expect(calls[0].init.credentials).toBe('include') // so the refresh cookie is accepted
      expect(headerOf(calls[0], 'X-Requested-With')).toBe('construction-web')
      expect(headerOf(calls[0], 'Authorization')).toBeUndefined()
      expect(bodyOf(calls[0])).toEqual({
        email: 'praveena@example.com', // trimmed
        password: 'a good long password',
        remember_me: false,
      })
    })

    it('routes a newly signed-in HRMS-only account to its landing page, not the previous CRM page', async () => {
      const { calls } = mockApi({
        '/auth/login': {
          body: apiSession('hrms-access-token', {
            role: { name: 'HRMS employee', is_system: false },
            permissions: [],
            modules: ['hrms'],
            module_permissions: { crm: [], hrms: ['hrms:attendance_view_own'] },
          }),
        },
        '/projects?limit=20&offset=0': {
          body: { items: [], total: 0, limit: 100, offset: 0 },
        },
      })
      renderApp('/crm/sales')
      submit('employee@example.com', 'a good long password')

      // The requested CRM page is ignored; the newly authenticated account's access decides.
      await waitFor(() => expect(window.location.pathname).toBe('/hrms/me/home'))
      expect(calls.filter((c) => c.url.endsWith('/auth/login'))).toHaveLength(1)
    })

    it('tells the server when "keep me signed in" is ticked', async () => {
      const { calls } = mockApi({ '/auth/login': { body: apiSession() } })
      renderApp('/profile')
      fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
      submit('praveena@example.com', 'a good long password')
      await screen.findByRole('heading', { name: 'Control center' })
      expect(bodyOf(calls[0])).toMatchObject({ remember_me: true })
    })

    it('keeps the access token in memory only, never in browser storage', async () => {
      mockApi({ '/auth/login': { body: apiSession('secret-access-token') } })
      renderApp('/profile')
      submit('praveena@example.com', 'a good long password')
      await screen.findByRole('heading', { name: 'Control center' })
      expect(getAccessToken()).toBe('secret-access-token')
      const stored = JSON.stringify({ ...window.localStorage, ...window.sessionStorage })
      expect(stored).not.toContain('secret-access-token')
      expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
    })

    it('builds the user from what the server says, including permissions', async () => {
      mockApi({ '/auth/login': { body: apiSession() } })
      let seen: ReturnType<typeof useSession> = null
      function Probe() {
        seen = useSession()
        return null
      }
      window.history.pushState({}, '', '/profile')
      render(
        <AppProviders>
          <Probe />
          <App />
        </AppProviders>,
      )
      submit('praveena@example.com', 'a good long password')
      await screen.findByRole('heading', { name: 'Control center' })
      expect(seen).toMatchObject({
        id: 'u1',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        permissions: ['dashboard:view', 'hrms:view'],
      })
    })

    it('starts at the account landing page instead of returning to the requested page', async () => {
      mockApi({ '/auth/login': { body: apiSession() } })
      renderApp('/profile')
      expect(window.location.pathname).toBe('/sign-in')
      submit('praveena@example.com', 'a good long password')
      await screen.findByRole('heading', { name: 'Control center' })
      expect(window.location.pathname).toBe('/overview')
    })

    it('shows the server wording for wrong credentials and clears the password', async () => {
      mockApi({ '/auth/login': wrongPassword })
      renderApp('/sign-in')
      submit('praveena@example.com', 'wrong password!!')
      expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
      expect(screen.getByLabelText(/^password/i)).toHaveValue('')
      expect(getAccessToken()).toBeNull()
      expect(window.location.pathname).toBe('/sign-in')
    })

    it('says how long to wait when the server rate-limits sign-ins', async () => {
      mockApi({
        '/auth/login': {
          status: 429,
          body: apiError('rate_limited', 'Too many requests.'),
          headers: { 'Retry-After': '42' },
        },
      })
      renderApp('/sign-in')
      submit('praveena@example.com', 'a good long password')
      expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 42 seconds.')
    })

    it('rounds long waits to minutes', async () => {
      mockApi({
        '/auth/login': {
          status: 429,
          body: apiError('rate_limited', 'Too many requests.'),
          headers: { 'Retry-After': '600' },
        },
      })
      renderApp('/sign-in')
      submit('praveena@example.com', 'a good long password')
      expect(await screen.findByRole('alert')).toHaveTextContent('about 10 minutes')
    })

    it('tells the person when the server cannot be reached', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
      renderApp('/sign-in')
      submit('praveena@example.com', 'a good long password')
      expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server')
    })

    it('does not leak server internals on an unexpected error', async () => {
      mockApi({
        '/auth/login': { status: 500, body: apiError('internal_error', 'stack trace here') },
      })
      renderApp('/sign-in')
      submit('praveena@example.com', 'a good long password')
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Something went wrong. Try again.')
      expect(alert).not.toHaveTextContent('stack trace')
    })

    it('ignores a second click while a sign-in is in flight', async () => {
      const gate = deferred<{ body: unknown }>()
      const { calls } = mockApi({
        '/auth/login': () => gate.promise,
        '/auth/sessions': { body: [] }, // the profile page lists them once signed in
      })
      const logins = () => calls.filter((c) => c.url.endsWith('/auth/login'))
      renderApp('/profile')
      submit('praveena@example.com', 'a good long password')
      const button = await screen.findByRole('button', { name: 'Signing in…' })
      expect(button).toHaveAttribute('aria-busy', 'true')
      fireEvent.click(button)
      fireEvent.click(button)
      expect(logins()).toHaveLength(1)
      gate.resolve({ body: apiSession() })
      await screen.findByRole('heading', { name: 'Control center' })
      expect(logins()).toHaveLength(1)
    })
  })
})

describe('restoring a session on page load', () => {
  beforeEach(() => endSession())

  it('shows a loading screen, not the sign-in page, while the cookie is checked', async () => {
    const gate = deferred<{ body: unknown }>()
    mockApi({ '/auth/refresh': () => gate.promise })
    // The real app starts restoring before it first renders, so begin in the loading state.
    act(() => void restoreSession())
    renderApp('/profile')
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument()
    expect(window.location.pathname).toBe('/profile') // not bounced to /sign-in
    await act(async () => {
      gate.resolve({ body: apiSession() })
    })
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument()
  })

  it('signs the person back in from the refresh cookie alone', async () => {
    const { calls } = mockApi({ '/auth/refresh': { body: apiSession('restored-token') } })
    await act(() => restoreSession())
    expect(getAccessToken()).toBe('restored-token')
    expect(calls[0].url).toBe(`${API}/auth/refresh`)
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.credentials).toBe('include')
    expect(headerOf(calls[0], 'X-Requested-With')).toBe('construction-web') // CSRF guard
    expect(headerOf(calls[0], 'Authorization')).toBeUndefined()
  })

  it('shows the sign-in page when the cookie is missing or expired', async () => {
    mockApi({
      '/auth/refresh': { status: 401, body: apiError('invalid_refresh_token', 'Expired.') },
    })
    renderApp('/dashboard')
    await act(() => restoreSession())
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/sign-in')
  })

  it('shows the sign-in page, not a blank screen, when the server is down', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderApp('/dashboard')
    await act(() => restoreSession())
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('sends a returning user straight to the page they were heading for', async () => {
    mockApi({ '/auth/refresh': { body: apiSession() } })
    const restored = restoreSession()
    renderApp('/profile')
    await act(() => restored)
    await waitFor(() => expect(window.location.pathname).toBe('/profile'))
  })

  it('does nothing if a session is already active', async () => {
    const { calls } = mockApi()
    startSession(
      {
        id: 'u1',
        name: 'A',
        email: 'a@b.c',
        roleLabel: 'Viewer',
        organization: 'Org',
        projects: 'All projects',
        permissions: [],
      },
      't',
      900,
    )
    await restoreSession()
    expect(calls).toHaveLength(0)
  })

  it('ignores a refresh answer that arrives after the person signed out', async () => {
    const gate = deferred<{ body: unknown }>()
    mockApi({ '/auth/refresh': () => gate.promise })
    const pending = refreshSession()
    endSession() // signs out while the refresh is still on its way
    gate.resolve({ body: apiSession('too-late') })
    expect(await pending).toBe(false)
    expect(getAccessToken()).toBeNull() // not resurrected
  })

  it('can refresh again after a sign-out, even if the earlier request never answered', async () => {
    const stuck = deferred<{ body: unknown }>()
    const { calls } = mockApi({
      '/auth/refresh': () => (calls.length === 1 ? stuck.promise : { body: apiSession('second') }),
    })
    void refreshSession() // never answers
    endSession()
    expect(await refreshSession()).toBe(true)
    expect(getAccessToken()).toBe('second')
    stuck.resolve({ body: apiSession('stale') })
    await Promise.resolve()
    expect(getAccessToken()).toBe('second')
  })

  it('gives up on a server that never answers instead of hanging', async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('x', 'AbortError')),
            )
          }),
      ),
    )
    const result = authedFetch('/auth/me').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(15_001)
    expect(await result).toMatchObject({ status: 0, code: 'timeout' })
    vi.useRealTimers()
  })
})

describe('signed in', () => {
  it('skips the sign-in page and opens the organization control center', () => {
    renderApp('/sign-in')
    expect(window.location.pathname).toBe('/overview')
  })

  it('shows the signed-in user and organization on the profile page', () => {
    renderApp('/profile')
    expect(screen.getByText('praveena@example.com')).toBeInTheDocument()
    expect(screen.getByText('Administrator', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByText('Demo Constructions', { selector: 'dd' })).toBeInTheDocument()
  })

  it('signs out from the profile page and tells the server', async () => {
    const { calls } = mockApi({
      '/auth/logout': { status: 204 },
      '/auth/sessions': { body: [] },
    })
    const logouts = () => calls.filter((c) => c.url.endsWith('/auth/logout'))
    renderApp('/profile')
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/sign-in')
    expect(getAccessToken()).toBeNull()
    await waitFor(() => expect(logouts()).toHaveLength(1))
    const [logout] = logouts()
    expect(logout.url).toBe(`${API}/auth/logout`)
    expect(logout.init.method).toBe('POST')
    expect(logout.init.credentials).toBe('include')
    expect(headerOf(logout, 'X-Requested-With')).toBe('construction-web')
  })

  it('starts at the landing page after the same account signs out and back in', async () => {
    mockApi({
      '/auth/logout': { status: 204 },
      '/auth/sessions': { body: [] },
      '/auth/login': { body: apiSession() },
    })
    renderApp('/profile')
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()

    submit('praveena@example.com', 'a good long password')

    expect(await screen.findByRole('heading', { name: 'Control center' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/overview')
  })

  it('forgets the session at once, without waiting for the server', () => {
    const gate = deferred<{ status: number }>()
    mockApi({ '/auth/logout': () => gate.promise })
    renderApp('/profile')
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(getAccessToken()).toBeNull() // the logout request is still pending
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('still signs out locally when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderApp('/profile')
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
  })

  it('signs out from the account menu in the side rail', async () => {
    const { calls } = mockApi({ '/auth/logout': { status: 204 } })
    renderApp('/overview')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(within(menu).getByText('praveena@example.com')).toBeInTheDocument()
    fireEvent.click(within(menu).getByRole('button', { name: 'Sign out' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    await waitFor(() => expect(calls.filter((c) => c.url.endsWith('/auth/logout'))).toHaveLength(1))
  })

  it('opens the profile from the account menu', () => {
    renderApp('/overview')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
  })

  it('offers sign out in the admin portal as well', async () => {
    mockApi({
      '/auth/logout': { status: 204 },
      '/admin/users?limit=20&offset=0': { body: { items: [], total: 0, limit: 100, offset: 0 } },
      '/admin/roles': { body: [] },
    })
    startSession(
      {
        id: 'u1',
        name: 'Praveena K',
        email: 'praveena@example.com',
        roleLabel: 'Administrator',
        organization: 'Demo Constructions',
        projects: 'All projects',
        permissions: ['users:manage'],
      },
      'admin-token',
      900,
    )
    renderApp('/admin/users')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows the product name, not a client, in the app header', () => {
    renderApp('/profile')
    expect(screen.getByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(screen.queryByAltText(/bonsai/i)).not.toBeInTheDocument()
  })
})

describe('keeping the access token fresh', () => {
  afterEach(() => vi.useRealTimers())

  it('sends the current access token on authenticated requests', async () => {
    const { calls } = mockApi({ '/auth/me': { body: { id: 'u1' } } })
    await authedFetch('/auth/me')
    expect(headerOf(calls[0], 'Authorization')).toBe('Bearer test-access-token')
  })

  it('refreshes once and retries when the server says the token has expired', async () => {
    let first = true
    const { calls } = mockApi({
      '/auth/me': (init) => {
        const token = (init.headers as Record<string, string>).Authorization
        if (first) {
          first = false
          return { status: 401, body: apiError('invalid_token', 'expired') }
        }
        return { body: { seen: token } }
      },
      '/auth/refresh': { body: apiSession('fresh-token') },
    })
    const result = await authedFetch<{ seen: string }>('/auth/me')
    expect(result.seen).toBe('Bearer fresh-token')
    expect(calls.map((c) => c.url.split('/api/v1')[1])).toEqual([
      '/auth/me',
      '/auth/refresh',
      '/auth/me',
    ])
  })

  it('does not retry forever: a second 401 is an error', async () => {
    const { calls } = mockApi({
      '/auth/me': { status: 401, body: apiError('invalid_token', 'expired') },
      '/auth/refresh': { body: apiSession('fresh-token') },
    })
    await expect(authedFetch('/auth/me')).rejects.toBeInstanceOf(ApiError)
    expect(calls.filter((c) => c.url.endsWith('/auth/me'))).toHaveLength(2)
  })

  it('signs out when the refresh cookie is no longer valid', async () => {
    mockApi({
      '/auth/me': { status: 401, body: apiError('invalid_token', 'expired') },
      '/auth/refresh': { status: 401, body: apiError('invalid_refresh_token', 'gone') },
    })
    await expect(authedFetch('/auth/me')).rejects.toBeInstanceOf(ApiError)
    expect(getAccessToken()).toBeNull()
  })

  it('does not retry other errors', async () => {
    const { calls } = mockApi({
      '/auth/me': { status: 403, body: apiError('forbidden', 'no') },
    })
    await expect(authedFetch('/auth/me')).rejects.toMatchObject({ status: 403, code: 'forbidden' })
    expect(calls).toHaveLength(1)
  })

  it('makes concurrent expired requests share a single refresh', async () => {
    const gate = deferred<{ body: unknown }>()
    const { calls } = mockApi({
      '/auth/me': (init) =>
        (init.headers as Record<string, string>).Authorization === 'Bearer test-access-token'
          ? { status: 401, body: apiError('invalid_token', 'expired') }
          : { body: {} },
      '/auth/refresh': () => gate.promise,
    })
    const both = Promise.all([authedFetch('/auth/me'), authedFetch('/auth/me')])
    await waitFor(() =>
      expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(1),
    )
    gate.resolve({ body: apiSession('fresh-token') })
    await both
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(1)
  })

  it('keeps the session when a refresh fails for a network reason, and tries again', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await refreshSession()).toBe(false)
    expect(getAccessToken()).toBe('test-access-token') // still signed in
  })

  // The two timer tests (refresh a minute before expiry; stop when the session ends) are in
  // src/shared/auth/sessionTimer.test.tsx, where no other test can leave a poll running.
})

describe('apiFetch', () => {
  it('turns the error envelope into an ApiError', async () => {
    mockApi({ '/x': { status: 409, body: apiError('conflict', 'Already there.') } })
    await expect(authedFetch('/x')).rejects.toMatchObject({
      status: 409,
      code: 'conflict',
      message: 'Already there.',
    })
  })

  it('survives an error response that is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 })),
    )
    await expect(authedFetch('/x')).rejects.toMatchObject({
      status: 502,
      code: 'http_error',
      message: 'Something went wrong. Try again.',
    })
  })

  it('reads Retry-After and ignores nonsense values', async () => {
    mockApi({
      '/a': { status: 429, body: apiError('rate_limited', 'x'), headers: { 'Retry-After': '7' } },
      '/b': {
        status: 429,
        body: apiError('rate_limited', 'x'),
        headers: { 'Retry-After': 'soon' },
      },
    })
    await expect(authedFetch('/a')).rejects.toMatchObject({ retryAfter: 7 })
    await expect(authedFetch('/b')).rejects.toMatchObject({ retryAfter: undefined })
  })

  it('handles an empty 204 response', async () => {
    mockApi({ '/x': { status: 204 } })
    await expect(authedFetch('/x', { method: 'POST' })).resolves.toBeUndefined()
  })

  it('keeps the user shape in step with what the backend sends', () => {
    expect(Object.keys(API_USER).sort()).toEqual(
      [
        'email',
        'id',
        'module_permissions',
        'modules',
        'name',
        'organization',
        'permissions',
        'role',
      ].sort(),
    )
  })
})
