import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import Sidebar from './Sidebar'

const renderSidebar = () =>
  render(
    <MemoryRouter initialEntries={['/crm/leads']}>
      <Sidebar />
    </MemoryRouter>,
  )

beforeEach(() => window.localStorage.clear())

describe('Sidebar lock', () => {
  it('collapses immediately on unlock, expands on hover, and persists the choice', () => {
    renderSidebar()
    const aside = document.querySelector('aside')!
    expect(aside).toHaveClass('w-[220px]')

    fireEvent.mouseEnter(aside)
    fireEvent.click(screen.getByRole('button', { name: 'Unlock Sidebar' }))
    expect(aside).toHaveClass('w-[56px]')
    expect(window.localStorage.getItem('sidebar:locked')).toBe('false')

    fireEvent.mouseEnter(aside)
    expect(aside).toHaveClass('w-[220px]')
    fireEvent.mouseLeave(aside)
    expect(aside).toHaveClass('w-[56px]')

    const leads = within(aside).getAllByRole('link', { name: 'Leads' })[0]
    fireEvent.focusIn(leads)
    expect(aside).toHaveClass('w-[220px]')
    fireEvent.focusOut(within(aside).getAllByRole('link', { name: 'Leads' })[0], {
      relatedTarget: document.body,
    })
    expect(aside).toHaveClass('w-[56px]')

    fireEvent.mouseEnter(aside)
    fireEvent.click(screen.getByRole('button', { name: 'Lock Sidebar' }))
    expect(window.localStorage.getItem('sidebar:locked')).toBe('true')
    expect(aside).toHaveClass('w-[220px]')
  })
})
