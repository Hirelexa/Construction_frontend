import { useState, type FormEvent } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { capitalizeStatus } from '../../hrmsApi'
import DocumentFileActions from '../../DocumentFileActions'
import {
  addWorkerDocument,
  listWorkerDocuments,
  uploadWorkerDocumentFile,
  type WorkerDocument,
} from '../../workforceApi'
import { loadContractorWorkers } from './api'
import { ErrorState, Loading } from './ui'
import { DOCUMENT_TYPES } from '../../documentTypes'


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
  const [type, setType] = useState<string>(DOCUMENT_TYPES[0])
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

  const documentColumns: Column<WorkerDocument>[] = [
    {
      id: 'document_type',
      header: 'Document',
      render: (doc) => (
        <span className="font-medium text-foreground-ink">{doc.document_type}</span>
      ),
    },
    {
      id: 'document_number',
      header: 'Document number',
      render: (doc) => (
        <span className="text-foreground-body">{doc.document_number ?? '—'}</span>
      ),
    },
    {
      id: 'issue_date',
      header: 'Issued on',
      render: (doc) => (
        <span className="text-foreground-muted">
          {doc.issue_date ? fmtDayYear(doc.issue_date) : '—'}
        </span>
      ),
    },
    {
      id: 'expiry_date',
      header: 'Expires on',
      render: (doc) => {
        const flag = renewal(doc)
        return (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-foreground-muted">
              {doc.expiry_date ? fmtDayYear(doc.expiry_date) : 'No expiry date'}
            </span>
            {flag === 'expired' && <Badge tone="danger">Expired</Badge>}
            {flag === 'soon' && <Badge tone="warning">Renew soon</Badge>}
          </div>
        )
      },
    },
    {
      id: 'status',
      header: 'Status',
      render: (doc) => (
        <Badge
          tone={
            doc.verification_status === 'verified'
              ? 'success'
              : doc.verification_status === 'rejected'
                ? 'danger'
                : 'warning'
          }
        >
          {capitalizeStatus(doc.verification_status)}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'File',
      render: (doc) => (
        <div className="flex flex-wrap items-center gap-2">
          <DocumentFileActions
            workerId={activeId}
            document={doc}
            canUpload
            onChanged={() => setRevision((n) => n + 1)}
          />
        </div>
      ),
    },
  ]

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

      <section aria-label={worker ? worker.full_name : 'Documents'} className="flex flex-col gap-2">
        <Text as="h2" variant="subheading">
          {worker ? worker.full_name : 'Documents'}
        </Text>
        {documents.error !== undefined ? (
          <Card>
            <ErrorState error={documents.error} />
          </Card>
        ) : !documents.data ? (
          <Card>
            <p className="text-foreground-muted">Loading documents…</p>
          </Card>
        ) : documents.data.length === 0 ? (
          <EmptyState
            title="No documents added for this worker"
            description="Use the form above to add and upload documents for HR verification."
          />
        ) : (
          <DataTable columns={documentColumns} rows={documents.data} rowKey={(doc) => doc.id} />
        )}
      </section>
    </div>
  )
}
