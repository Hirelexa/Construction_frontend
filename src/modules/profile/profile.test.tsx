import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { startSession } from '../../shared/auth/session'
import { apiError, bodyOf, mockApi } from '../../test/mockApi'
import { describeDevice } from './security'

const CHROME_WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1'

const SESSIONS = [
  {
    id: 's1',
    started_at: '2026-11-20T09:00:00Z',
    last_used_at: '2026-11-20T09:15:00Z',
    user_agent: CHROME_WINDOWS,
    ip: '10.0.0.1',
    current: true,
  },
  {
    id: 's2',
    started_at: '2026-11-19T09:00:00Z',
    last_used_at: '2026-11-19T10:00:00Z',
    user_agent: SAFARI_IPHONE,
    ip: '10.0.0.2',
    current: false,
  },
]

function renderProfile() {
  window.history.pushState({}, '', '/profile')
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  startSession(
    {
      id: 'u1',
      name: 'Ada Admin',
      email: 'ada@acme.test',
      roleLabel: 'Viewer',
      organization: 'Acme',
      projects: 'All projects',
      permissions: ['dashboard:view'],
    },
    'token',
    900,
  )
})

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('the profile layout', () => {
  it('uses two columns on a wide screen: account and password on the left, the rest on the right', async () => {
    mockApi({ '/auth/sessions': { body: SESSIONS } })
    renderProfile()
    await screen.findByText('Where you are signed in')
    const grid = document.querySelector('main [class*="lg:grid-cols-2"]')
    expect(grid).not.toBeNull()
    const [left, right] = Array.from(grid!.children) as HTMLElement[]
    expect(within(left).getAllByText('Ada Admin').length).toBeGreaterThan(0)
    expect(within(left).getByRole('heading', { name: 'Change password' })).toBeInTheDocument()
    expect(within(right).getByText('Where you are signed in')).toBeInTheDocument()
    expect(within(right).queryByRole('heading', { name: 'Appearance' })).toBeNull()
    expect(within(right).getByText('End your session on this device')).toBeInTheDocument()
  })
})

describe('describing a device', () => {
  it('names the browser and system, never the raw string', () => {
    expect(describeDevice(CHROME_WINDOWS)).toBe('Chrome on Windows')
    expect(describeDevice(SAFARI_IPHONE)).toBe('Safari on iOS')
    expect(describeDevice(null)).toBe('Unknown device')
  })
})

describe('your sessions', () => {
  it('lists where you are signed in and ends another device', async () => {
    let list = SESSIONS
    const { calls } = mockApi({
      '/auth/sessions': () => ({ body: list }),
      '/auth/sessions/s2': () => {
        list = [SESSIONS[0]]
        return { status: 204 }
      },
    })
    renderProfile()

    const here = (await screen.findByText('Chrome on Windows')).closest('li') as HTMLElement
    expect(within(here).getByText('This device')).toBeInTheDocument()
    expect(within(here).queryByRole('button')).toBeNull() // you end this one with Sign out

    const other = screen.getByText('Safari on iOS').closest('li') as HTMLElement
    fireEvent.click(within(other).getByRole('button', { name: 'Sign out' }))

    await waitFor(() => expect(screen.queryByText('Safari on iOS')).toBeNull())
    expect(
      calls.some((c) => c.init.method === 'DELETE' && c.url.endsWith('/auth/sessions/s2')),
    ).toBe(true)
  })

  it('says so when the sessions cannot be loaded', async () => {
    mockApi({
      '/auth/sessions': { status: 500, body: apiError('internal_error', 'Something went wrong.') },
    })
    renderProfile()
    expect(await screen.findByText('Could not load your sessions. Try again.')).toBeInTheDocument()
  })
})

describe('changing your password', () => {
  const routes = (reply: { status?: number; body?: unknown }) => ({
    '/auth/sessions': { body: SESSIONS },
    '/auth/change-password': reply,
  })

  it('sends the current and new password, then clears the form', async () => {
    const { calls } = mockApi(routes({ status: 204 }))
    renderProfile()
    await screen.findByText('Chrome on Windows')

    fill('Current password', 'old password value')
    fill('New password', 'a brand new passphrase')
    fill('Confirm new password', 'a brand new passphrase')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(screen.getByLabelText('Current password')).toHaveValue(''))
    const call = calls.find((c) => c.url.endsWith('/auth/change-password'))
    expect(call && bodyOf(call)).toEqual({
      current_password: 'old password value',
      new_password: 'a brand new passphrase',
    })
  })

  it('does not call the server when the two new passwords differ', async () => {
    const { calls } = mockApi(routes({ status: 204 }))
    renderProfile()
    await screen.findByText('Chrome on Windows')

    fill('Current password', 'old password value')
    fill('New password', 'a brand new passphrase')
    fill('Confirm new password', 'something else entirely')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('do not match')
    expect(calls.some((c) => c.url.endsWith('/auth/change-password'))).toBe(false)
  })

  it('shows the server reason when the current password is wrong', async () => {
    mockApi(
      routes({
        status: 422,
        body: apiError('wrong_password', 'The current password is not correct.'),
      }),
    )
    renderProfile()
    await screen.findByText('Chrome on Windows')

    fill('Current password', 'not my password')
    fill('New password', 'a brand new passphrase')
    fill('Confirm new password', 'a brand new passphrase')
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The current password is not correct.',
    )
    expect(screen.getByLabelText('Current password')).toHaveValue('not my password')
  })

  it('shows assigned CRM and HRMS roles and responsibilities on Profile', async () => {
    startSession(
      {
        id: 'u-dual',
        name: 'crm employee1',
        email: 'crm@mailinator.com',
        roleLabel: 'Member',
        organization: 'Acme',
        projects: 'my home',
        permissions: ['sales:view', 'hrms:leave_own'],
        modules: ['crm', 'hrms'],
        moduleRoles: { crm: 'Sales executive', hrms: 'Employee' },
      },
      'token',
      900,
    )
    mockApi({ '/auth/sessions': { body: SESSIONS } })
    renderProfile()
    await screen.findByText('Assigned work & access')
    expect(screen.getByText('Sales executive')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Works leads, follow-ups, site visits, inventory holds, and booking requests.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Employee')).toBeInTheDocument()
    expect(
      screen.getByText('Self-service attendance check-in/out, leave requests, and payslips.'),
    ).toBeInTheDocument()
  })

  it('paginates active sessions through the server', async () => {
    const { calls } = mockApi({
      '/auth/sessions': {
        body: { items: [SESSIONS[0]], total: 7, limit: 5, offset: 0 },
      },
      '/auth/sessions?limit=5&offset=5': {
        body: { items: [SESSIONS[1]], total: 7, limit: 5, offset: 5 },
      },
    })
    renderProfile()
    expect(await screen.findByText('Showing 1 to 5 of 7 results')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await screen.findByText('Safari on iOS')).toBeInTheDocument()
    expect(calls.some((c) => c.url.endsWith('/auth/sessions?limit=5&offset=5'))).toBe(true)
  })
})
