import { useRef, useState } from 'react'
import { Download, FileText, RefreshCw, Trash2, Upload } from 'lucide-react'
import { Badge, Button, FileDrop, useToast, type BadgeTone } from '@shared/components'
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
  type Doc,
  type DocOwner,
  type DocType,
} from './api'
import { OptionSelect } from './controls'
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
  if (file.size > MAX_BYTES) return `${file.name} is larger than 10 MB.`
  const ok = TYPES.includes(file.type) || /\.(pdf|png|jpe?g)$/i.test(file.name)
  return ok ? null : `${file.name}: only PDF, PNG and JPEG files are accepted.`
}

type Props = {
  owner: DocOwner
  documents: readonly Doc[]
  /** Called after an upload, replace or delete, and when a file turns out to be still scanning. */
  onChanged: () => void
}

/** Upload and list the documents of a customer (KYC) or a booking (signed agreement, sale deed). */
export default function OwnerDocuments({ owner, documents, onChanged }: Props) {
  const toast = useToast()
  const canEdit = useCan(PERM.edit)
  const types = 'customerId' in owner ? CUSTOMER_DOC_TYPES : BOOKING_DOC_TYPES
  const [type, setType] = useState<DocType>(types[0])
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<string | null>(null)
  const replaceInput = useRef<HTMLInputElement>(null)
  const replacing = useRef<Doc | null>(null)
  const scanning = documents.some((d) => d.scan_status === 'pending')

  const upload = async (files: File[]) => {
    setBusy(true)
    let done = 0
    for (const file of files) {
      const why = problem(file)
      if (why) {
        toast(why)
        continue
      }
      try {
        await uploadDocument(owner, type, file)
        done += 1
      } catch (error) {
        toast(`${file.name}: ${errorMessage(error)}`)
      }
    }
    setBusy(false)
    if (done > 0) {
      toast(`${done} document${done > 1 ? 's' : ''} uploaded. Checking for viruses…`)
      onChanged()
    }
  }

  const replace = async (doc: Doc, file: File) => {
    const why = problem(file)
    if (why) return toast(why)
    setBusy(true)
    try {
      await replaceDocument(doc.id, file)
      toast(`${doc.file_name} replaced`)
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (doc: Doc) => {
    setConfirming(null)
    try {
      await deleteDocument(doc.id)
      toast('Document removed')
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const download = async (doc: Doc) => {
    try {
      downloadBlob(doc.file_name, await downloadDocument(doc.id))
    } catch (error) {
      if (isApiError(error, 'document_not_ready')) {
        toast(`${doc.file_name} is still being checked for viruses. Try again shortly.`)
        onChanged()
      } else {
        toast(errorMessage(error))
      }
    }
  }

  return (
    <section aria-label="Documents">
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
        {documents.length === 0 && (
          <li className="py-3 text-center text-body text-foreground-muted">No documents yet</li>
        )}
      </ul>
      {scanning && (
        <p className="mt-2 flex items-center gap-2 text-caption text-foreground-muted">
          New files can be downloaded once the virus scan has passed.
          <button
            type="button"
            onClick={onChanged}
            className="inline-flex items-center gap-1 font-medium text-brand"
          >
            <RefreshCw size={12} aria-hidden="true" /> Check again
          </button>
        </p>
      )}
    </section>
  )
}
