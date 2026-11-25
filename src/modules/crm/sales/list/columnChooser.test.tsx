import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ColumnChooser from './ColumnChooser'

const ALL = [
  { id: 'name', header: 'Name', defaultVisible: true },
  { id: 'source', header: 'Source', defaultVisible: true },
  { id: 'campaign', header: 'Campaign', defaultVisible: true },
  { id: 'email', header: 'Email', defaultVisible: false },
]

function setup(visible = ['name', 'source', 'campaign']) {
  const onChange = vi.fn()
  render(<ColumnChooser all={ALL} visible={visible} onChange={onChange} />)
  const open = () => fireEvent.click(screen.getByRole('button', { name: /Columns/ }))
  open()
  return { onChange, open }
}

const order = () =>
  within(screen.getByRole('list', { name: 'Columns' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)

afterEach(() => {
  // jsdom has no layout, so tests that drag install their own elementFromPoint
  Reflect.deleteProperty(document, 'elementFromPoint')
})

describe('Columns chooser', () => {
  it('says how it works, pins Name first and offers every other column with a drag handle', () => {
    setup()
    expect(screen.getByText('Tick to show, drag to reorder.')).toBeInTheDocument()
    const name = screen.getByRole('checkbox', { name: 'Name' })
    expect(name).toBeChecked()
    expect(name).toBeDisabled() // it cannot be hidden
    expect(screen.queryByRole('button', { name: 'Reorder Name' })).not.toBeInTheDocument()
    expect(order()).toEqual(['Source', 'Campaign', 'Email'])
    expect(screen.getByRole('button', { name: 'Reorder Email' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Move .* (up|down)/ })).not.toBeInTheDocument()
  })

  it('reorders with Alt and the arrow keys, says so, and applies only on Apply', () => {
    const { onChange } = setup()
    const handle = screen.getByRole('button', { name: 'Reorder Campaign' })
    fireEvent.keyDown(handle, { key: 'ArrowUp', altKey: true })
    expect(order()).toEqual(['Campaign', 'Source', 'Email'])
    expect(screen.getByRole('status')).toHaveTextContent('Campaign moved to position 1 of 3')
    expect(onChange).not.toHaveBeenCalled() // still a draft
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(onChange).toHaveBeenCalledWith(['name', 'campaign', 'source'])
    expect(screen.queryByText('Tick to show, drag to reorder.')).not.toBeInTheDocument() // closed
  })

  it('ignores the arrow keys without Alt, and at the ends of the list', () => {
    setup()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Source' }), { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Source' }), {
      key: 'ArrowUp',
      altKey: true,
    })
    expect(order()).toEqual(['Source', 'Campaign', 'Email'])
  })

  it('reorders by dragging a handle over another row', () => {
    const { onChange } = setup()
    const rows = within(screen.getByRole('list', { name: 'Columns' })).getAllByRole('listitem')
    document.elementFromPoint = () => rows[1] // the pointer is over Campaign
    const handle = screen.getByRole('button', { name: 'Reorder Source' })
    fireEvent.pointerDown(handle, { button: 0, pointerId: 1 })
    fireEvent.pointerMove(handle, { clientX: 10, clientY: 60, pointerId: 1 })
    fireEvent.pointerUp(handle, { pointerId: 1 })
    expect(order()).toEqual(['Campaign', 'Source', 'Email'])
    fireEvent.pointerMove(handle, { clientX: 10, clientY: 90, pointerId: 1 }) // released: no more moves
    expect(order()).toEqual(['Campaign', 'Source', 'Email'])
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(onChange).toHaveBeenCalledWith(['name', 'campaign', 'source'])
  })

  it('ticks columns on and off, and shows ticked ones in the dragged order', () => {
    const { onChange } = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Source' })) // hide
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' })) // show
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(onChange).toHaveBeenCalledWith(['name', 'campaign', 'email'])
  })

  it('throws the draft away on Cancel, and again when it is opened next time', () => {
    const { onChange, open } = setup()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Campaign' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onChange).not.toHaveBeenCalled()
    open()
    expect(screen.getByRole('checkbox', { name: 'Campaign' })).toBeChecked()
    // closing by clicking away discards as well
    fireEvent.click(screen.getByRole('checkbox', { name: 'Campaign' }))
    fireEvent.mouseDown(document.body)
    open()
    expect(screen.getByRole('checkbox', { name: 'Campaign' })).toBeChecked()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('puts the defaults back in the draft on Reset, and keeps them only if applied', () => {
    const { onChange } = setup(['name', 'email', 'campaign'])
    expect(order()).toEqual(['Email', 'Campaign', 'Source'])
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(order()).toEqual(['Source', 'Campaign', 'Email'])
    expect(screen.getByRole('checkbox', { name: 'Email' })).not.toBeChecked()
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Apply changes' }))
    expect(onChange).toHaveBeenCalledWith(['name', 'source', 'campaign'])
  })

  it('searches the columns, including the pinned one', () => {
    setup()
    fireEvent.change(screen.getByLabelText('Search columns'), { target: { value: 'ema' } })
    expect(order()).toEqual(['Email'])
    expect(screen.queryByRole('checkbox', { name: 'Name' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Search columns'), { target: { value: 'zzz' } })
    expect(screen.getByText('No columns match.')).toBeInTheDocument()
  })

  it('keeps Apply changes off until something changes, and off again when it is changed back', () => {
    const { onChange } = setup()
    const apply = screen.getByRole('button', { name: 'Apply changes' })
    expect(apply).toBeDisabled()
    expect(screen.queryByText('Unapplied changes')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' }))
    expect(apply).toBeEnabled()
    expect(screen.getByText('Unapplied changes')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Email' })) // back to how it was
    expect(apply).toBeDisabled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Campaign' }), {
      key: 'ArrowUp',
      altKey: true,
    })
    expect(apply).toBeEnabled()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Reorder Campaign' }), {
      key: 'ArrowDown',
      altKey: true,
    })
    expect(apply).toBeDisabled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('has a plain Columns button, with no badge or count', () => {
    setup()
    expect(screen.getByRole('button', { name: /Columns/ })).toHaveTextContent(/^Columns$/)
  })
})
