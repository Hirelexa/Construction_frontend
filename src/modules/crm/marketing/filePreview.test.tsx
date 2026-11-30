import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AppProviders from '../../../app/AppProviders'
import { startSession } from '../../../shared/auth/session'
import { resetProject } from '../../../shared/project/project'
import { mockApi } from '../../../test/mockApi'
import AssetsLibrary from './AssetsLibrary'
import SpendEntries from './SpendEntries'
import type { SpendItem } from './api'

const saved = vi.hoisted(() => vi.fn())
vi.mock('@shared/utils/download', () => ({ downloadBlob: saved }))

const M = '/projects/pid/marketing'

const ENTRY: SpendItem = {
  id: 'e1',
  sourceId: 's1',
  source: 'Hoardings',
  date: '2026-11-12',
  campaign: 'Gachibowli junction',
  amount: 275000,
  origin: 'manual',
  note: null,
  by: 'Demo Admin',
  voided: false,
  voidReason: null,
  files: 2,
}

const spendDetail = {
  attachments: [
    {
      id: 'f1',
      file_name: 'invoice.pdf',
      content_type: 'application/pdf',
      size_bytes: 120000,
      created_at: '2026-11-12T05:00:00Z',
    },
    {
      id: 'f2',
      file_name: 'receipt.jpg',
      content_type: 'image/jpeg',
      size_bytes: 80000,
      created_at: '2026-11-12T05:00:00Z',
    },
  ],
}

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
      permissions: ['marketing:view', 'marketing:spend', 'marketing:assets'],
    },
    'test-access-token',
    900,
  )
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => `blob:fake/${(blob as Blob).type}`)
  URL.revokeObjectURL = vi.fn()
})

const inApp = (node: React.ReactNode) => render(<AppProviders>{node}</AppProviders>)

describe('invoices and receipts on a spend entry', () => {
  const routes = () =>
    mockApi({
      [`${M}/spend/e1`]: { body: spendDetail },
      [`${M}/spend/e1/attachments/f1`]: {
        body: 'pdf',
        headers: { 'Content-Type': 'application/pdf' },
      },
      [`${M}/spend/e1/attachments/f2`]: { body: 'jpg', headers: { 'Content-Type': 'image/jpeg' } },
    })

  it('shows the paperclip as a button that lists the files, each with Preview and Download', async () => {
    routes()
    inApp(
      <SpendEntries
        projectId="pid"
        rows={[ENTRY]}
        loading={false}
        canVoid={false}
        onVoid={() => undefined}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'View 2 attached files' }))
    const list = await screen.findByRole('list', { name: 'Attached files' })
    expect(within(list).getByText('invoice.pdf')).toBeInTheDocument()
    expect(within(list).getByText('receipt.jpg')).toBeInTheDocument()

    fireEvent.click(within(list).getByRole('button', { name: 'Preview receipt.jpg' }))
    expect(await screen.findByRole('img', { name: 'receipt.jpg' })).toHaveAttribute(
      'src',
      'blob:fake/image/jpeg',
    )
  })

  it('previews a PDF invoice and downloads a file with its own name', async () => {
    routes()
    inApp(
      <SpendEntries
        projectId="pid"
        rows={[ENTRY]}
        loading={false}
        canVoid={false}
        onVoid={() => undefined}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'View 2 attached files' }))
    const list = await screen.findByRole('list', { name: 'Attached files' })
    fireEvent.click(within(list).getByRole('button', { name: 'Preview invoice.pdf' }))
    expect(await screen.findByTitle('Preview of invoice.pdf')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() =>
      expect(screen.queryByTitle('Preview of invoice.pdf')).not.toBeInTheDocument(),
    )
    // Escape closed only the preview: the list of files is still there.
    expect(screen.getByRole('list', { name: 'Attached files' })).toBeInTheDocument()

    fireEvent.click(within(list).getByRole('button', { name: 'Download invoice.pdf' }))
    await waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
    expect(saved.mock.calls[0]![0]).toBe('invoice.pdf')
  })

  it('keeps showing only the count when the project is not known', () => {
    routes()
    inApp(<SpendEntries rows={[ENTRY]} loading={false} canVoid={false} onVoid={() => undefined} />)
    expect(screen.queryByRole('button', { name: /attached files/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText('2 files')).toBeInTheDocument()
  })
})

describe('marketing assets library', () => {
  const ASSET = {
    id: 'a1',
    file_name: 'hoarding.png',
    content_type: 'image/png',
    size_bytes: 2048,
    created_at: '2026-11-30T05:00:00Z',
  }

  const open = () => {
    mockApi({
      [`${M}/assets?offset=0&limit=50&source_id=s1`]: { body: { items: [ASSET], total: 1 } },
      [`${M}/assets/a1/file`]: { body: 'png', headers: { 'Content-Type': 'image/png' } },
      [`${M}/assets/a1/link`]: {
        body: { url: null, download_url: null, content_type: 'image/png', file_name: 'x' },
      },
    })
    inApp(
      <AssetsLibrary
        open
        projectId="pid"
        sourceId="s1"
        channelName="Hoardings"
        canManage
        onClose={() => undefined}
      />,
    )
  }

  it('previews an uploaded asset', async () => {
    open()
    fireEvent.click(await screen.findByRole('button', { name: 'Preview hoarding.png' }))
    expect(await screen.findByRole('img', { name: 'hoarding.png' })).toHaveAttribute(
      'src',
      'blob:fake/image/png',
    )
  })

  it('shows a picture and a Preview of the file chosen to upload, before uploading it', async () => {
    open()
    await screen.findByRole('button', { name: 'Preview hoarding.png' })
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const chosen = new File([new Uint8Array(1024)], 'image_jpeg.jpg', { type: 'image/jpeg' })
    fireEvent.change(input, { target: { files: [chosen] } })
    const row = within(await screen.findByRole('list', { name: 'Chosen file' }))
    fireEvent.click(row.getByRole('button', { name: 'Preview image_jpeg.jpg' }))
    expect(row.getByRole('img', { name: 'image_jpeg.jpg' })).toHaveAttribute(
      'src',
      'blob:fake/image/jpeg',
    )
    expect(screen.getByRole('button', { name: 'Upload asset' })).toBeEnabled()
    fireEvent.click(row.getByRole('button', { name: 'Remove image_jpeg.jpg' }))
    expect(screen.queryByRole('list', { name: 'Chosen file' })).not.toBeInTheDocument()
  })
})
