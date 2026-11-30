import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi } from '../../../test/mockApi'
import MediaFiles from './MediaFiles'
import { AddMediaDrawer } from './MediaParts'
import type { Media } from './mediaApi'

const saved = vi.hoisted(() => vi.fn())
vi.mock('@shared/utils/download', () => ({ downloadBlob: saved }))

const media = (over: Partial<Media>): Media => ({
  id: 'm1',
  kind: 'site_layout',
  fileName: 'site-plan.png',
  contentType: 'image/png',
  sizeBytes: 2048,
  scan: 'clean',
  unitId: null,
  description: null,
  uploadedAt: '2026-11-30T05:00:00Z',
  ...over,
})
const IMAGE = media({})
const PDF = media({
  id: 'm2',
  fileName: 'brochure.pdf',
  contentType: 'application/pdf',
  sizeBytes: 3 * 1048576,
})
const PENDING = media({ id: 'm3', fileName: 'new-plan.png', scan: 'pending' })

const P = '/projects/pid/inventory-media'
const NO_LINK = {
  body: { url: null, download_url: null, content_type: 'image/png', file_name: 'x' },
}
const files = () =>
  mockApi({
    [`${P}/m1/download`]: { body: 'png', headers: { 'Content-Type': 'image/png' } },
    [`${P}/m2/download`]: { body: 'pdf', headers: { 'Content-Type': 'application/pdf' } },
    // Storage without links (or a sensitive file): the server answers "no link", so it is streamed.
    [`${P}/m1/link`]: NO_LINK,
    [`${P}/m2/link`]: NO_LINK,
  })

beforeEach(() => {
  saved.mockClear()
  window.localStorage.clear()
  resetProject()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:view', 'inventory:open'],
    },
    'test-access-token',
    900,
  )
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => `blob:fake/${(blob as Blob).type}`)
  URL.revokeObjectURL = vi.fn()
})

const list = (items: Media[]) =>
  render(
    <AppProviders>
      <MediaFiles projectId="pid" items={items} canEdit onChanged={() => undefined} />
    </AppProviders>,
  )

describe('media list: preview and download', () => {
  it('previews a PDF inside the app instead of a new browser tab', async () => {
    files()
    const open = vi.spyOn(window, 'open')
    list([IMAGE, PDF])
    fireEvent.click(screen.getByRole('button', { name: 'Preview brochure.pdf' }))
    const dialog = await screen.findByRole('dialog', { name: 'brochure.pdf' })
    const frame = await within(dialog).findByTitle('Preview of brochure.pdf')
    expect(frame).toHaveAttribute('src', 'blob:fake/application/pdf')
    expect(open).not.toHaveBeenCalled()
  })

  it('previews an image, and steps between the images and PDFs of the list', async () => {
    files()
    list([IMAGE, PDF])
    fireEvent.click(screen.getByRole('button', { name: 'Preview site-plan.png' }))
    const dialog = await screen.findByRole('dialog', { name: 'site-plan.png' })
    expect(await within(dialog).findByRole('img', { name: 'site-plan.png' })).toHaveAttribute(
      'src',
      'blob:fake/image/png',
    )
    expect(within(dialog).getByText('1 of 2')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: /Next/ }))
    expect(await within(dialog).findByTitle('Preview of brochure.pdf')).toBeInTheDocument()
  })

  it('opens a preview by clicking the file name as well', async () => {
    files()
    list([IMAGE])
    fireEvent.click(screen.getByText('site-plan.png'))
    expect(await screen.findByRole('dialog', { name: 'site-plan.png' })).toBeInTheDocument()
  })

  it('downloads the file with its own name', async () => {
    files()
    list([PDF])
    fireEvent.click(screen.getByRole('button', { name: 'Download brochure.pdf' }))
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
    expect(saved.mock.calls[0]![0]).toBe('brochure.pdf')
    expect((saved.mock.calls[0]![1] as Blob).type).toBe('application/pdf')
  })

  it('keeps preview and download off until the virus check has passed', () => {
    files()
    list([PENDING])
    expect(screen.getByRole('button', { name: 'Preview new-plan.png' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Download new-plan.png' })).toBeDisabled()
    expect(screen.getByText('Being checked')).toBeInTheDocument()
  })
})

describe('Add media drawer: checking a file before it is uploaded', () => {
  it('shows a picture and a Preview for each chosen file', () => {
    mockApi({})
    render(
      <AppProviders>
        <AddMediaDrawer
          open
          projectId="pid"
          unit={{ id: 'u1', number: 'A-101' }}
          kinds={['drawing', 'site_layout', 'media_other']}
          onClose={() => undefined}
          onSaved={() => undefined}
        />
      </AppProviders>,
    )
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const image = new File([new Uint8Array(1024)], 'image_jpeg.jpg', { type: 'image/jpeg' })
    const pdf = new File([new Uint8Array(1024)], 'plan.pdf', { type: 'application/pdf' })
    fireEvent.change(input, { target: { files: [image, pdf] } })

    const chosen = screen.getByRole('list', { name: 'Chosen files' })
    expect(within(chosen).getAllByRole('listitem')).toHaveLength(2)
    fireEvent.click(within(chosen).getByRole('button', { name: 'Preview image_jpeg.jpg' }))
    expect(within(chosen).getByRole('img', { name: 'image_jpeg.jpg' })).toHaveAttribute(
      'src',
      'blob:fake/image/jpeg',
    )
    fireEvent.click(within(chosen).getByRole('button', { name: 'Preview plan.pdf' }))
    expect(within(chosen).getByTitle('Preview of plan.pdf')).toBeInTheDocument()
    // Removing still works, and takes its preview with it.
    fireEvent.click(within(chosen).getByRole('button', { name: 'Remove image_jpeg.jpg' }))
    expect(within(chosen).getAllByRole('listitem')).toHaveLength(1)
    expect(within(chosen).queryByRole('img', { name: 'image_jpeg.jpg' })).not.toBeInTheDocument()
  })
})
