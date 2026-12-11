import { useState, type FormEvent } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import DocumentFileActions from '../../DocumentFileActions'
import {
  addWorkerDocument,
  listWorkerDocuments,
  uploadWorkerDocumentFile,
  type WorkerDocument,
} from '../../workforceApi'
import { loadContractorWorkers } from './api'
import { ErrorState, Loading } from './ui'

const DOCUMENT_TYPES = [
  'Identity proof',
  'Address proof',
  'Safety induction',
  'Medical fitness',
  'Skill certificate',
  'Insurance',
  'Labour licence',
]

const RENEW_WITHIN_DAYS = 30

function renewal(doc: WorkerDocument): 'expired' | 'soon' | null {
  if (doc.expired) return 'expired'
  if (!doc.expiry_date) return null
  const days = (Date.parse(doc.expiry_date) - Date.now()) / 86_400_000
  return days <= RENEW_WITHIN_DAYS ? 'soon' : null
}

/** A worker's documents: what HR has verified, what is waiting, and what must be renewed. */
export default function ContractorDocumentsPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [workerId, setWorkerId] = useState('')
  const [type, setType] = useState(DOCUMENT_TYPES[0])
  const [number, setNumber] = useState('')
  const [issued, setIssued] = useState('')
  const [expires, setExpires] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const workers = useAsync('hrms:contractor:workers:documents', () => loadContractorWorkers())
  const activeId = workerId || workers.data?.items[0]?.id || ''
  const documents = useAsync(
    `hrms:contractor:documents:${activeId}:${revision}`,
    () => (activeId ? listWorkerDocuments(activeId) : Promise.resolve([] as WorkerDocument[])),
    { enabled: Boolean(activeId) },
  )
  if (workers.error !== undefined) return <ErrorState error={workers.error} />
  if (!workers.data) return <Loading what="workers" />
  if (workers.data.items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader eyebrow="Contractor workforce" title="Worker documents" />
        <EmptyState
          title="No workers yet"
          description="Register a worker first, then add their documents."
        />
      </div>
    )
  }
  const worker = workers.data.items.find((w) => w.id === activeId)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      const created = await addWorkerDocument(activeId, {
        document_type: type,
        document_number: number || null,
        issue_date: issued || null,
        expiry_date: expires || null,
      })
      if (file) await uploadWorkerDocumentFile(activeId, created.id, file)
      setFile(null)
      setNumber('')
      setIssued('')
      setExpires('')
      setRevision((n) => n + 1)
      toast('Document sent to HR for verification.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workforce"
        title="Worker documents"
        subtitle="HR verifies each document. A worker needs verified documents before being deployed."
      />
      <Card>
        <div className="mb-4 border-b border-line pb-3">
          <Text as="h2" variant="subheading">
            Upload worker document
          </Text>
          <Text variant="caption" tone="muted">
            Select a worker, choose the document type, and attach a scanned copy for verification.
          </Text>
        </div>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Worker">
            <select
              className="input"
              value={activeId}
              onChange={(e) => setWorkerId(e.target.value)}
            >
              {workers.data.items.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name} · {w.worker_code}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Document" required>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Document number">
            <Input
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="Enter document number"
              maxLength={60}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Issued on">
              <Input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} />
            </FormField>
            <FormField label="Expires on">
              <Input
                type="date"
                value={expires}
                min={issued || undefined}
                onChange={(e) => setExpires(e.target.value)}
              />
            </FormField>
          </div>
          <div className="md:col-span-2">
            <FormField label="Scanned copy (PDF, PNG or JPEG, up to 10 MB)">
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full rounded-control border border-dashed border-line-input bg-canvas/50 px-3 py-2 text-caption text-foreground-body file:mr-3 file:rounded-control file:border-0 file:bg-pale file:px-3 file:py-1.5 file:text-caption file:font-medium file:text-brand hover:border-brand-light"
              />
            </FormField>
          </div>
          <div className="flex justify-end border-t border-line pt-3 md:col-span-2">
            <Button type="submit" variant="primary" disabled={busy || !activeId}>
              {busy ? 'Adding…' : 'Add document'}
            </Button>
          </div>
        </form>
      </Card>

      <Card padded={false}>
        <div className="px-4 py-3">
          <Text as="h2" variant="subheading">
            {worker ? worker.full_name : 'Documents'}
          </Text>
        </div>
        {documents.error !== undefined ? (
          <div className="px-4 pb-4">
            <ErrorState error={documents.error} />
          </div>
        ) : !documents.data ? (
          <p className="px-4 pb-4 text-foreground-muted">Loading documents…</p>
        ) : documents.data.length === 0 ? (
          <p className="px-4 pb-4 text-foreground-muted">No documents added for this worker.</p>
        ) : (
          <ul className="divide-y divide-line">
            {documents.data.map((doc) => {
              const flag = renewal(doc)
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div>
                      {doc.document_type}
                      {doc.document_number ? ` · ${doc.document_number}` : ''}
                    </div>
                    <Text variant="caption" tone="muted">
                      {doc.expiry_date
                        ? `Valid to ${fmtDayYear(doc.expiry_date)}`
                        : 'No expiry date'}
                    </Text>
                  </div>
                  <div className="flex items-center gap-2">
                    <DocumentFileActions
                      workerId={activeId}
                      document={doc}
                      canUpload
                      onChanged={() => setRevision((n) => n + 1)}
                    />
                    {flag === 'expired' && <Badge tone="danger">Expired</Badge>}
                    {flag === 'soon' && <Badge tone="warning">Renew soon</Badge>}
                    <Badge
                      tone={
                        doc.verification_status === 'verified'
                          ? 'success'
                          : doc.verification_status === 'rejected'
                            ? 'danger'
                            : 'warning'
                      }
                    >
                      {doc.verification_status}
                    </Badge>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
