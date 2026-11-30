/**
 * The files a project keeps for its sales team (brochures, cost sheets, plans, agreements), stored
 * by the server under `/projects/{id}/documents`. The server accepts a PDF, PNG or JPEG of up to
 * 10 MB, checks it from its first bytes, and serves it only after the virus scan has passed.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { openFile, saveFile, type FileSource } from '@shared/utils/fileSource'
import { DOCUMENT_TYPES } from './constants'
import type { DocumentType } from './types'

const TYPE_OF: Record<DocumentType, string> = {
  Brochures: 'brochure',
  'Cost sheets': 'cost_sheet',
  'Application form': 'application_form',
  'Project plans': 'project_plan',
  'Floor plans': 'floor_plan',
  'Unit plans': 'unit_plan',
  'Municipal agreements': 'municipal_agreement',
  'Construction agreements': 'construction_agreement',
  'RERA documents': 'rera_document',
  Others: 'other',
}
const LABEL_OF = Object.fromEntries(
  (Object.entries(TYPE_OF) as [DocumentType, string][]).map(([label, api]) => [api, label]),
) as Record<string, DocumentType>

export const PROJECT_FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'] as const
export const PROJECT_FILE_MAX_BYTES = 10 * 1024 * 1024
export const PROJECT_FILE_MAX_COUNT = 7

type ApiDocument = {
  id: string
  doc_type: string
  file_name: string
  size_bytes: number
  scan_status: 'pending' | 'clean' | 'infected'
  uploaded_by: string | null
  created_at: string
}

export type LiveDocument = {
  id: string
  type: DocumentType
  fileName: string
  sizeBytes: number
  uploadedBy: string | null
  uploadedAt: string
  /** Pending until the virus scan has run; only a clean file can be downloaded. */
  scan: ApiDocument['scan_status']
}

const toDocument = (d: ApiDocument): LiveDocument => ({
  id: d.id,
  type: LABEL_OF[d.doc_type] ?? 'Others',
  fileName: d.file_name,
  sizeBytes: d.size_bytes,
  uploadedBy: d.uploaded_by,
  uploadedAt: d.created_at,
  scan: d.scan_status,
})

/** A reason the file cannot be uploaded, or null. Mirrors the server's limits. */
export function projectFileProblem(file: File): string | null {
  if (!(PROJECT_FILE_TYPES as readonly string[]).includes(file.type))
    return `${file.name}: only PDF, PNG or JPEG files can be added.`
  if (file.size === 0) return `${file.name}: the file is empty.`
  if (file.size > PROJECT_FILE_MAX_BYTES) return `${file.name}: the file is larger than 10 MB.`
  return null
}

export async function listProjectDocuments(projectId: string): Promise<LiveDocument[]> {
  const page = await authedFetch<{ items: ApiDocument[] }>(
    `/projects/${projectId}/documents?limit=100`,
  )
  return page.items.map(toDocument)
}

/** Upload the files one by one. Returns the names that failed with the reason for each. */
export async function uploadProjectDocuments(
  projectId: string,
  type: DocumentType,
  files: readonly File[],
  failure: (error: unknown) => string,
): Promise<{ name: string; why: string }[]> {
  const failed: { name: string; why: string }[] = []
  for (const file of files) {
    const form = new FormData()
    form.append('file', file)
    form.append('doc_type', TYPE_OF[type])
    try {
      await authedFetch(`/projects/${projectId}/documents`, { method: 'POST', body: form })
    } catch (error) {
      failed.push({ name: file.name, why: failure(error) })
    }
  }
  return failed
}

/** The file's bytes (it must have passed the virus check), to preview or save. */
export const fetchProjectDocument = (projectId: string, id: string): Promise<Blob> =>
  authedFetch<Blob>(`/projects/${projectId}/documents/${id}/download`, { responseAs: 'blob' })

/**
 * The file to preview or save. A brochure, plan or similar file comes as a short-lived direct link;
 * an agreement or the RERA document (and any file when storage has no links) is streamed.
 */
export const openProjectDocument = (projectId: string, id: string): Promise<FileSource> =>
  openFile(`/projects/${projectId}/documents/${id}/link`, () => fetchProjectDocument(projectId, id))

export async function downloadProjectDocument(
  projectId: string,
  doc: Pick<LiveDocument, 'id' | 'fileName'>,
): Promise<void> {
  saveFile(doc.fileName, await openProjectDocument(projectId, doc.id))
}

export async function deleteProjectDocumentApi(projectId: string, id: string): Promise<void> {
  await authedFetch(`/projects/${projectId}/documents/${id}`, { method: 'DELETE' })
}

export { DOCUMENT_TYPES }
