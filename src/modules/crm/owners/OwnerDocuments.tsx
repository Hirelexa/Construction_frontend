import { useRef, useState } from 'react'
import { Download, Eye, FileText, RefreshCw, Trash2, Upload } from 'lucide-react'
import {
  Badge,
  Button,
  FileDrop,
  FilePreviewDialog,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { downloadBlob } from '@shared/utils/download'
import { fileSize, fmtDay } from '@shared/utils/format'
import {
  deleteDocument,
  downloadDocument,
  errorMessage,
  isApiError,
  PERM,
  replaceDocument,
  uploadDocument,
  uploadErrorMessage,
  type Doc,
  type DocOwner,
  type DocType,
} from './api'
import { OptionSelect } from './controls'
import type { DocumentList } from './hooks'
import { BOOKING_DOC_TYPES, CUSTOMER_DOC_TYPES, DOC_LABEL, SCAN_LABEL } from './labels'

const MAX_BYTES = 10 * 1024 * 1024
const TYPES = ['application/pdf', 'image/png', 'image/jpeg']
const ACCEPT = ['.pdf', '.png', '.jpg', '.jpeg', ...TYPES].join(',')
const SCAN_TONE: Record<Doc['scan_status'], BadgeTone> = {
  pending: 'warning',
  clean: 'success',
  infected: 'danger',
}

/** A quick check before uploading. The server checks the real type from the file's first bytes. */
function problem(file: File): string | null {
  if (file.size > MAX_BYTES) {
    return `${file.name} is larger than 10 MB. Scan it at a lower resolution or split it, then upload again.`
  }
  const ok = TYPES.includes(file.type) || /\.(pdf|png|jpe?g)$/i.test(file.name)
  return ok ? null : `${file.name}: only PDF, PNG and JPEG files are accepted.`
}

type Props = {
  owner: DocOwner
  /** The paged list (`useDocuments`), owned by the parent so it can refresh it too. */
  docs: DocumentList
  /** Called after an upload, replace or delete, so the parent can refresh its counts. */
  onChanged?: () => void
  /** No uploads or changes (for example an erased customer). */
  readOnly?: boolean
}

/** Upload and list the documents of a customer (KYC) or a booking (signed agreement, sale deed). */
export default function OwnerDocuments({ owner, docs, onChanged, readOnly = false }: Props) {
  const toast = useToast()
  const canEdit = useCan(PERM.edit) && !readOnly
  const types = 'customerId' in owner ? CUSTOMER_DOC_TYPES : BOOKING_DOC_TYPES
  const [type, setType] = useState<DocType>(types[0])
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState<string[]>([])
  const [confirming, setConfirming] = useState<string | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const replacing = useRef<Doc | null>(null)
  const documents = docs.state.status === 'ready' ? docs.state.data.items : []
  const scanning = documents.some((d) => d.scan_status === 'pending')

  const changed = () => {
    docs.reload()
    onChanged?.()
  }

  const upload = async (files: File[]) => {
    setBusy(true)
    const problems: string[] = []
    let done = 0
    for (const file of files) {
      const why = problem(file)
      if (why) {
        problems.push(why)
        continue
      }
      try {
        await uploadDocument(owner, type, file)
        done += 1
      } catch (error) {
        problems.push(uploadErrorMessage(error, file.name))
      }
    }
    setBusy(false)
    setRefused(problems)
    if (done > 0) {
      toast(`${done} document${done > 1 ? 's' : ''} uploaded. Checking for viruses…`)
      changed()
    }
  }

  const replace = async (doc: Doc, file: File) => {
    const why = problem(file)
    if (why) return setRefused([why])
    setBusy(true)
    setRefused([])
    try {
      await replaceDocument(doc.id, file)
      toast(`${doc.file_name} replaced`)
      changed()
    } catch (error) {
      setRefused([uploadErrorMessage(error, file.name)])
    } finally {
      setBusy(false)
    }
  }

  const remove = async (doc: Doc) => {
    setConfirming(null)
    try {
      await deleteDocument(doc.id)
      toast('Document removed')
      changed()
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const [previewing, setPreviewing] = useState<Doc | null>(null)

  const download = async (doc: Doc) => {
    try {
      downloadBlob(doc.file_name, await downloadDocument(doc.id))
    } catch (error) {
      if (isApiError(error, 'document_not_ready')) {
        toast(`${doc.file_name} is still being checked for viruses. Try again shortly.`)
        docs.reload()
      } else {
        toast(errorMessage(error))
      }
    }
  }

  return (
    // Uploads start as soon as a file is chosen, and the type only says what the next one is saved
    // as, so nothing here is an unsaved edit of the drawer around it.
    <section aria-label="Documents" data-saves-itself>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-subheading">Documents</h3>
        {canEdit && (
          <div className="w-[190px]">
            <OptionSelect
              label="Document type"
              value={type}
              onChange={(id) => setType(id as DocType)}
              options={types.map((t) => ({ id: t, label: DOC_LABEL[t] }))}
            />
          </div>
        )}
      </div>
      {canEdit && (
        <FileDrop
          label="Upload a scanned document"
          hint={busy ? 'Uploading…' : `Saved as ${DOC_LABEL[type]} · PDF, PNG or JPEG up to 10 MB`}
          accept={ACCEPT}
          onFiles={(files) => void upload(files)}
        />
      )}
      {refused.length > 0 && (
        <div role="alert" className="mt-2 flex flex-col gap-1">
          {refused.map((line) => (
            <p key={line} className="text-caption text-danger">
              {line}
            </p>
          ))}
        </div>
      )}
      <input
        ref={replaceInput}
        type="file"
        hidden
        accept={ACCEPT}
        data-testid="replace-input"
        onChange={(e) => {
          const file = e.target.files?.[0]
          const doc = replacing.current
          e.target.value = ''
          if (file && doc) void replace(doc, file)
        }}
      />
      <ul className="mt-3 flex flex-col gap-2">
        {documents.map((x) => (
          <li
            key={x.id}
            className="flex flex-wrap items-center gap-3 rounded-control border border-line px-3 py-2"
          >
            <FileText size={16} className="shrink-0 text-brand" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-body">{x.file_name}</div>
              <div className="text-caption text-foreground-muted">
                {DOC_LABEL[x.doc_type]} · {fmtDay(x.created_at)} · {fileSize(x.size_bytes)}
              </div>
            </div>
            {x.scan_status !== 'clean' && (
              <Badge tone={SCAN_TONE[x.scan_status]}>{SCAN_LABEL[x.scan_status]}</Badge>
            )}
            {confirming === x.id ? (
              <span className="flex items-center gap-2 text-caption">
                Delete?
                <Button className="h-[28px] px-2" onClick={() => void remove(x)}>
                  Delete
                </Button>
                <Button className="h-[28px] px-2" onClick={() => setConfirming(null)}>
                  Keep
                </Button>
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={`Preview ${x.file_name}`}
                  title={
                    x.scan_status === 'clean'
                      ? 'Preview'
                      : x.scan_status === 'pending'
                        ? 'Available once the virus scan has passed'
                        : 'This file failed the virus scan'
                  }
                  disabled={x.scan_status !== 'clean'}
                  onClick={() => setPreviewing(x)}
                  className="text-foreground-muted hover:text-brand disabled:opacity-40"
                >
                  <Eye size={15} />
                </button>
                <button
                  type="button"
                  aria-label={`Download ${x.file_name}`}
                  title={
                    x.scan_status === 'clean'
                      ? 'Download'
                      : x.scan_status === 'pending'
                        ? 'Available once the virus scan has passed'
                        : 'This file failed the virus scan'
                  }
                  disabled={x.scan_status !== 'clean'}
                  onClick={() => void download(x)}
                  className="text-foreground-muted hover:text-brand disabled:opacity-40"
                >
                  <Download size={15} />
                </button>
                {canEdit && (
                  <>
                    <button
                      type="button"
                      aria-label={`Replace ${x.file_name}`}
                      title="Replace with a new file"
                      disabled={busy}
                      onClick={() => {
                        replacing.current = x
                        replaceInput.current?.click()
                      }}
                      className="text-foreground-muted hover:text-brand"
                    >
                      <Upload size={15} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${x.file_name}`}
                      title="Delete"
                      onClick={() => setConfirming(x.id)}
                      className="text-foreground-muted hover:text-danger"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </span>
            )}
          </li>
        ))}
        {docs.state.status === 'loading' && (
          <li role="status" className="py-3 text-center text-body text-foreground-muted">
            Loading documents…
          </li>
        )}
        {docs.state.status === 'error' && (
          <li className="py-3 text-center text-body text-foreground-muted">{docs.state.message}</li>
        )}
        {docs.state.status === 'ready' && documents.length === 0 && (
          <li className="py-3 text-center text-body text-foreground-muted">No documents yet</li>
        )}
      </ul>
      {docs.state.status === 'ready' && docs.state.data.next_cursor && (
        <div className="mt-2 flex justify-center">
          <Button
            disabled={docs.busy}
            onClick={() => void docs.more().catch((error) => toast(errorMessage(error)))}
          >
            {docs.busy ? 'Loading…' : 'Load more documents'}
          </Button>
        </div>
      )}
      {scanning && (
        <p className="mt-2 flex items-center gap-2 text-caption text-foreground-muted">
          New files can be downloaded once the virus scan has passed.
          <button
            type="button"
            onClick={docs.reload}
            className="inline-flex items-center gap-1 font-medium text-brand"
          >
            <RefreshCw size={12} aria-hidden="true" /> Check again
          </button>
        </p>
      )}
      {previewing && (
        <FilePreviewDialog
          title={previewing.file_name}
          subtitle={DOC_LABEL[previewing.doc_type] ?? previewing.doc_type}
          cacheKey={`owner-document:${previewing.id}`}
          load={() => downloadDocument(previewing.id)}
          onClose={() => setPreviewing(null)}
        />
      )}
    </section>
  )
}
