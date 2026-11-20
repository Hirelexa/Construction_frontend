import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { resetAuditLog } from './audit'
import { resetSiteConfig } from './config'
import { resetUsers } from './users'

function renderAdmin(path = '/admin') {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

const selectRole = (name: RegExp) =>
  fireEvent.click(within(screen.getByRole('list', { name: 'Roles' })).getByText(name))

beforeEach(() => {
  resetSiteConfig()
  resetUsers()
  resetAuditLog()
})

describe('roles and permissions', () => {
  it('opens the admin portal on roles, outside the project shell', () => {
    renderAdmin()
    expect(screen.getByRole('heading', { name: 'Roles & permissions' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Modules' })).not.toBeInTheDocument()
  })

  it('locks the administrator role', () => {
    renderAdmin()
    expect(screen.getByRole('switch', { name: 'Finance: Record payments' })).toBeDisabled()
  })

  it('counts members from the users list', () => {
    renderAdmin()
    const list = within(screen.getByRole('list', { name: 'Roles' }))
    expect(list.getByText(/^5 members/)).toBeInTheDocument() // Sales executive
    expect(list.getByText(/^2 members · 24/)).toBeInTheDocument() // Administrator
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

  it('switches a whole module on with its master switch', () => {
    renderAdmin()
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('switch', { name: 'All Finance permissions' }))
    expect(
      screen.getByRole('switch', { name: 'Finance: Reconcile bank statements' }),
    ).toHaveAttribute('aria-checked', 'true')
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

  it('records saved role changes in the audit log', () => {
    renderAdmin()
    selectRole(/Viewer/)
    fireEvent.click(screen.getByRole('switch', { name: 'Finance: Record payments' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    fireEvent.click(screen.getByRole('link', { name: /Audit log/ }))
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('Changed permissions')).toBeInTheDocument()
    expect(within(rows[1]).getByText('Viewer: 1 enabled')).toBeInTheDocument()
  })
})

describe('users', () => {
  it('lists users with their role and status', () => {
    renderAdmin('/admin/users')
    expect(screen.getByRole('heading', { name: 'Users' })).toBeInTheDocument()
    expect(screen.getByText('14 of 14 users')).toBeInTheDocument()
    expect(screen.getByText('Sandeep Joshi')).toBeInTheDocument()
    expect(screen.getByLabelText('Role for Meera Nair')).toHaveValue('Sales executive')
  })

  it('filters by search, role and status', () => {
    renderAdmin('/admin/users')
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'divya' } })
    expect(screen.getByText('1 of 14 users')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Suspended' }))
    expect(screen.getByText('1 of 14 users')).toBeInTheDocument()
    expect(screen.getByText('Sandeep Joshi')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    fireEvent.change(screen.getByLabelText('Filter by role'), { target: { value: 'Viewer' } })
    expect(screen.getByText('2 of 14 users')).toBeInTheDocument()
  })

  it('changes a role and suspends a user, both written to the audit log', () => {
    renderAdmin('/admin/users')
    fireEvent.change(screen.getByLabelText('Role for Farhan Ali'), {
      target: { value: 'Accounts' },
    })
    expect(screen.getByLabelText('Role for Farhan Ali')).toHaveValue('Accounts')

    const row = screen.getByText('Pooja Singh').closest('tr') as HTMLElement
    fireEvent.click(within(row).getByRole('button', { name: 'Suspend' }))
    expect(within(row).getByText('Suspended')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: /Audit log/ }))
    expect(screen.getByText('Farhan Ali: Viewer to Accounts')).toBeInTheDocument()
    expect(screen.getAllByText('Suspended user').length).toBeGreaterThan(1)
  })
})

describe('audit log', () => {
  it('shows events newest first', () => {
    renderAdmin('/admin/audit-log')
    expect(screen.getByRole('heading', { name: 'Audit log' })).toBeInTheDocument()
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]).getByText('Viewer: 3 enabled')).toBeInTheDocument()
  })

  it('filters by category and search', () => {
    renderAdmin('/admin/audit-log')
    fireEvent.click(screen.getByRole('button', { name: 'Security' }))
    expect(screen.queryByText('Viewer: 3 enabled')).not.toBeInTheDocument()
    expect(screen.getAllByText('Failed sign-in').length).toBe(2)

    fireEvent.change(screen.getByLabelText('Search audit log'), { target: { value: 'safari' } })
    expect(screen.getByText('1 of 1 events')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Search audit log'), { target: { value: 'zzz' } })
    expect(screen.getByText('No events match')).toBeInTheDocument()
  })
})
