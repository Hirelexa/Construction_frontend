import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'

const layer = (el: Element | null): number => {
  const match = /(?:^|\s)z-(\d+)(?:\s|$)/.exec(el?.className ?? '')
  return match ? Number(match[1]) : 0
}

describe('page layers', () => {
  it('keeps the top bar above the page so its menus are not covered by the content', () => {
    window.history.pushState({}, '', '/dashboard')
    render(
      <AppProviders>
        <App />
      </AppProviders>,
    )
    const header = screen.getAllByRole('banner')[0]
    const page = screen.getByRole('main')
    expect(layer(header)).toBeGreaterThan(layer(page))
    // The main navigation lives in the left sidebar, beside the top bar.
    const side = document.querySelector('aside')
    expect(side).toContainElement(screen.getByRole('navigation', { name: 'Main navigation' }))
    expect(header).not.toContainElement(side)
  })
})
