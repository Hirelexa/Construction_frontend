import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import FilePreviewDialog from '../components/FilePreviewDialog'
import { startSession } from '../auth/session'
import { mockApi } from '../../test/mockApi'
import { isRemote, openFile, saveFile } from './fileSource'

const saved = vi.hoisted(() => vi.fn())
vi.mock('./download', () => ({ downloadBlob: saved }))

const LINK = {
  url: 'https://files.example.test/t/documents/a/b?X-Amz-Expires=120&response-content-disposition=inline',
  download_url:
    'https://files.example.test/t/documents/a/b?X-Amz-Expires=120&response-content-disposition=attachment',
  content_type: 'image/png',
  file_name: 'site-plan.png',
  expires_at: '2026-11-30T12:00:00Z',
}

beforeEach(() => {
  saved.mockClear()
  window.localStorage.clear()
  startSession(
    {
      id: 'u1',
      name: 'Praveena K',
      email: 'praveena@example.com',
      roleLabel: 'Administrator',
      organization: 'Demo Constructions',
      projects: 'All projects',
      permissions: ['inventory:view'],
    },
    'test-access-token',
    900,
  )
  URL.createObjectURL = vi.fn(() => 'blob:fake')
  URL.revokeObjectURL = vi.fn()
})

const stream = () => vi.fn(() => Promise.resolve(new Blob(['bytes'], { type: 'application/pdf' })))

describe('openFile: a direct link for normal files, the API stream for sensitive ones', () => {
  it('uses the link when the server gives one, and never streams', async () => {
    mockApi({ '/x/1/link': { body: LINK } })
    const load = stream()
    const file = await openFile('/x/1/link', load)
    expect(isRemote(file)).toBe(true)
    expect(file).toEqual({
      url: LINK.url,
      downloadUrl: LINK.download_url,
      contentType: 'image/png',
      fileName: 'site-plan.png',
    })
    expect(load).not.toHaveBeenCalled()
  })

  it('streams when the file is sensitive (the server answers with no link)', async () => {
    mockApi({ '/x/1/link': { body: { ...LINK, url: null, download_url: null } } })
    const load = stream()
    const file = await openFile('/x/1/link', load)
    expect(isRemote(file)).toBe(false)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('streams when the link route fails or does not exist, so older servers keep working', async () => {
    mockApi({}) // every request is unexpected
    const load = stream()
    expect(isRemote(await openFile('/x/1/link', load))).toBe(false)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('shows the real reason when neither way can open the file', async () => {
    mockApi({ '/x/1/link': { status: 409, body: { error: { code: 'x', message: 'Waiting' } } } })
    const failing = vi.fn(() => Promise.reject(new Error('still being checked')))
    await expect(openFile('/x/1/link', failing)).rejects.toThrow('still being checked')
  })
})

describe('saveFile', () => {
  it('downloads a held file with its name', () => {
    const blob = new Blob(['x'], { type: 'application/pdf' })
    saveFile('a.pdf', blob)
    expect(saved).toHaveBeenCalledWith('a.pdf', blob)
  })

  it('follows the saving link of a linked file', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    const anchors: HTMLAnchorElement[] = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = create(tag)
      if (tag === 'a') anchors.push(el as HTMLAnchorElement)
      return el
    })
    saveFile('plan.png', {
      url: LINK.url,
      downloadUrl: LINK.download_url,
      contentType: 'image/png',
      fileName: 'plan.png',
    })
    expect(click).toHaveBeenCalledTimes(1)
    expect(anchors[0]!.href).toBe(LINK.download_url)
    expect(anchors[0]!.download).toBe('plan.png')
    expect(saved).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })
})

describe('FilePreviewDialog with a linked file', () => {
  it('shows the file from its link, with no copy held in the page', async () => {
    render(
      <FilePreviewDialog
        title="site-plan.png"
        cacheKey="linked-1"
        load={() =>
          Promise.resolve({
            url: LINK.url,
            downloadUrl: LINK.download_url,
            contentType: 'image/png',
            fileName: 'site-plan.png',
          })
        }
        onClose={() => undefined}
      />,
    )
    expect(await screen.findByRole('img', { name: 'site-plan.png' })).toHaveAttribute(
      'src',
      LINK.url,
    )
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('shows a linked PDF in a frame', async () => {
    render(
      <FilePreviewDialog
        title="brochure.pdf"
        cacheKey="linked-2"
        load={() =>
          Promise.resolve({
            url: 'https://files.example.test/brochure',
            downloadUrl: 'https://files.example.test/brochure?dl',
            contentType: 'application/pdf',
            fileName: 'brochure.pdf',
          })
        }
        onClose={() => undefined}
      />,
    )
    await waitFor(() => expect(screen.getByTitle('Preview of brochure.pdf')).toBeInTheDocument())
    expect(screen.getByTitle('Preview of brochure.pdf')).toHaveAttribute(
      'src',
      'https://files.example.test/brochure',
    )
  })
})
