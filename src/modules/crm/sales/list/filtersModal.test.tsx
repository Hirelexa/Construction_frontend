import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { FilterState } from '../types'
import { withData } from './filtering'
import FiltersModal from './FiltersModal'
import type { FilterDef } from './listTypes'

type Row = { source: string; owner?: string; note?: string; yes?: boolean }

const DEFS: FilterDef<Row>[] = [
  {
    id: 'source',
    label: 'Source',
    type: 'enum',
    options: ['Digital', 'Manual'],
    get: (r) => r.source,
  },
  {
    id: 'owner',
    label: 'Assigned To',
    type: 'enum',
    options: ['Asha', 'Ravi'],
    get: (r) => r.owner,
  },
  { id: 'note', label: 'Note', type: 'text', get: (r) => r.note },
  { id: 'never', label: 'Never filled', type: 'text', get: () => undefined },
]

function setup(value: FilterState = {}, defs = DEFS) {
  const fns = { onClose: vi.fn(), onApply: vi.fn(), onCreateTab: vi.fn(), onManage: vi.fn() }
  render(<FiltersModal open defs={defs} value={value} {...fns} />)
  return fns
}

const apply = () => screen.getByRole('button', { name: 'Apply changes' })

describe('Filters modal', () => {
  it('has two panes: the fields (with a search) and the chosen field with its condition and values', () => {
    setup()
    expect(screen.getByText('FILTER BY')).toBeInTheDocument()
    const fields = within(screen.getByRole('list', { name: 'Filter fields' }))
    expect(fields.getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Source',
      'Assigned To',
      'Note',
      'Never filled',
    ])
    expect(screen.getByLabelText('Condition')).toHaveValue('Is')
    expect(screen.getByRole('checkbox', { name: 'Select All' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Digital' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search filters'), { target: { value: 'assig' } })
    expect(fields.getAllByRole('button').map((b) => b.textContent)).toEqual(['Assigned To'])
    fireEvent.click(fields.getByRole('button', { name: 'Assigned To' }))
    expect(screen.getByRole('checkbox', { name: 'Ravi' })).toBeInTheDocument()
  })

  it('searches the values of a field', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Search...'), { target: { value: 'man' } })
    expect(screen.getByRole('checkbox', { name: 'Manual' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Digital' })).not.toBeInTheDocument()
  })

  it('keeps Apply changes off until something changes, and off again when it is changed back', () => {
    const { onApply } = setup()
    expect(apply()).toBeDisabled()
    expect(screen.queryByText('Unapplied changes')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Digital' }))
    expect(apply()).toBeEnabled()
    expect(screen.getByText('Unapplied changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Digital' }))
    expect(apply()).toBeDisabled()
    // the condition counts as a change too
    fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'Is not' } })
    expect(apply()).toBeEnabled()
    fireEvent.change(screen.getByLabelText('Condition'), { target: { value: 'Is' } })
    expect(apply()).toBeDisabled()
    expect(onApply).not.toHaveBeenCalled()
  })

  it('applies the draft with Apply changes', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select All' }))
    expect(screen.getByRole('checkbox', { name: 'Digital' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Manual' })).toBeChecked()
    expect(apply()).toBeEnabled()
    fireEvent.click(apply())
    expect(onApply).toHaveBeenCalledWith({
      source: { condition: 'Is', values: ['Digital', 'Manual'] },
    })
  })

  it('shows a count beside each field that has a choice in the draft', () => {
    setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Digital' }))
    expect(screen.getByRole('button', { name: /^Source/ })).toHaveTextContent('1')
  })

  it('throws the draft away on Discard, and on the close button', () => {
    const { onClose, onApply } = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Digital' }))
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(onApply).not.toHaveBeenCalled()
  })

  it('clears every choice in the draft, and Clear is off when there is nothing to clear', () => {
    const { onApply } = setup({ source: { condition: 'Is', values: ['Digital'] } })
    expect(apply()).toBeDisabled() // what is applied is what is shown
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByRole('checkbox', { name: 'Digital' })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled()
    expect(apply()).toBeEnabled() // removing the applied filter is a change
    fireEvent.click(apply())
    expect(onApply).toHaveBeenCalledWith({})
  })

  it('has Clear switched off at the start', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled()
  })

  it('creates a tab from the draft and says it is kept on this device only', () => {
    const { onCreateTab } = setup()
    expect(screen.getByRole('button', { name: 'Create tab' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Manual' }))
    fireEvent.click(screen.getByRole('button', { name: 'Create tab' }))
    expect(screen.getByText('Saved on this device only')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tab name'), { target: { value: 'Manual leads' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save tab' }))
    expect(onCreateTab).toHaveBeenCalledWith('Manual leads', {
      source: { condition: 'Is', values: ['Manual'] },
    })
  })

  it('opens Manage filters', () => {
    const { onManage } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Manage filters' }))
    expect(onManage).toHaveBeenCalled()
  })

  it('says so when there is nothing to filter by', () => {
    setup({}, [])
    expect(screen.getByText(/nothing to filter by/)).toBeInTheDocument()
    expect(apply()).toBeDisabled()
  })

  it('takes a text filter', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Note' }))
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'call back' } })
    fireEvent.click(apply())
    expect(onApply).toHaveBeenCalledWith({ note: { condition: 'Is', values: ['call back'] } })
  })
})

describe('the filters offered for some rows', () => {
  const rows: Row[] = [
    { source: 'Hoardings', owner: 'Ravi', note: '' },
    { source: 'Google Ads', owner: undefined, note: undefined },
    { source: 'Hoardings', owner: 'Asha' },
  ]

  it('leaves out a filter that no row has a value for', () => {
    expect(withData(DEFS, rows).map((d) => d.id)).toEqual(['source', 'owner'])
  })

  it('lists the values found in the rows: known ones in their order, then the others A to Z', () => {
    const [source, owner] = withData(DEFS, rows)
    expect(source.options).toEqual(['Google Ads', 'Hoardings']) // neither is in the fixed list
    expect(owner.options).toEqual(['Asha', 'Ravi'])
    const known = withData(DEFS, [{ source: 'Manual' }, { source: 'Digital' }, { source: 'Zed' }])
    expect(known[0].options).toEqual(['Digital', 'Manual', 'Zed'])
  })

  it('offers nothing when there are no rows', () => {
    expect(withData(DEFS, [])).toEqual([])
  })
})
