import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { resetSiteConfig } from './config'

function renderAdmin() {
  window.history.pushState({}, '', '/admin')
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const selectRole = (name: RegExp) =>
  fireEvent.click(within(screen.getByRole('list', { name: 'Roles' })).getByText(name))

describe('admin site configuration', () => {
  beforeEach(() => resetSiteConfig())

  it('opens the admin portal on site configuration, outside the project shell', () => {
    renderAdmin()
    expect(screen.getByRole('heading', { name: 'Site configuration' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
  })

  it('locks the administrator role', () => {
    renderAdmin()
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toBeDisabled()
  })

  it('toggles a permission, shows unsaved changes, then saves', () => {
    renderAdmin()
    selectRole(/Viewer/)
    const toggle = screen.getByRole('switch', { name: 'Finance: Record payments' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('region', { name: 'Unsaved changes' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
  })

  it('discards unsaved changes', () => {
    renderAdmin()
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('switch', { name: 'Finance: Record payments' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('adds a role and rejects a duplicate name', () => {
    renderAdmin()
    fireEvent.click(screen.getByRole('button', { name: 'Add role' }))
    const name = screen.getByPlaceholderText('e.g. Site engineer')
    fireEvent.change(name, { target: { value: 'viewer' } })
    expect(screen.getByText('A role with this name already exists')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create role' })).toBeDisabled()

    fireEvent.change(name, { target: { value: 'Site engineer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create role' }))
    expect(
      within(screen.getByRole('list', { name: 'Roles' })).getByText('Site engineer'),
    ).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Sales: View leads and bookings' })).toHaveAttribute(
      'aria-checked',
      'false',
    )
  })

  it('greys out a module that is off site-wide', () => {
    renderAdmin()
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('button', { name: 'Modules' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Finance module' }))
    fireEvent.click(screen.getByRole('button', { name: 'Roles & permissions' }))
    expect(screen.getByText('Off site-wide')).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toBeDisabled()
  })
})
