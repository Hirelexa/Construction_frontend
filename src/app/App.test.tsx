import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { mockApi } from '../test/mockApi'
import App from './App'
import AppProviders from './AppProviders'

function renderApp(path = '/') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('app routes', () => {
  it('opens the dashboard at the root route', () => {
    renderApp('/')
    expect(
      screen.getByRole('heading', { name: /Good (morning|afternoon|evening), Praveena/ }),
    ).toBeInTheDocument()
  })

  it('renders a not-found page for unknown routes', () => {
    renderApp('/unknown')
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('shows the seven top-nav items in order, Campaign beside Marketing and Finance last', () => {
    renderApp('/dashboard')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual([
      'Dashboard',
      'Marketing',
      'Campaign',
      'Sales',
      'Inventory',
      'Owners',
      'Finance',
    ])
  })

  it('opens the campaign lists from its route', async () => {
    mockApi({
      '/projects?limit=100&offset=0': {
        body: { items: [{ id: 'pid', name: 'Cedar' }], total: 1, limit: 100, offset: 0 },
      },
      '/projects/pid/lead-lists?limit=100&offset=0': {
        body: { items: [], total: 0, limit: 100, offset: 0 },
      },
    })
    renderApp('/campaign')
    expect(await screen.findByRole('heading', { level: 1, name: 'Lists' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/campaign/lists')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'Campaign' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
