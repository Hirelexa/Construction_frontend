export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
export const DOCUMENT_ACCEPT = '.pdf,.png,.jpg,.jpeg,.doc,.docx'
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.doc', '.docx']

/** The file's kind from its name, so the choice does not depend on the browser's type guess. */
export function kindOf(name: string, type: string): 'docx' | 'pdf' | 'image' | 'doc' {
  const lower = name.toLowerCase()
  if (lower.endsWith('.docx') || type === DOCX) return 'docx'
  if (lower.endsWith('.doc') || type === 'application/msword') return 'doc'
  if (lower.endsWith('.pdf') || type === 'application/pdf') return 'pdf'
  return 'image'
}

/** Why a chosen file cannot be used, or '' when it can. The server checks the content again. */
export function documentProblem(file: File): string {
  const lower = file.name.toLowerCase()
  if (!EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return 'Choose a PDF, an image (PNG, JPEG) or a Word file (.doc, .docx).'
  }
  if (file.size === 0) return 'This file is empty.'
  if (file.size > MAX_DOCUMENT_BYTES) return 'The file is larger than 10 MB.'
  return ''
}
