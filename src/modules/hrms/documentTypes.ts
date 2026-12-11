/** The documents a worker can hold. Keep in step with the backend's DocumentType
 * (app/modules/hrms/workforce_schemas.py). */
export const DOCUMENT_TYPES = [
  'Identity proof',
  'Address proof',
  'Safety induction',
  'Medical fitness',
  'Skill certificate',
  'Insurance',
  'Labour licence',
] as const

/** The files a document can carry, and the largest the server accepts. */
export const DOCUMENT_FILE_ACCEPT = 'application/pdf,image/png,image/jpeg'
export const DOCUMENT_FILE_MAX_BYTES = 10 * 1024 * 1024
