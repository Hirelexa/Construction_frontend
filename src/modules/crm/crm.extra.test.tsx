import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../app/App'
import AppProviders from '../../app/AppProviders'
import { InsightsTab } from './detail/SimpleTabs'
import { importLeadRows } from './services/leadService'
import { getDb, resetDb } from './store'

function renderAt(path: string) {
  window.localStorage.clear()
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => resetDb())

describe('remaining CRM features', () => {
  it('collapses the sidebar to an icon rail and back', () => {
    renderAt('/crm/leads')
    fireEvent.click(screen.getByRole('button', { name: 'Unlock Sidebar' }))
    expect(screen.getAllByLabelText('Leads').length).toBeGreaterThan(0)
    const aside = document.querySelector('aside')!
    fireEvent.mouseEnter(aside)
    fireEvent.click(screen.getByRole('button', { name: 'Lock Sidebar' }))
    expect(screen.getByRole('button', { name: 'Unlock Sidebar' })).toBeInTheDocument()
  })

  it('switches project and scopes the data', () => {
    renderAt('/crm/leads')
    fireEvent.click(screen.getByRole('button', { name: 'Project switcher' }))
    fireEvent.click(screen.getByRole('button', { name: 'Maple' }))
    expect(screen.getByRole('tab', { name: /All Leads/ })).toHaveTextContent('0')
    expect(screen.getByRole('button', { name: 'Project switcher' })).toHaveTextContent('Maple')
  })

  it('resizes a column by dragging its header edge', () => {
    renderAt('/crm/leads')
    const handle = screen.getByRole('separator', { name: 'Resize Source' })
    fireEvent.mouseDown(handle, { clientX: 100 })
    fireEvent.mouseMove(document, { clientX: 220 })
    fireEvent.mouseUp(document)
    expect(handle.closest('th')).toHaveStyle({ width: '260px' })
  })

  it('reorders columns by drag and drop', () => {
    renderAt('/crm/leads')
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    const items = screen.getAllByRole('listitem').filter((li) => li.draggable)
    fireEvent.dragStart(items[2])
    fireEvent.drop(items[0])
    expect(screen.getAllByRole('columnheader')[1]).not.toHaveTextContent('Name')
  })

  it('imports leads from parsed spreadsheet rows', () => {
    const n = importLeadRows('u2', [
      ['first', 'last', 'mobile', 'email'],
      ['Asha', 'Rao', '9876543210', 'a@x.com'],
      ['', '', '', ''],
    ])
    expect(n).toBe(1)
    expect(getDb().leads[0].source).toBe('Bulk Data Upload')
  })

  it('exports to xlsx from the Export menu', async () => {
    renderAt('/crm/leads')
    fireEvent.click(screen.getByRole('button', { name: /Export/ }))
    expect(screen.getByRole('button', { name: 'CSV (.csv)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Excel (.xlsx)' }))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Excel (.xlsx)' })).not.toBeInTheDocument(),
    )
  })

  it('fetches insights when the feature is enabled', async () => {
    render(<InsightsTab lead={getDb().leads[0]} enabled />)
    fireEvent.click(screen.getByRole('button', { name: 'Fetch insights' }))
    expect(await screen.findByText('Estimated ₹ 12 - 18 L per annum')).toBeInTheDocument()
  })

  it('shows joint purchaser, bank and payment details on a booking', () => {
    renderAt(`/crm/bookings/${getDb().bookings[0].id}`)
    expect(screen.getByText('HDFC Bank')).toBeInTheDocument()
    expect(screen.getByText('Test Co-Applicant')).toBeInTheDocument()
    expect(screen.getByText('CHQ-000231')).toBeInTheDocument()
  })
})
