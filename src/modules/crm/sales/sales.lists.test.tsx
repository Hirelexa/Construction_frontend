import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../../../app/App'
import AppProviders from '../../../app/AppProviders'
import { createSeed } from '../../../test/salesSeed'
import { resetDb } from './store'

function renderAt(path: string) {
  window.history.pushState({}, '', path)
  return render(
    <AppProviders>
      <App />
    </AppProviders>,
  )
}

beforeEach(() => {
  window.localStorage.clear() // once per test, so a second render in a test keeps what the first saved
  resetDb(createSeed())
})

const headers = () => screen.getAllByRole('columnheader').map((h) => h.textContent)

describe('the lists use the new controls', () => {
  it('offers only filters the leads can answer, and no draft changes the list until Apply changes', () => {
    renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    const fields = within(screen.getByRole('list', { name: 'Filter fields' }))
      .getAllByRole('button')
      .map((b) => b.textContent ?? '')
    expect(fields).toEqual(expect.arrayContaining(['Source', 'Status', 'Assigned To', 'Campaign']))
    for (const gone of ['Bulk AI Call Campaign', 'Auris Connect', 'Site Visit Date']) {
      expect(fields.some((f) => f.startsWith(gone))).toBe(false)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Status' }))
    fireEvent.click(screen.getByLabelText('Active'))
    expect(screen.getByRole('button', { name: /Filters/ })).not.toHaveTextContent('1') // still a draft
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(screen.getByRole('button', { name: /Filters/ })).toHaveTextContent('1')
  })

  it('keeps a created tab on this device, and says so', () => {
    const first = renderAt('/sales/leads')
    fireEvent.click(screen.getByRole('button', { name: /Filters/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Status' }))
    fireEvent.click(screen.getByLabelText('Active'))
    fireEvent.click(screen.getByRole('button', { name: 'Create tab' }))
    expect(screen.getByText('Saved on this device only')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tab name'), { target: { value: 'Active ones' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save tab' }))
    expect(screen.getByRole('tab', { name: /Active ones/ })).toBeInTheDocument()
    first.unmount()
    renderAt('/sales/leads') // a fresh page load
    expect(screen.getByRole('tab', { name: /Active ones/ })).toBeInTheDocument()
  })

  it('keeps the columns chosen with Apply changes after a reload', () => {
    const first = renderAt('/sales/leads')
    const before = headers()
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    expect(screen.getByRole('button', { name: /Columns/ })).toHaveTextContent(/^Columns$/)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' })) // show one more column
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    const after = headers()
    expect(after).toHaveLength(before.length + 1)
    expect(after).toContain('Email')
    first.unmount()
    renderAt('/sales/leads')
    expect(headers()).toEqual(after)
  })

  it('puts Cancel and Reset to work on the draft only', () => {
    renderAt('/sales/leads')
    const before = headers()
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(headers()).toEqual(before)
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(headers()).toContain('Email')
    fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(headers()).toContain('Email') // Reset only changes the draft...
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(headers()).toEqual(before) // ...and Apply keeps it
  })
})

describe('names that changed', () => {
  const statusIs = (value: string) => ({ status: { condition: 'Is', values: [value] } })

  it('keeps a tab saved under the old status name working', () => {
    const tab = {
      id: 'mine',
      entity: 'lead',
      label: 'Visited',
      filters: statusIs('Site visits done'),
    }
    window.localStorage.setItem('sales:customTabs:lead', JSON.stringify([tab]))
    renderAt('/sales/leads')
    const converted = screen.getByRole('tab', { name: /^Converted to Opportunity/ }).textContent
    const count = converted?.replace(/\D/g, '')
    expect(Number(count)).toBeGreaterThan(0)
    expect(screen.getByRole('tab', { name: /^Visited/ })).toHaveTextContent(`Visited${count}`)
  })

  it('keeps a link that filters by Won working', () => {
    const filters = encodeURIComponent(JSON.stringify(statusIs('Won')))
    renderAt(`/sales/opportunities?tab=all&filters=${filters}`)
    expect(screen.getByText(/of 13 results/)).toBeInTheDocument()
  })
})
