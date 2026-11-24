import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'

const sidebar = () => screen.getByRole('navigation', { name: 'Main navigation' }).closest('aside')!

function renderApp() {
  window.history.pushState({}, '', '/dashboard')
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

describe('sidebar open and close', () => {
  beforeEach(() => window.localStorage.removeItem('sidebar:expanded'))

  it('starts open, with the names beside the icons', () => {
    renderApp()
    expect(screen.getByRole('button', { name: 'Hide sidebar' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(sidebar().className).toContain('md:w-[216px]')
    expect(screen.getByRole('link', { name: 'Dashboard' }).textContent).toContain('Dashboard')
  })

  it('hides to the icons only and shows again', () => {
    renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }))
    const open = screen.getByRole('button', { name: 'Show sidebar' })
    expect(open).toHaveAttribute('aria-expanded', 'false')
    expect(sidebar().className).not.toContain('md:w-[216px]')
    expect(screen.getByText('Dashboard', { selector: 'span' }).className).not.toContain('md:inline')

    fireEvent.click(open)
    expect(sidebar().className).toContain('md:w-[216px]')
    expect(screen.getByText('Dashboard', { selector: 'span' }).className).toContain('md:inline')
  })

  it('remembers the choice for the next visit', () => {
    const first = renderApp()
    fireEvent.click(screen.getByRole('button', { name: 'Hide sidebar' }))
    expect(window.localStorage.getItem('sidebar:expanded')).toBe('false')
    first.unmount()

    renderApp()
    expect(screen.getByRole('button', { name: 'Show sidebar' })).toBeInTheDocument()
    expect(sidebar().className).not.toContain('md:w-[216px]')
  })
})
