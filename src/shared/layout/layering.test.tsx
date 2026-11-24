import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'

const layer = (el: Element | null): number => {
  const match = /(?:^|\s)z-(\d+)(?:\s|$)/.exec(el?.className ?? '')
  return match ? Number(match[1]) : 0
}

describe('page layers', () => {
  it('keeps the top bar above the sidebar so the project switcher is not covered by it', () => {
    window.history.pushState({}, '', '/dashboard')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const header = screen.getAllByRole('banner')[0]
    const sidebar = screen.getByRole('navigation', { name: 'Main navigation' }).closest('aside')
    expect(layer(header)).toBeGreaterThan(layer(sidebar))
  })
})
