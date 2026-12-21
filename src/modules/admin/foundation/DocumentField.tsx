import { useRef, useState } from 'react'
import { Eye, FileText, Paperclip, Trash2 } from 'lucide-react'
import { Button, FilePreviewDialog } from '@shared/components'
import { fileSize } from '@shared/utils/format'
import DocxPreviewDialog from './DocxPreviewDialog'
import { DOCUMENT_ACCEPT, documentProblem, kindOf } from './documentRules'

export type SavedDocument = { name: string; type: string; size: number | null }

type DocumentFieldProps = {
  /** The file already saved on the record, if any. */
  saved: SavedDocument | null
  /** A file chosen but not saved yet. */
  chosen: File | null
  /** The saved file is to be removed when the record is saved. */
  removing: boolean
  loadSaved: () => Promise<Blob>
  onChoose: (file: File | null) => void
  onRemove: (removing: boolean) => void
  disabled?: boolean
}

/** Uploading a drawing or document (PDF, image or Word) with a preview, next to the link box. */
export default function DocumentField({
  saved,
  chosen,
  removing,
  loadSaved,
  onChoose,
  onRemove,
  disabled,
}: DocumentFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [previewing, setPreviewing] = useState(false)

  const pick = (file: File | undefined) => {
    if (!file) return
    const problem = documentProblem(file)
    setError(problem)
    if (problem) return
    onChoose(file)
    onRemove(false)
  }

  const current = chosen
    ? { name: chosen.name, type: chosen.type, size: chosen.size, isNew: true }
    : saved && !removing
      ? { ...saved, isNew: false }
      : null
  const kind = current ? kindOf(current.name, current.type) : null
  const load = chosen ? () => Promise.resolve<Blob>(chosen) : loadSaved

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept={DOCUMENT_ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-label="Upload a drawing or document"
        data-testid="document-input"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {current ? (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-line px-3 py-2">
          <FileText size={18} aria-hidden="true" className="shrink-0 text-foreground-muted" />
          <span className="min-w-0 flex-1 truncate text-body" title={current.name}>
            {current.name}
            {current.size !== null && (
              <span className="ml-2 text-caption text-foreground-muted">
                {fileSize(current.size)}
                {current.isNew ? ' · not saved yet' : ''}
              </span>
            )}
          </span>
          <Button type="button" onClick={() => setPreviewing(true)} disabled={disabled}>
            <Eye size={14} aria-hidden="true" /> Preview
          </Button>
          <Button type="button" onClick={() => input.current?.click()} disabled={disabled}>
            Replace
          </Button>
          <Button
            type="button"
            aria-label="Remove the file"
            disabled={disabled}
            onClick={() => (chosen ? onChoose(null) : onRemove(true))}
          >
            <Trash2 size={14} aria-hidden="true" />
          </Button>
        </div>
      ) : (
        <div>
          <Button type="button" onClick={() => input.current?.click()} disabled={disabled}>
            <Paperclip size={14} aria-hidden="true" /> Choose a file
          </Button>
          {removing && (
            <p className="mt-1 text-caption text-foreground-muted">
              The saved file is removed when you save.{' '}
              <button type="button" className="underline" onClick={() => onRemove(false)}>
                Keep it
              </button>
            </p>
          )}
        </div>
      )}
      <p className="text-caption text-foreground-muted">
        PDF, image (PNG, JPEG) or Word (.doc, .docx), up to 10 MB.
      </p>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      {previewing &&
        current &&
        (kind === 'docx' ? (
          <DocxPreviewDialog
            title={current.name}
            cacheKey={`deliverable-doc:${current.name}:${current.size}`}
            load={load}
            onClose={() => setPreviewing(false)}
          />
        ) : (
          <FilePreviewDialog
            title={current.name}
            cacheKey={`deliverable-doc:${current.name}:${current.size}`}
            load={async () => {
              const blob = await load()
              // A Word file has no browser preview; a PDF or image needs its type to show.
              const type =
                kind === 'pdf'
                  ? 'application/pdf'
                  : kind === 'doc'
                    ? 'application/msword'
                    : blob.type
              return blob.type === type ? blob : new Blob([blob], { type })
            }}
            onClose={() => setPreviewing(false)}
          />
        ))}
    </div>
  )
}
