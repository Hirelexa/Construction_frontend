import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChosenFile } from './ChosenFile'

const png = () => new File([new Uint8Array(2048)], 'site-plan.png', { type: 'image/png' })
const pdf = () =>
  new File([new Uint8Array(3 * 1048576)], 'brochure.pdf', { type: 'application/pdf' })
const sheet = () => new File(['a,b'], 'prices.csv', { type: 'text/csv' })

let created: string[]
let revoked: string[]

beforeEach(() => {
  created = []
  revoked = []
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    const url = `blob:fake/${created.length}-${(blob as Blob).type}`
    created.push(url)
    return url
  })
  URL.revokeObjectURL = vi.fn((url: string) => void revoked.push(url))
})

afterEach(() => vi.restoreAllMocks())

const show = (file: File, onRemove = vi.fn()) =>
  render(
    <ul>
      <ChosenFile file={file} onRemove={onRemove} />
    </ul>,
  )

describe('ChosenFile', () => {
  it('shows the name, the size and a small picture of an image', () => {
    const { container } = show(png())
    expect(screen.getByText('site-plan.png')).toBeInTheDocument()
    expect(screen.getByText('2 KB')).toBeInTheDocument()
    const thumb = container.querySelector('img')!
    expect(thumb).toHaveAttribute('src', expect.stringContaining('blob:fake/'))
    expect(thumb).toHaveAttribute('aria-hidden', 'true')
  })

  it('opens the image large, right there, and hides it again', () => {
    show(png())
    expect(screen.queryByRole('img', { name: 'site-plan.png' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Preview site-plan.png' }))
    expect(screen.getByRole('img', { name: 'site-plan.png' })).toHaveAttribute(
      'src',
      expect.stringContaining('image/png'),
    )
    const hide = screen.getByRole('button', { name: 'Hide preview of site-plan.png' })
    expect(hide).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(hide)
    expect(screen.queryByRole('img', { name: 'site-plan.png' })).not.toBeInTheDocument()
  })

  it('shows a PDF in a frame, with an icon and its size in MB', () => {
    const { container } = show(pdf())
    expect(screen.getByText('3.0 MB')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull() // no picture to make for a PDF
    fireEvent.click(screen.getByRole('button', { name: 'Preview brochure.pdf' }))
    const frame = screen.getByTitle('Preview of brochure.pdf')
    expect(frame.tagName).toBe('IFRAME')
    expect(frame).toHaveAttribute('src', expect.stringContaining('application/pdf'))
  })

  it('offers no preview for a kind of file the browser cannot show', () => {
    show(sheet())
    expect(screen.getByText('prices.csv')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Preview/ })).not.toBeInTheDocument()
  })

  it('removes the file when asked', () => {
    const onRemove = vi.fn()
    show(png(), onRemove)
    fireEvent.click(screen.getByRole('button', { name: 'Remove site-plan.png' }))
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it('frees the addresses it made when it goes away', () => {
    const { unmount } = show(png())
    fireEvent.click(screen.getByRole('button', { name: 'Preview site-plan.png' }))
    const made = [...created]
    expect(made.length).toBeGreaterThan(0)
    unmount()
    for (const url of made) expect(revoked).toContain(url)
  })
})
