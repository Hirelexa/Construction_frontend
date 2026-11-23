import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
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

  it('shows the six side-nav items, Owners below Inventory and Finance last', () => {
    renderApp('/dashboard')
    const nav = screen.getByRole('navigation', { name: 'Main navigation' })
    const labels = within(nav)
      .getAllByRole('link')
      .map((a) => a.textContent)
    expect(labels).toEqual(['Dashboard', 'Marketing', 'Sales', 'Inventory', 'Owners', 'Finance'])
  })
})
