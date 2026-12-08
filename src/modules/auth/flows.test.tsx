import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, getAccessToken } from '../../shared/auth/session'
import { API, apiError, apiSession, bodyOf, mockApi } from '../../test/mockApi'

const TOKEN = 'T'.repeat(43)

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const password = () => screen.getByLabelText(/^(new )?password/i)
const INFO = {
  organization: 'Acme Builders',
  email: 'olivia@acme.test',
  role: 'Administrator',
  name: 'Olivia Owner',
}

beforeEach(() => endSession())

describe('sign-in page', () => {
  it('links to the forgot-password page', () => {
    renderAt('/sign-in')
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })
})

describe('accepting an invitation', () => {
  it('shows who invited you and takes the token from the URL fragment', async () => {
    const { calls } = mockApi({ '/auth/invite-info': { body: INFO } })
    renderAt(`/accept-invite#token=${TOKEN}`)
    expect(await screen.findByRole('heading', { name: 'Join Acme Builders' })).toBeInTheDocument()
    expect(screen.getByText(/invited as Administrator/)).toBeInTheDocument()
    expect(screen.getByDisplayValue('olivia@acme.test')).toHaveAttribute('readonly')
    expect(screen.getByDisplayValue('Olivia Owner')).toBeInTheDocument() // prefilled
    expect(bodyOf(calls[0])).toEqual({ token: TOKEN }) // in the body, never in the URL
    expect(calls[0].url).not.toContain(TOKEN)
    expect(window.location.hash).toBe('') // scrubbed from the address bar
  })

  it('creates the account, signs in and leaves the page', async () => {
    const { calls } = mockApi({
      '/auth/invite-info': { body: INFO },
      '/auth/accept-invite': { body: apiSession('joined-token') },
    })
    renderAt(`/accept-invite#token=${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Acme Builders' })
    fireEvent.change(password(), { target: { value: 'a good long passphrase' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account and sign in' }))
    await waitFor(() => expect(getAccessToken()).toBe('joined-token'))
    const accept = calls.find((c) => c.url.endsWith('/auth/accept-invite'))!
    expect(accept.init.credentials).toBe('include')
    expect(bodyOf(accept)).toEqual({
      token: TOKEN,
      name: 'Olivia Owner',
      password: 'a good long passphrase',
    })
    await waitFor(() => expect(window.location.pathname).not.toBe('/accept-invite'))
  })

  it('sends an invited HRMS member to HRMS rather than the CRM project setup', async () => {
    mockApi({
      '/auth/invite-info': { body: { ...INFO, role: 'HR Manager' } },
      '/auth/accept-invite': {
        body: apiSession('hr-token', {
          role: { name: 'Viewer', is_system: false },
          permissions: [],
          modules: ['hrms'],
          module_permissions: { crm: [], hrms: ['hrms:view'] },
          module_role_names: { hrms: 'HR Manager' },
        }),
      },
    })
    renderAt(`/accept-invite#token=${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Acme Builders' })
    fireEvent.change(password(), { target: { value: 'a good long passphrase' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account and sign in' }))

    await waitFor(() => expect(window.location.pathname).toBe('/hrms/dashboard'))
  })

  it('shows the password policy message and stays on the page', async () => {
    mockApi({
      '/auth/invite-info': { body: INFO },
      '/auth/accept-invite': {
        status: 422,
        body: {
          error: {
            code: 'weak_password',
            message: 'x',
            details: [{ field: 'password', message: 'This password is too common.' }],
          },
        },
      },
    })
    renderAt(`/accept-invite#token=${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Acme Builders' })
    fireEvent.change(password(), { target: { value: 'password1234' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account and sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('This password is too common.')
    expect(getAccessToken()).toBeNull()
  })

  it('explains an invalid or used link without saying why', async () => {
    mockApi({
      '/auth/invite-info': {
        status: 400,
        body: apiError('invalid_invitation', 'This invitation link is invalid or has expired.'),
      },
    })
    renderAt(`/accept-invite#token=${TOKEN}`)
    expect(
      await screen.findByRole('heading', { name: "This invitation can't be used" }),
    ).toBeInTheDocument()
    expect(screen.getByText(/invalid or has expired/)).toBeInTheDocument()
  })

  it('handles a link with no token', () => {
    const { calls } = mockApi()
    renderAt('/accept-invite')
    expect(
      screen.getByRole('heading', { name: "This invitation can't be used" }),
    ).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('asks for a name when there is none', async () => {
    const { calls } = mockApi({ '/auth/invite-info': { body: { ...INFO, name: null } } })
    renderAt(`/accept-invite#token=${TOKEN}`)
    await screen.findByRole('heading', { name: 'Join Acme Builders' })
    fireEvent.change(password(), { target: { value: 'a good long passphrase' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create account and sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your name.')
    expect(calls).toHaveLength(1) // only the lookup
  })
})

describe('forgot password', () => {
  it('validates the email before asking the server', () => {
    const { calls } = mockApi()
    renderAt('/forgot-password')
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'nope' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(calls).toHaveLength(0)
  })

  it('shows the same message for any address', async () => {
    const { calls } = mockApi({ '/auth/forgot-password': { status: 202, body: { detail: 'ok' } } })
    renderAt('/forgot-password')
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: ' who@ever.test ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('status')).toHaveTextContent('If that address has an account')
    expect(bodyOf(calls[0])).toEqual({ email: 'who@ever.test' })
    expect(calls[0].url).toBe(`${API}/auth/forgot-password`)
  })

  it('says how long to wait when throttled', async () => {
    mockApi({
      '/auth/forgot-password': {
        status: 429,
        body: apiError('rate_limited', 'x'),
        headers: { 'Retry-After': '30' },
      },
    })
    renderAt('/forgot-password')
    fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'a@b.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again in 30 seconds.')
  })
})

describe('reset password', () => {
  it('needs a token', () => {
    renderAt('/reset-password')
    expect(
      screen.getByRole('heading', { name: "This reset link can't be used" }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Send a new link' })).toBeInTheDocument()
  })

  it('sets the new password and points to sign in', async () => {
    const { calls } = mockApi({ '/auth/reset-password': { status: 204 } })
    renderAt(`/reset-password#token=${TOKEN}`)
    expect(window.location.hash).toBe('')
    fireEvent.change(password(), { target: { value: 'a brand new passphrase' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('heading', { name: 'Password changed' })).toBeInTheDocument()
    expect(bodyOf(calls[0])).toEqual({ token: TOKEN, password: 'a brand new passphrase' })
    expect(getAccessToken()).toBeNull() // not signed in: they sign in with the new password
  })

  it('shows a weak-password message and lets them try again', async () => {
    mockApi({
      '/auth/reset-password': {
        status: 422,
        body: {
          error: {
            code: 'weak_password',
            message: 'x',
            details: [{ field: 'password', message: 'Use at least 12 characters.' }],
          },
        },
      },
    })
    renderAt(`/reset-password#token=${TOKEN}`)
    fireEvent.change(password(), { target: { value: 'short' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Use at least 12 characters.')
    expect(screen.getByRole('button', { name: 'Change password' })).toBeInTheDocument()
  })

  it('shows the server wording for an expired link', async () => {
    mockApi({
      '/auth/reset-password': {
        status: 400,
        body: apiError(
          'invalid_reset_token',
          'This password reset link is invalid or has expired.',
        ),
      },
    })
    renderAt(`/reset-password#token=${TOKEN}`)
    fireEvent.change(password(), { target: { value: 'a brand new passphrase' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or has expired')
  })
})
