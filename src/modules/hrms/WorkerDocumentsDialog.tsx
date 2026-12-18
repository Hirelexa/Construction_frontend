import { useRef, useState } from 'react'
import { Paperclip } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, FormField, Input, Modal, Text, useToast } from '@shared/components'
import { fileSize, fmtDayYear } from '@shared/utils/format'
import DocumentFileActions from './DocumentFileActions'
import { DOCUMENT_FILE_ACCEPT, DOCUMENT_FILE_MAX_BYTES, DOCUMENT_TYPES } from './documentTypes'
import OptionField from './OptionField'
import { PanelShimmer } from './TableShimmer'
import {
  addWorkerDocument,
  decideWorkerDocument,
  deleteRejectedWorkerDocument,
  listWorkerDocuments,
  uploadWorkerDocumentFile,
  type WorkerDocument,
} from './workforceApi'

const STATUS_TONE = { verified: 'success', rejected: 'danger', pending: 'warning' } as const

const fileProblem = (file: File | null): string | undefined => {
  if (!file) return undefined
  if (!DOCUMENT_FILE_ACCEPT.split(',').includes(file.type)) return 'Attach a PDF, PNG or JPEG file.'
  if (file.size > DOCUMENT_FILE_MAX_BYTES) return 'The file is larger than 10 MB.'
  return undefined
}

/**
 * A worker's documents: what they hold, HR's verification, and adding one with its scanned copy.
 * The document type comes from a fixed list, so every worker's papers are named the same way.
 */
export default function WorkerDocumentsDialog({
  worker,
  canAdd,
  canVerify,
  onClose,
  onChanged,
}: {
  worker: { id: string; full_name: string; worker_code: string } | null
  canAdd: boolean
  canVerify: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const toast = useToast()
  const fileInput = useRef<HTMLInputElement>(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [type, setType] = useState<string>(DOCUMENT_TYPES[0])
  const [number, setNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const docs = useAsync(
    `hrms:wf:docs:${worker?.id ?? ''}:${revision}`,
    () => listWorkerDocuments(worker?.id ?? ''),
    { enabled: !!worker },
  )

  const refresh = () => {
    setRevision((n) => n + 1)
    onChanged()
  }

  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      toast(done)
      refresh()
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const add = () =>
    act(
      async () => {
        if (!worker) return
        const created = await addWorkerDocument(worker.id, {
          document_type: type,
          document_number: number.trim() || null,
          expiry_date: expiry || null,
        })
        if (file) await uploadWorkerDocumentFile(worker.id, created.id, file)
        setType(DOCUMENT_TYPES[0])
        setNumber('')
        setExpiry('')
        setFile(null)
        if (fileInput.current) fileInput.current.value = ''
      },
      file ? 'Document added with its file.' : 'Document added.',
    )

  const close = () => {
    setProblem(null)
    setFile(null)
    onClose()
  }

  const rows = docs.data ?? []
  const badFile = fileProblem(file)

  return (
    <Modal
      open={!!worker}
      onClose={close}
      className="max-w-[760px]"
      title={`Documents · ${worker?.full_name ?? ''}`}
      subtitle={worker?.worker_code}
      footer={<Button onClick={close}>Done</Button>}
    >
      <div className="flex flex-col gap-5">
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
        {docs.error !== undefined ? (
          <Text tone="danger">{errorMessage(docs.error)}</Text>
        ) : !docs.data ? (
          <PanelShimmer label="Loading documents" lines={4} bordered={false} />
        ) : rows.length === 0 ? (
          <Text tone="muted">No documents yet.</Text>
        ) : (
          <ul className="divide-y divide-line rounded-control border border-line">
            {rows.map((d: WorkerDocument) => (
              <li key={d.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-foreground-ink">{d.document_type}</div>
                    <Text variant="caption" tone="muted">
                      {d.document_number ? `No. ${d.document_number} · ` : ''}
                      {d.expiry_date
                        ? `${d.expired ? 'Expired' : 'Expires'} ${fmtDayYear(d.expiry_date)}`
                        : 'No expiry'}
                      {d.file_key ? ' · file attached' : ' · no file'}
                    </Text>
                  </div>
                  <Badge tone={STATUS_TONE[d.verification_status]}>{d.verification_status}</Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <DocumentFileActions
                    workerId={d.worker_id}
                    document={d}
                    canUpload={canAdd}
                    onChanged={refresh}
                  />
                  {canVerify && d.verification_status === 'rejected' && deleting !== d.id && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setDeleting(d.id)}
                    >
                      Delete
                    </Button>
                  )}
                  {deleting === d.id && (
                    <span className="flex flex-wrap items-center gap-2 rounded-control bg-danger-soft px-2 py-1">
                      <Text variant="caption" tone="danger">
                        Delete this rejected document{d.file_key ? ' and its file' : ''}?
                      </Text>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busy}
                        onClick={() =>
                          void act(async () => {
                            await deleteRejectedWorkerDocument(d.worker_id, d.id)
                            setDeleting(null)
                          }, 'Rejected document deleted.')
                        }
                      >
                        Yes, delete
                      </Button>
                      <Button size="sm" disabled={busy} onClick={() => setDeleting(null)}>
                        Keep
                      </Button>
                    </span>
                  )}
                  {canVerify && d.verification_status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => decideWorkerDocument(d.worker_id, d.id, true),
                            'Document verified.',
                          )
                        }
                      >
                        Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busy}
                        onClick={() =>
                          void act(
                            () => decideWorkerDocument(d.worker_id, d.id, false),
                            'Document rejected.',
                          )
                        }
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {canAdd && (
          <div className="flex flex-col gap-3 border-t border-line pt-4">
            <Text as="h3" variant="subheading">
              Add a document
            </Text>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Document type" required>
                <OptionField
                  aria-label="Document type"
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  options={DOCUMENT_TYPES.map((t) => ({ value: t, label: t }))}
                />
              </FormField>
              <FormField label="Document number">
                <Input
                  aria-label="Document number"
                  placeholder="As printed on the document"
                  maxLength={60}
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                />
              </FormField>
              <FormField label="Expiry date">
                <Input
                  aria-label="Document expiry"
                  type="date"
                  value={expiry}
                  onChange={(e) => setExpiry(e.target.value)}
                />
              </FormField>
              <FormField label="Scanned copy" error={badFile}>
                <div className="flex min-h-[38px] items-center gap-2">
                  <input
                    ref={fileInput}
                    type="file"
                    accept={DOCUMENT_FILE_ACCEPT}
                    className="sr-only"
                    aria-label="Document file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  <Button type="button" size="sm" onClick={() => fileInput.current?.click()}>
                    <Paperclip size={14} className="mr-1" />
                    {file ? 'Change file' : 'Choose file'}
                  </Button>
                  <Text variant="caption" tone="muted" className="min-w-0 truncate">
                    {file
                      ? `${file.name} · ${fileSize(file.size)}`
                      : 'PDF, PNG or JPEG, up to 10 MB'}
                  </Text>
                </div>
              </FormField>
            </div>
            <div>
              <Button
                variant="primary"
                disabled={busy || badFile !== undefined}
                onClick={() => void add()}
              >
                {busy ? 'Saving…' : 'Add document'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
