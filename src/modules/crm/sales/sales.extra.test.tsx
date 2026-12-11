import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { InsightsTab } from './detail/SimpleTabs'
import { importLeadRows } from './services/leadService'
import { createSeed } from '../../../test/salesSeed'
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

// The real writer starts a download and, 100 ms later, removes its link from `document`. When the
// test file has finished by then, the environment is already gone and that timer throws "document is
// not defined" outside any test, which Vitest reports as a failed run. What matters here is that the
// export was asked for, so the writer is replaced.
const writeXlsx = vi.hoisted(() => ({
  toFile: vi.fn<(name: string) => Promise<void>>(async () => undefined),
}))
vi.mock('write-excel-file/browser', () => ({ default: vi.fn(() => writeXlsx) }))

beforeEach(() => {
  resetDb(createSeed())
  writeXlsx.toFile.mockClear()
})

describe('remaining sales features', () => {
  it('switches project (the data itself is scoped by the server)', () => {
    renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: 'Project switcher' }))
    fireEvent.click(screen.getByRole('button', { name: /^Maple/ }))
    expect(screen.getByRole('button', { name: 'Project switcher' })).toHaveTextContent('Maple')
  })

  it('resizes a column by dragging its header edge', () => {
    renderAt('/sales/leads')
    const handle = screen.getByRole('separator', { name: 'Resize Source' })
    fireEvent.mouseDown(handle, { clientX: 100 })
    fireEvent.mouseMove(document, { clientX: 220 })
    fireEvent.mouseUp(document)
    expect(handle.closest('th')).toHaveStyle({ width: '260px' })
  })

  it('reorders columns by drag and drop', () => {
    renderAt('/sales/leads')
    // Name stays first; the column after it is the first one that can move.
    const second = () => screen.getAllByRole('columnheader')[2]
    const before = second().textContent
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    const handles = screen.getAllByRole('button', { name: /^Reorder / })
    // Move the first reorderable column down one place with the keyboard, then keep it.
    fireEvent.keyDown(handles[0], { key: 'ArrowDown', altKey: true })
    expect(second().textContent).toBe(before) // nothing changes until Apply
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(second().textContent).not.toBe(before)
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
    renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: /Export/ }))
    expect(screen.getByRole('button', { name: 'CSV (.csv)' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Excel (.xlsx)' }))
    await waitFor(() => expect(writeXlsx.toFile).toHaveBeenCalledWith('leads.xlsx'))
    expect(screen.queryByRole('button', { name: 'Excel (.xlsx)' })).not.toBeInTheDocument()
  })

  it('fetches insights when the feature is enabled', async () => {
    render(
      <InsightsTab
        lead={{ ...getDb().leads[0], annualIncome: 'Estimated ₹ 12 - 18 L per annum' }}
        enabled
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Fetch insights' }))
    expect(await screen.findByText('Estimated ₹ 12 - 18 L per annum')).toBeInTheDocument()
  })

  it('shows joint purchaser, bank and payment details on a booking', () => {
    renderAt(`/sales/bookings/${getDb().bookings[0].id}`)
    expect(screen.getByText('HDFC Bank')).toBeInTheDocument()
    expect(screen.getByText('Test Co-Applicant')).toBeInTheDocument()
    expect(screen.getByText('CHQ-000231')).toBeInTheDocument()
  })
})
