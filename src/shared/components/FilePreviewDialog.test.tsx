import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import FilePreviewDialog from './FilePreviewDialog'

const saved = vi.hoisted(() => vi.fn())
vi.mock('../utils/download', () => ({ downloadBlob: saved }))

beforeEach(() => {
  saved.mockClear()
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => `blob:fake/${(blob as Blob).type}`)
  URL.revokeObjectURL = vi.fn()
})

const open = (load: () => Promise<Blob>, onClose = vi.fn()) =>
  render(
    <FilePreviewDialog
      title="agreement.pdf"
      subtitle="Signed agreement"
      cacheKey="doc-1"
      load={load}
      onClose={onClose}
    />,
  )

describe('FilePreviewDialog', () => {
  it('loads a PDF and shows it in a frame, with Download and Close', async () => {
    open(() => Promise.resolve(new Blob(['%PDF'], { type: 'application/pdf' })))
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(await screen.findByTitle('Preview of agreement.pdf')).toHaveAttribute(
      'src',
      'blob:fake/application/pdf',
    )
    expect(screen.getByText('Signed agreement')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Download' }))
    expect(saved).toHaveBeenCalledWith('agreement.pdf', expect.any(Blob))
  })

  it('shows an image', async () => {
    open(() => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' })))
    expect(await screen.findByRole('img', { name: 'agreement.pdf' })).toHaveAttribute(
      'src',
      'blob:fake/image/jpeg',
    )
  })

  it('says why a file cannot be opened, and offers no download', async () => {
    open(() =>
      Promise.reject(
        new ApiError(409, 'document_not_ready', 'The file is still being checked for viruses.'),
      ),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not open the file: The file is still being checked for viruses.',
    )
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument()
  })

  it('offers a download for a kind of file it cannot show', async () => {
    open(() => Promise.resolve(new Blob(['a,b'], { type: 'text/csv' })))
    expect(await screen.findByText('No preview is available for this kind of file.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Download it instead' }))
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
  })

  it('closes with Escape', async () => {
    const onClose = vi.fn()
    open(() => Promise.resolve(new Blob(['x'], { type: 'image/png' })), onClose)
    await screen.findByRole('img', { name: 'agreement.pdf' })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})
