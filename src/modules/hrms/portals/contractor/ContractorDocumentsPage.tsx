import { useState, type FormEvent } from 'react'
import { Plus, Search } from 'lucide-react'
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
  Modal,
  PageHeader,
  useToast,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { capitalizeStatus } from '../../hrmsApi'
import DocumentFileActions from '../../DocumentFileActions'
import { TableShimmer } from '../../TableShimmer'
import {
  addWorkerDocument,
  listWorkerDocuments,
  uploadWorkerDocumentFile,
  type WorkerDocument,
} from '../../workforceApi'
import { loadContractorWorkers, type ContractorWorker } from './api'
import { ErrorState, Loading } from './ui'
import { DOCUMENT_TYPES } from '../../documentTypes'

const RENEW_WITHIN_DAYS = 30

function renewal(doc: WorkerDocument): 'expired' | 'soon' | null {
  if (doc.expired) return 'expired'
  if (!doc.expiry_date) return null
  const days = (Date.parse(doc.expiry_date) - Date.now()) / 86_400_000
  return days <= RENEW_WITHIN_DAYS ? 'soon' : null
}

type WorkerDocumentRow = {
  worker: ContractorWorker
  doc: WorkerDocument
}

/** A worker's documents: what HR has verified, what is waiting, and what must be renewed. */
export default function ContractorDocumentsPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [filterWorkerId, setFilterWorkerId] = useState('')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [formWorkerId, setFormWorkerId] = useState('')
  const [type, setType] = useState<string>(DOCUMENT_TYPES[0])
  const [number, setNumber] = useState('')
  const [issued, setIssued] = useState('')
  const [expires, setExpires] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)

  const workers = useAsync('hrms:contractor:workers:documents', () => loadContractorWorkers())
  const workerList = workers.data?.items ?? []
  const targetWorkers = filterWorkerId
    ? workerList.filter((w) => w.id === filterWorkerId)
    : workerList
  const workerIdsKey = targetWorkers.map((w) => w.id).join(',')

  const documents = useAsync(
    `hrms:contractor:documents:${workerIdsKey}:${revision}`,
    async () => {
      if (targetWorkers.length === 0) return [] as WorkerDocumentRow[]
      const groups = await Promise.all(
        targetWorkers.map(async (w) => {
          const docs = await listWorkerDocuments(w.id)
          return docs.map((doc) => ({ worker: w, doc }))
        }),
      )
      return groups.flat()
    },
    { enabled: targetWorkers.length > 0 },
  )

  if (workers.error !== undefined) return <ErrorState error={workers.error} />
  if (!workers.data) return <Loading what="workers" />
  if (workerList.length === 0) {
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

  const activeFormWorkerId = formWorkerId || filterWorkerId || workerList[0]?.id || ''

  const openModal = () => {
    setFormWorkerId(filterWorkerId || workerList[0]?.id || '')
    setType(DOCUMENT_TYPES[0])
    setNumber('')
    setIssued('')
    setExpires('')
    setFile(null)
    setModalOpen(true)
  }

  const submitForm = async () => {
    if (!activeFormWorkerId) return
    setBusy(true)
    try {
      const created = await addWorkerDocument(activeFormWorkerId, {
        document_type: type,
        document_number: number || null,
        issue_date: issued || null,
        expiry_date: expires || null,
      })
      if (file) await uploadWorkerDocumentFile(activeFormWorkerId, created.id, file)
      setFile(null)
      setNumber('')
      setIssued('')
      setExpires('')
      setModalOpen(false)
      setRevision((n) => n + 1)
      toast('Document sent to HR for verification.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void submitForm()
  }

  const allRows = documents.data ?? []
  const query = search.trim().toLowerCase()
  const visibleRows = allRows.filter(({ worker, doc }) => {
    if (!query) return true
    const hay =
      `${worker.full_name} ${worker.worker_code} ${doc.document_type} ${doc.document_number ?? ''}`.toLowerCase()
    return hay.includes(query)
  })

  const documentColumns: Column<WorkerDocumentRow>[] = [
    {
      id: 'worker',
      header: 'Worker',
      render: ({ worker }) => (
        <div className="space-y-0.5">
          <div className="font-medium text-foreground-ink">{worker.full_name}</div>
          <div className="text-caption text-foreground-muted">{worker.worker_code}</div>
        </div>
      ),
    },
    {
      id: 'document_type',
      header: 'Document',
      render: ({ doc }) => (
        <span className="font-medium text-foreground-ink">{doc.document_type}</span>
      ),
    },
    {
      id: 'document_number',
      header: 'Document number',
      render: ({ doc }) => (
        <span className="text-foreground-body">{doc.document_number ?? '—'}</span>
      ),
    },
    {
      id: 'issue_date',
      header: 'Issued on',
      render: ({ doc }) => (
        <span className="text-foreground-muted">
          {doc.issue_date ? fmtDayYear(doc.issue_date) : '—'}
        </span>
      ),
    },
    {
      id: 'expiry_date',
      header: 'Expires on',
      render: ({ doc }) => {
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
      render: ({ doc }) => (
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
      render: ({ worker, doc }) => (
        <div className="flex flex-wrap items-center gap-2">
          <DocumentFileActions
            workerId={worker.id}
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
        actions={
          <Button variant="primary" onClick={openModal}>
            <Plus size={15} className="mr-1.5" aria-hidden="true" />
            Add document
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted"
          />
          <Input
            aria-label="Search worker documents"
            placeholder="Search worker, document, number…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          aria-label="Filter by worker"
          value={filterWorkerId}
          onChange={(e) => setFilterWorkerId(e.target.value)}
          className="h-[36px] rounded-control border border-line-input bg-surface px-3 text-caption text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15"
        >
          <option value="">All workers ({workerList.length})</option>
          {workerList.map((w) => (
            <option key={w.id} value={w.id}>
              {w.full_name} · {w.worker_code}
            </option>
          ))}
        </select>
      </div>

      {documents.error !== undefined ? (
        <Card>
          <ErrorState error={documents.error} />
        </Card>
      ) : !documents.data ? (
        <TableShimmer
          label="Loading documents"
          columns={[
            { id: 'worker', header: 'Worker', width: 170, variant: 'double' },
            { id: 'type', header: 'Type', width: 140 },
            { id: 'number', header: 'Number', width: 130 },
            { id: 'valid', header: 'Valid until', width: 120 },
            { id: 'status', header: 'Status', width: 110, variant: 'pill' },
            { id: 'file', header: 'File', width: 120 },
          ]}
          rows={4}
        />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          title={allRows.length === 0 ? 'No documents added yet' : 'No documents match your filter'}
          description={
            allRows.length === 0
              ? 'Click Add document to upload identity, medical or safety records for HR verification.'
              : 'Clear the search or worker filter to see all uploaded documents.'
          }
        />
      ) : (
        <DataTable columns={documentColumns} rows={visibleRows} rowKey={({ doc }) => doc.id} />
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!busy) setModalOpen(false)
        }}
        title="Add worker document"
        footer={
          <>
            <Button disabled={busy} onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || !activeFormWorkerId}
              onClick={() => void submitForm()}
            >
              {busy ? 'Adding…' : 'Add document'}
            </Button>
          </>
        }
      >
        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Worker" required>
            <select
              aria-label="Worker"
              className="input"
              value={activeFormWorkerId}
              onChange={(e) => setFormWorkerId(e.target.value)}
            >
              {workerList.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.full_name} · {w.worker_code}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Document" required>
            <select
              aria-label="Document"
              className="input"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {DOCUMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Document number">
            <Input
              aria-label="Document number"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              placeholder="Enter document number"
              maxLength={60}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Issued on">
              <Input
                aria-label="Issued on"
                type="date"
                value={issued}
                onChange={(e) => setIssued(e.target.value)}
              />
            </FormField>
            <FormField label="Expires on">
              <Input
                aria-label="Expires on"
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
        </form>
      </Modal>
    </div>
  )
}
