import { ACCEPTED_EXT, MAX_FILE_BYTES, MAX_FILES } from '../constants'
import { nowIso } from '../format'
import { mutate, uid } from '../store'
import type { DocumentType } from '../types'

export type FileMeta = { name: string; size: number }

/** Returns an error message, or '' when the selection is valid. */
export function validateFiles(files: readonly FileMeta[]): string {
  if (files.length > MAX_FILES) return `Up to ${MAX_FILES} files at a time.`
  const bad = files.find(
    (f) => !ACCEPTED_EXT.includes(f.name.split('.').pop()?.toLowerCase() ?? ''),
  )
  if (bad) return `${bad.name}: unsupported file type.`
  const big = files.find((f) => f.size > MAX_FILE_BYTES)
  if (big) return `${big.name}: file is larger than 20 MB.`
  return ''
}

export function addProjectDocuments(
  actor: string,
  type: DocumentType,
  files: readonly FileMeta[],
  visibility: string[],
): void {
  mutate((db) => {
    files.forEach((f) =>
      db.documents.push({
        id: uid(db, 'd'),
        type,
        fileName: f.name,
        sizeBytes: f.size,
        visibility,
        uploadedById: actor,
        uploadedAt: nowIso(),
      }),
    )
  })
}

export function deleteProjectDocument(id: string): void {
  mutate((db) => {
    db.documents = db.documents.filter((d) => d.id !== id)
  })
}
