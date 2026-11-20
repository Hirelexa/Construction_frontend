import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession, getSession } from '../../shared/auth/session'
import { DEMO_CREDENTIALS } from './authService'

function renderApp(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

function submit(email: string, password: string) {
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: email } })
  fireEvent.change(screen.getByLabelText(/^password/i), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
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
    // One wordmark on the navy panel and one above the form.
    expect(screen.getAllByText(/^Construction/, { selector: 'span' })).toHaveLength(2)
    expect(document.body.textContent).toContain('Construction OS follows leads')
    expect(document.body.textContent).toContain('Welcome to Construction OS')
    expect(document.body.textContent).not.toMatch(/bonsai/i)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('asks for the missing fields instead of submitting', () => {
    renderApp('/sign-in')
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(screen.getByText('Enter your password.')).toBeInTheDocument()
    expect(getSession()).toBeNull()
  })

  it('rejects a malformed email', () => {
    renderApp('/sign-in')
    submit('not-an-email', 'x')
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
  })

  it('shows one generic error for wrong credentials and clears the password', async () => {
    renderApp('/sign-in')
    submit(DEMO_CREDENTIALS.email, 'wrong-password')
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
    expect(getSession()).toBeNull()
    expect(screen.getByLabelText(/^password/i)).toHaveValue('')
  })

  it('signs in and opens the dashboard', async () => {
    renderApp('/sign-in')
    submit(`  ${DEMO_CREDENTIALS.email.toUpperCase()} `, DEMO_CREDENTIALS.password)
    expect(
      await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Praveena/ }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/dashboard')
    expect(getSession()?.name).toBe('Praveena K')
  })

  it('returns to the page the visitor was heading for', async () => {
    renderApp('/marketing')
    expect(window.location.pathname).toBe('/sign-in')
    submit(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
    expect(await screen.findByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/marketing')
  })

  it('keeps the session in this tab only unless asked to remember it', async () => {
    renderApp('/sign-in')
    submit(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
    await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(window.sessionStorage.getItem('auth:session')).not.toBeNull()
    expect(window.localStorage.getItem('auth:session')).toBeNull()
  })

  it('remembers the session on this device when asked', async () => {
    renderApp('/sign-in')
    fireEvent.click(screen.getByLabelText('Keep me signed in on this device'))
    submit(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
    await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(window.localStorage.getItem('auth:session')).not.toBeNull()
    expect(window.sessionStorage.getItem('auth:session')).toBeNull()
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

  it('fills the prototype demo credentials on request', () => {
    renderApp('/sign-in')
    fireEvent.click(screen.getByRole('button', { name: 'Fill in these details' }))
    expect(screen.getByLabelText(/^email/i)).toHaveValue(DEMO_CREDENTIALS.email)
    expect(screen.getByLabelText(/^password/i)).toHaveValue(DEMO_CREDENTIALS.password)
  })

  it('ignores a stored session that is not valid', () => {
    window.sessionStorage.setItem('auth:session', '{"name":"x"}')
    renderApp('/sign-in')
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})

describe('first visit and returning visits', () => {
  beforeEach(() => endSession())

  it('shows the rich welcome screen on the first visit', () => {
    renderApp('/sign-in')
    expect(screen.getByTestId('welcome-scene')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows a quiet sign-in after the device has signed in once', async () => {
    renderApp('/sign-in')
    submit(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
    await screen.findByRole('navigation', { name: 'Main navigation' })
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByText('Welcome back.')).toBeInTheDocument()
    expect(screen.queryByTestId('welcome-scene')).not.toBeInTheDocument()
  })

  it('a failed attempt does not count as having signed in', async () => {
    renderApp('/sign-in')
    submit(DEMO_CREDENTIALS.email, 'wrong-password')
    await screen.findByRole('alert')
    expect(window.localStorage.getItem('auth:returning')).toBeNull()
  })

  it('lets a reviewer force either layout with ?welcome', () => {
    window.localStorage.setItem('auth:returning', '1')
    renderApp('/sign-in?welcome=1')
    expect(screen.getByTestId('welcome-scene')).toBeInTheDocument()
    cleanup()
    renderApp('/sign-in?welcome=0')
    expect(screen.queryByTestId('welcome-scene')).not.toBeInTheDocument()
  })

  it('does not change layout while a sign-in is in flight', async () => {
    renderApp('/sign-in')
    submit(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
    expect(screen.getByTestId('welcome-scene')).toBeInTheDocument()
    await screen.findByRole('navigation', { name: 'Main navigation' })
  })
})

describe('signed in', () => {
  it('skips the sign-in page', () => {
    renderApp('/sign-in')
    expect(window.location.pathname).toBe('/dashboard')
  })

  it('shows the product name, not a client, in the app header', () => {
    renderApp('/dashboard')
    expect(screen.getByRole('link', { name: 'Construction OS' })).toBeInTheDocument()
    expect(screen.queryByAltText(/bonsai/i)).not.toBeInTheDocument()
  })

  it('shows the signed-in user on the profile page', () => {
    renderApp('/profile')
    expect(screen.getByText('praveena@example.com')).toBeInTheDocument()
    expect(screen.getByText('Administrator', { selector: 'dd' })).toBeInTheDocument()
  })

  it('signs out from the profile page', () => {
    renderApp('/profile')
    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/sign-in')
    expect(getSession()).toBeNull()
    expect(window.sessionStorage.getItem('auth:session')).toBeNull()
  })

  it('signs out from the account menu in the side rail', () => {
    renderApp('/dashboard')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(within(menu).getByText('praveena@example.com')).toBeInTheDocument()
    fireEvent.click(within(menu).getByRole('button', { name: 'Sign out' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(getSession()).toBeNull()
  })

  it('opens the profile from the account menu', () => {
    renderApp('/dashboard')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Profile' }))
    expect(screen.getByRole('heading', { name: 'Profile' })).toBeInTheDocument()
  })

  it('offers sign out in the admin portal as well', () => {
    renderApp('/admin/users')
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})
