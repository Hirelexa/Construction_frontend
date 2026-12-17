/**
 * Drawings, site layouts, the parking layout and other described pictures of a project, stored by the server under
 * `/projects/{id}/inventory-media`. A drawing belongs to one flat; the rest belong to the whole
 * project, and an "other" picture says in a description what it shows. Same limits as every project file: a PDF, PNG or JPEG of up
 * to 10 MB, served only once the virus scan has passed.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { openFile, type FileSource } from '@shared/utils/fileSource'

export type MediaKind = 'drawing' | 'site_layout' | 'parking_layout' | 'media_other'

export const DESCRIPTION_MAX = 500

export const KIND_LABEL: Record<MediaKind, string> = {
  drawing: 'Drawing',
  site_layout: 'Site layout',
  parking_layout: 'Parking layout',
  media_other: 'Other',
}

export const MEDIA_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const
export const MEDIA_MAX_BYTES = 10 * 1024 * 1024
export const MEDIA_MAX_COUNT = 7

type ApiMedia = {
  id: string
  doc_type: MediaKind
  file_name: string
  content_type: string
  size_bytes: number
  scan_status: 'pending' | 'clean' | 'infected'
  unit_id: string | null
  description: string | null
  created_at: string
}

export type Media = {
  id: string
  kind: MediaKind
  fileName: string
  contentType: string
  sizeBytes: number
  scan: ApiMedia['scan_status']
  unitId: string | null
  /** What an "other" picture shows; empty for the other kinds. */
  description: string | null
  uploadedAt: string
}

const toMedia = (m: ApiMedia): Media => ({
  id: m.id,
  kind: m.doc_type,
  fileName: m.file_name,
  contentType: m.content_type,
  sizeBytes: m.size_bytes,
  scan: m.scan_status,
  unitId: m.unit_id,
  description: m.description,
  uploadedAt: m.created_at,
})

export const isImage = (m: Pick<Media, 'contentType'>): boolean =>
  m.contentType.startsWith('image/')

export const fileSize = (b: number): string =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

/** A reason the file cannot be uploaded, or null. Mirrors the server's limits. */
export function mediaProblem(file: File): string | null {
  if (!(MEDIA_TYPES as readonly string[]).includes(file.type))
    return `${file.name}: only PDF, PNG or JPEG files can be added.`
  if (file.size === 0) return `${file.name}: the file is empty.`
  if (file.size > MEDIA_MAX_BYTES) return `${file.name}: the file is larger than 10 MB.`
  return null
}

/** The files of one kind; for drawings, those of the flat `unitId`. */
export async function listMedia(
  projectId: string,
  kind: MediaKind,
  unitId?: string,
): Promise<Media[]> {
  const items: ApiMedia[] = []
  let cursor: string | null = null
  // 20 a request; the list pages by cursor until the server says there is no more.
  do {
    const query = new URLSearchParams({ kind, limit: '20' })
    if (unitId) query.set('unit_id', unitId)
    if (cursor) query.set('cursor', cursor)
    const page: { items: ApiMedia[]; next_cursor?: string | null } = await authedFetch(
      `/projects/${projectId}/inventory-media?${query.toString()}`,
    )
    items.push(...page.items)
    cursor = page.items.length > 0 ? (page.next_cursor ?? null) : null
  } while (cursor)
  return items.map(toMedia)
}

/** Upload the files one by one. Returns the names that failed with the reason for each. */
export async function uploadMedia(
  projectId: string,
  kind: MediaKind,
  unitId: string | undefined,
  files: readonly File[],
  description: string | undefined,
  failure: (error: unknown) => string,
): Promise<{ name: string; why: string }[]> {
  const failed: { name: string; why: string }[] = []
  for (const file of files) {
    const form = new FormData()
    form.append('file', file)
    form.append('doc_type', kind)
    if (kind === 'drawing' && unitId) form.append('unit_id', unitId)
    if (kind === 'media_other' && description) form.append('description', description)
    try {
      await authedFetch(`/projects/${projectId}/inventory-media`, { method: 'POST', body: form })
    } catch (error) {
      failed.push({ name: file.name, why: failure(error) })
    }
  }
  return failed
}

/** The file's bytes as a blob, to show or save (the request needs the sign-in, so no plain link). */
export const fetchMedia = (projectId: string, id: string): Promise<Blob> =>
  authedFetch<Blob>(`/projects/${projectId}/inventory-media/${id}/download`, {
    responseAs: 'blob',
  })

/** The file to preview or save: a short-lived direct link, or its bytes if it has no link. */
export const openMedia = (projectId: string, id: string): Promise<FileSource> =>
  openFile(`/projects/${projectId}/inventory-media/${id}/link`, () => fetchMedia(projectId, id))

export async function deleteMedia(projectId: string, id: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/inventory-media/${id}`, { method: 'DELETE' })
}
