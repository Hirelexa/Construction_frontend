import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import ModuleCard from './ModuleCard'

describe('ModuleCard', () => {
  it('keeps the status label on one line', () => {
    render(
      <MemoryRouter>
        <ModuleCard
          name="Project management"
          desc="Sites, schedules, progress photos, snags,\ndaily reports"
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Project management' })).toHaveClass('min-w-0')
    expect(screen.getByText('Module on').closest('span')).toHaveClass('whitespace-nowrap')
  })

  it('navigates from the card, but not from Configure or Roles', () => {
    const configure = vi.fn()
    const roles = vi.fn()
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <ModuleCard name="CRM" desc="x" to="/crm" onConfigure={configure} onRoles={roles} />
            }
          />
          <Route path="/crm" element={<p>CRM page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }))
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }))
    expect(configure).toHaveBeenCalledOnce()
    expect(roles).toHaveBeenCalledOnce()
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('button', { name: 'Roles' }), { key: 'Enter' })
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('link', { name: 'CRM' }), { key: 'x' })
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'CRM' }))
    expect(screen.getByText('CRM page')).toBeInTheDocument()
  })

  it('disables Configure and Roles for a module that has no page for them', () => {
    render(
      <MemoryRouter>
        <ModuleCard name="Finance" desc="x" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('button', { name: 'Configure' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Roles' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
  })

  it('says a module still being built is still developing, and opens nothing', () => {
    const developing = vi.fn()
    render(
      <MemoryRouter>
        <ModuleCard name="Finance" desc="x" developing onDeveloping={developing} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('tooltip')).toHaveTextContent('Still developing')
    // The card says so in plain sight, not only when pointed at.
    expect(screen.getByText('Not developed')).toBeVisible()
    expect(screen.queryByText('Module on')).not.toBeInTheDocument()
    const card = screen.getByRole('link', { name: 'Finance, still developing' })

    fireEvent.click(card)
    expect(developing).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Configure' }))
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }))
    expect(developing).toHaveBeenCalledTimes(3)
    fireEvent.keyDown(card, { key: 'Enter' })
    expect(developing).toHaveBeenCalledTimes(4)
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
  })

  it('shows a module that this role does not have as off, with nothing to open', () => {
    render(
      <MemoryRouter>
        <ModuleCard name="CRM" desc="x" to="/crm" off />
      </MemoryRouter>,
    )
    expect(screen.getByText('Module off')).toBeVisible()
    expect(screen.queryByText('Module on')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument()
  })
})
