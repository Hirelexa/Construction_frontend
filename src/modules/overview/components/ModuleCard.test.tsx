import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ModuleCard from './ModuleCard'

describe('ModuleCard', () => {
  it('allows wrapped titles without wrapping the status label', () => {
    render(
      <MemoryRouter>
        <ModuleCard
          name="Project management"
          tag="Module on"
          desc="Sites, schedules, progress photos, snags, daily reports"
          count={12}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Project management' })).toHaveClass('min-w-0')
    expect(screen.getByText('Module on')).toHaveClass('shrink-0', 'whitespace-nowrap')
  })

  it('navigates from the card but not from its buttons', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={<ModuleCard name="CRM" tag="Module on" desc="x" count={10} to="/crm" />}
          />
          <Route path="/crm" element={<p>CRM page</p>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Configure' }))
    fireEvent.click(screen.getByRole('button', { name: 'Roles' }))
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('button', { name: 'Roles' }), { key: 'Enter' })
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.keyDown(screen.getByRole('link', { name: 'CRM' }), { key: 'x' })
    expect(screen.queryByText('CRM page')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('link', { name: 'CRM' }))
    expect(screen.getByText('CRM page')).toBeInTheDocument()
  })
})
