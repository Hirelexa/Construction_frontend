import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { endSession } from '../../shared/auth/session'
import { apiError, mockApi } from '../../test/mockApi'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => endSession())

describe('the unsubscribe link', () => {
  it('names the project, then records the opt-out when confirmed, without signing in', async () => {
    const methods: string[] = []
    mockApi({
      '/unsubscribe/tok-123': (init) => {
        methods.push(init.method ?? 'GET')
        return {
          body: { project_name: 'Cedar', unsubscribed: init.method === 'POST' },
        }
      },
    })
    renderAt('/unsubscribe/tok-123')
    expect(
      await screen.findByRole('heading', { name: 'Stop emails about Cedar?' }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/unsubscribe/tok-123') // not bounced to /sign-in
    fireEvent.click(screen.getByRole('button', { name: 'Unsubscribe' }))
    expect(await screen.findByRole('heading', { name: 'You are unsubscribed' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(
      'You will not get more emails about Cedar.',
    )
    expect(methods).toEqual(['GET', 'POST'])
  })

  it('says so when the person already unsubscribed', async () => {
    mockApi({ '/unsubscribe/tok-123': { body: { project_name: 'Cedar', unsubscribed: true } } })
    renderAt('/unsubscribe/tok-123')
    expect(await screen.findByRole('heading', { name: 'You are unsubscribed' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Unsubscribe' })).not.toBeInTheDocument()
  })

  it('explains a link that does not work', async () => {
    mockApi({
      '/unsubscribe/broken': {
        status: 404,
        body: apiError('not_found', 'This unsubscribe link is not valid.'),
      },
    })
    renderAt('/unsubscribe/broken')
    expect(
      await screen.findByRole('heading', { name: 'This link does not work' }),
    ).toBeInTheDocument()
  })
})
