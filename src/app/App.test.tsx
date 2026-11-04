import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'
import AppProviders from './AppProviders'

function renderApp() {
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('app routes', () => {
  it('renders the overview route', () => {
    window.history.pushState({}, '', '/')
    renderApp()

    expect(screen.getByRole('heading', { name: 'Control center' })).toBeInTheDocument()
  })

  it('renders a not-found page for unknown routes', () => {
    window.history.pushState({}, '', '/unknown')
    renderApp()

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
