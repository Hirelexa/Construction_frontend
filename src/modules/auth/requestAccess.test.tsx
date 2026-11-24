import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession } from '../../shared/auth/session'
import { apiError, bodyOf, mockApi } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Request access' }))
const fillRequired = () => {
  fill('Organization name', '  Acme Builders ')
  fill('Your name', 'Olivia Owner')
  fill('Work email', 'olivia@acme.test')
}

beforeEach(() => endSession())

describe('asking for access', () => {
  it('is reachable from the sign-in page, without signing in', () => {
    renderAt('/sign-in')
    expect(
      screen.getByRole('link', { name: /Request access for your organization/ }),
    ).toHaveAttribute('href', '/request-access')
    cleanup()
    renderAt('/request-access')
    expect(screen.getByRole('heading', { name: 'Request access' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/request-access') // not bounced to /sign-in
  })

  it('sends the request, trims it and leaves out what was not filled in', async () => {
    const { calls } = mockApi({
      '/access-requests': { status: 202, body: { detail: 'Thank you.' } },
    })
    renderAt('/request-access')
    fillRequired()
    submit()

    expect(await screen.findByRole('status')).toHaveTextContent('olivia@acme.test')
    expect(screen.getByRole('heading', { name: 'Request received' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute(
      'href',
      '/sign-in',
    )
    expect(calls).toHaveLength(1)
    expect(calls[0].init.method).toBe('POST')
    expect(bodyOf(calls[0])).toEqual({
      company_name: 'Acme Builders',
      contact_name: 'Olivia Owner',
      email: 'olivia@acme.test',
    })
  })

  it('sends the phone number and the note when they are given', async () => {
    const { calls } = mockApi({ '/access-requests': { status: 202, body: {} } })
    renderAt('/request-access')
    fillRequired()
    fill('Phone (optional)', '+91 98765 43210')
    fill(/Anything we should know/, 'Three sites in Hyderabad')
    submit()

    await screen.findByRole('status')
    expect(bodyOf(calls[0])).toMatchObject({
      phone: '+91 98765 43210',
      message: 'Three sites in Hyderabad',
    })
  })

  it.each([
    [
      'a missing organization',
      () => fill('Organization name', ' '),
      'Enter your organization name.',
    ],
    ['a missing name', () => fill('Your name', ''), 'Enter your name.'],
    ['a bad email', () => fill('Work email', 'olivia@'), 'Enter a valid work email address.'],
    [
      'a bad phone number',
      () => fill('Phone (optional)', 'call me'),
      'Enter a valid phone number, or leave it empty.',
    ],
  ])('does not call the server for %s', (_name, breakIt, message) => {
    const { calls } = mockApi({})
    renderAt('/request-access')
    fillRequired()
    breakIt()
    submit()

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(calls).toHaveLength(0)
  })

  it("shows the server's reason when it refuses the form", async () => {
    mockApi({
      '/access-requests': {
        status: 422,
        body: {
          error: {
            code: 'validation_error',
            message: 'Invalid request.',
            details: [{ field: 'body.company_name', message: 'Company name is too short.' }],
            request_id: 'r1',
          },
        },
      },
    })
    renderAt('/request-access')
    fillRequired()
    submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Company name is too short.')
    // The form is still there, with what was typed, so nothing has to be re-entered.
    expect(screen.getByLabelText('Your name')).toHaveValue('Olivia Owner')
  })

  it('asks the person to wait when they are sending too many requests', async () => {
    mockApi({
      '/access-requests': {
        status: 429,
        body: apiError('rate_limited', 'Too many requests. Try again later.'),
        headers: { 'Retry-After': '120' },
      },
    })
    renderAt('/request-access')
    fillRequired()
    submit()

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts')
  })

  it('ignores a second click while the request is on its way', async () => {
    const { calls } = mockApi({ '/access-requests': { status: 202, body: {} } })
    renderAt('/request-access')
    fillRequired()
    const button = screen.getByRole('button', { name: 'Request access' })
    fireEvent.click(button)
    fireEvent.click(button)
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument())
    expect(calls).toHaveLength(1)
  })
})
