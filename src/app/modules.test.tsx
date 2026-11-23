import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetDataset } from '@shared/data/store'
import { resetProject } from '@shared/project/project'
import { setRole } from '@shared/permissions/role'
import App from './App'
import AppProviders from './AppProviders'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  window.localStorage.clear()
  resetDataset()
  resetProject()
  setRole('admin')
})

describe('Inventory', () => {
  it('lists flats by status and toggles a flat open for booking', () => {
    renderAt('/inventory?unit=A-0904')
    expect(
      screen.getByRole('heading', { level: 1, name: /open for booking across/ }),
    ).toBeInTheDocument()
    const toggle = screen.getByRole('switch', { name: 'Open for booking' })
    expect(toggle).toBeChecked()
    fireEvent.click(toggle)
    expect(screen.getByRole('switch', { name: 'Open for booking' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Book this flat' })).toBeDisabled()
  })

  it('switches to the list view', () => {
    renderAt('/inventory')
    fireEvent.click(screen.getAllByRole('button', { name: 'List' })[0])
    expect(screen.getByRole('columnheader', { name: 'Parking' })).toBeInTheDocument()
  })
})

describe('Marketing', () => {
  it('lists every channel with enquiries, bookings and cost per enquiry', () => {
    renderAt('/marketing')
    expect(
      screen.getByRole('heading', { level: 1, name: /costs .* per enquiry/ }),
    ).toBeInTheDocument()
    const channels = screen.getByRole('region', { name: 'Channels' })
    expect(within(channels).getByText('Google Ads')).toBeInTheDocument()
    expect(within(channels).getByText('Hoardings')).toBeInTheDocument()
    expect(within(channels).getAllByText(/per enquiry/).length).toBeGreaterThan(5)
  })

  it('adds spend through the drawer', () => {
    renderAt('/marketing')
    fireEvent.click(screen.getAllByRole('button', { name: /Add spend/ })[0])
    fireEvent.change(screen.getByLabelText('Channel'), { target: { value: 'google' } })
    fireEvent.change(screen.getByPlaceholderText('e.g. Search · Cedar 3 BHK'), {
      target: { value: 'Test campaign' },
    })
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '5000' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Add spend' }).at(-1)!)
    expect(screen.getByText(/Test campaign/)).toBeInTheDocument()
  })
})

describe('Finance', () => {
  it('shows invoices with received and pending, and opens Record payment', () => {
    renderAt('/finance/invoices')
    expect(
      screen.getByRole('heading', { level: 1, name: /still to come in from/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('Outstanding')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Record payment/ }))
    expect(screen.getByRole('dialog', { name: 'Record payment' })).toBeInTheDocument()
    expect(screen.getByLabelText('Search buyer')).toBeInTheDocument()
  })

  it('has the three finance tabs and no vendor invoice or GST filing', () => {
    renderAt('/finance/cash-flow')
    const tabs = screen.getByRole('navigation', { name: 'Finance sections' })
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toEqual(['Invoices & payments', 'Cash flow & P&L', 'Reconciliation'])
    expect(screen.getByText(/No GST filing here/)).toBeInTheDocument()
    expect(screen.queryByText(/vendor/i)).toBeNull()
  })

  it('reconciles bank-only lines until the month can be closed', () => {
    renderAt('/finance/reconciliation')
    const close = screen.getByRole('button', { name: /Close November/ })
    expect(close).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Auto-match' }))
    for (const name of ['Create receipt', 'Record interest', 'Record charges']) {
      fireEvent.click(screen.getByRole('button', { name }))
    }
    expect(screen.getByRole('button', { name: /Close November/ })).toBeEnabled()
    expect(screen.getByText(/Unexplained ₹0/)).toBeInTheDocument()
  })
})

describe('Owners', () => {
  it('shows extended fields to the project admin and hides them from a sales executive', () => {
    renderAt('/owners/bookings')
    expect(screen.getByText(/Extended fields · project admin access/i)).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'Stamp duty' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Sales executive' }))
    expect(screen.queryByText(/Extended fields/i)).toBeNull()
    expect(screen.queryByRole('columnheader', { name: 'Stamp duty' })).toBeNull()
  })

  it('owner detail has Profile, Units, Payments and Documents but no Communication tab', () => {
    renderAt('/owners/directory')
    const tabs = screen.getByRole('tablist', { name: 'Owner sections' })
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Profile', 'Units', 'Payments', 'Documents'])
    expect(screen.queryByRole('tab', { name: /Communication/ })).toBeNull()
    fireEvent.click(within(tabs).getByRole('tab', { name: 'Documents' }))
    expect(screen.getByRole('button', { name: 'Upload a scanned document' })).toBeInTheDocument()
  })
})
