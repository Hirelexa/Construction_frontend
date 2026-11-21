import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { resetDataset } from '@shared/data/store'
import { resetProject } from '@shared/project/project'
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
})

describe('Finance', () => {
  it('shows invoices with received and pending, and opens Record payment', () => {
    renderAt('/finance/invoices')
    expect(screen.getByRole('heading', { name: 'Invoices & payments' })).toBeInTheDocument()
    expect(screen.getByText('Pending')).toBeInTheDocument()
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
