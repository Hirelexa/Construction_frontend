import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { Drawer, Modal } from './index'

/** A click on the dimmed area: the press and the release both land on it. */
function clickOutside() {
  const backdrop = screen.getAllByRole('dialog')[0].parentElement as HTMLElement
  fireEvent.mouseDown(backdrop)
  fireEvent.click(backdrop)
}

const asked = () => screen.queryByRole('alertdialog', { name: 'Discard your changes?' })

/** A drawer with a form that can be saved and closed, a control that saves itself, and a dialog. */
function Panel({ onClose }: { onClose: () => void }) {
  const [editing, setEditing] = useState(true)
  const [inner, setInner] = useState(false)
  return (
    <Drawer open onClose={onClose} title="Booking">
      {editing && (
        <>
          <input aria-label="Reason" />
          <button onClick={() => setEditing(false)}>Save</button>
        </>
      )}
      <div data-saves-itself>
        <input type="checkbox" aria-label="Signed" />
      </div>
      <button onClick={() => setInner(true)}>Open dialog</button>
      <Modal open={inner} onClose={() => setInner(false)} title="Inner">
        <input aria-label="Inner field" />
      </Modal>
    </Drawer>
  )
}

describe('Drawer, closing by a click outside', () => {
  it('closes at once when nothing was edited', () => {
    const onClose = vi.fn()
    render(<Panel onClose={onClose} />)
    clickOutside()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('asks while a typed-in field is still unsaved', () => {
    const onClose = vi.fn()
    render(<Panel onClose={onClose} />)
    fireEvent.input(screen.getByLabelText('Reason'), { target: { value: 'Changed mind' } })
    clickOutside()
    expect(asked()).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('does not ask once the form was saved and closed', () => {
    const onClose = vi.fn()
    render(<Panel onClose={onClose} />)
    fireEvent.input(screen.getByLabelText('Reason'), { target: { value: 'Changed mind' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    clickOutside()
    expect(asked()).toBeNull()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('does not count a control that saves itself', () => {
    const onClose = vi.fn()
    render(<Panel onClose={onClose} />)
    fireEvent.input(screen.getByLabelText('Signed'))
    clickOutside()
    expect(asked()).toBeNull()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('does not count typing in a dialog that was opened on top and closed', () => {
    const onClose = vi.fn()
    render(<Panel onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }))
    fireEvent.input(screen.getByLabelText('Inner field'), { target: { value: 'x' } })
    const inner = screen.getByRole('dialog', { name: 'Inner' })
    fireEvent.click(within(inner).getByRole('button', { name: 'Close' }))
    clickOutside()
    expect(asked()).toBeNull()
    expect(onClose).toHaveBeenCalledOnce()
  })
})
