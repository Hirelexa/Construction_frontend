import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Download, Eye, FileText, Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  FilePreviewDialog,
  Tabs,
  Text,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import AddDocumentDrawer from '../components/AddDocumentDrawer'
import { DOCUMENT_TYPES } from '../constants'
import {
  deleteProjectDocumentApi,
  downloadProjectDocument,
  fetchProjectDocument,
  listProjectDocuments,
  type LiveDocument,
} from '../documentsApi'
import { fmtDate } from '../format'
import { uiUser } from '../leadsApi'
import { liveProjectId, type LiveState } from '../liveLeads'
import { userName } from '../services/activityService'
import { deleteProjectDocument } from '../services/documentService'
import { useDb } from '../store'

const size = (b: number) =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

const NONE: LiveDocument[] = []

export default function DocumentsPage() {
  const db = useDb()
  const toast = useToast()
  const canEdit = useCan('sales:edit')
  const liveState = useOutletContext<LiveState | undefined>()
  // With the server's project the files are stored there; without it there is nowhere to keep them.
  const projectId = liveState === 'live' ? liveProjectId() : null
  const [type, setType] = useState('all')
  const [rev, setRev] = useState(0)
  const [adding, setAdding] = useState(false)
  const server = useAsync(`project-documents:${projectId ?? ''}:${rev}`, () =>
    projectId ? listProjectDocuments(projectId) : Promise.resolve(NONE),
  )

  const all: LiveDocument[] = projectId
    ? (server.data ?? NONE)
    : db.documents.map((d) => ({
        id: d.id,
        type: d.type,
        fileName: d.fileName,
        sizeBytes: d.sizeBytes,
        uploadedBy: d.uploadedById,
        uploadedAt: d.uploadedAt,
        scan: 'clean',
      }))
  const docs = all.filter((d) => type === 'all' || d.type === type)
  const loading = !!projectId && !server.data && !server.error

  const remove = async (d: LiveDocument) => {
    try {
      if (projectId) {
        await deleteProjectDocumentApi(projectId, d.id)
        setRev((n) => n + 1)
      } else deleteProjectDocument(d.id)
      toast('Document deleted')
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  const [previewing, setPreviewing] = useState<LiveDocument | null>(null)
  const download = async (d: LiveDocument) => {
    if (!projectId) return toast('Download started')
    try {
      await downloadProjectDocument(projectId, d)
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const add = (
    <Button
      variant="primary"
      size="lg"
      disabled={!projectId || !canEdit}
      title={
        !projectId
          ? 'Not available yet: documents cannot be stored from here.'
          : !canEdit
            ? 'You need permission to edit sales to add documents'
            : undefined
      }
      onClick={() => setAdding(true)}
    >
      <Plus size={14} className="mr-2" /> Add document
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Text as="h1" variant="title">
            Documents
          </Text>
          <Text variant="body" tone="muted">
            Brochures, cost sheets, plans and agreements for this project, in one place.
          </Text>
        </div>
        {all.length > 0 && add}
      </header>

      {server.error ? (
        <p role="alert" className="text-body text-danger">
          Could not load the documents: {errorMessage(server.error)}
        </p>
      ) : loading ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading documents…
        </p>
      ) : all.length === 0 ? (
        <EmptyState
          icon={<FileText size={32} />}
          title="No documents yet"
          description={
            projectId
              ? 'Add brochures, cost sheets, plans and agreements for the sales team.'
              : 'Storing brochures, cost sheets and plans here is not available yet.'
          }
          action={add}
        />
      ) : (
        <>
          <Tabs
            label="Document types"
            active={type}
            onChange={setType}
            items={[
              { id: 'all', label: 'All', count: all.length },
              ...DOCUMENT_TYPES.filter((t) => all.some((d) => d.type === t)).map((t) => ({
                id: t,
                label: t,
                count: all.filter((d) => d.type === t).length,
              })),
            ]}
          />
          <ul className="flex flex-col gap-2">
            {docs.map((d) => (
              <li
                key={d.id}
                className="flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface p-3 text-body"
              >
                <FileText size={18} />
                <span className="min-w-0 flex-1 truncate font-medium">{d.fileName}</span>
                {d.scan !== 'clean' && (
                  <Badge tone={d.scan === 'infected' ? 'danger' : 'warning'}>
                    {d.scan === 'infected' ? 'Blocked' : 'Being checked'}
                  </Badge>
                )}
                <span className="text-foreground-muted">{d.type}</span>
                <span className="text-foreground-muted">{size(d.sizeBytes)}</span>
                <span className="text-foreground-muted">
                  {userName(db, uiUser(d.uploadedBy) ?? undefined)} · {fmtDate(d.uploadedAt)}
                </span>
                <button
                  type="button"
                  aria-label={`Preview ${d.fileName}`}
                  disabled={d.scan !== 'clean' || !projectId}
                  title={
                    d.scan === 'clean' ? 'Preview' : 'Available once the virus check has passed'
                  }
                  className="disabled:opacity-40"
                  onClick={() => setPreviewing(d)}
                >
                  <Eye size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Download ${d.fileName}`}
                  disabled={d.scan !== 'clean'}
                  title={
                    d.scan === 'pending'
                      ? 'The file is being checked for viruses. Try again shortly.'
                      : d.scan === 'infected'
                        ? 'The file was blocked by the virus check'
                        : undefined
                  }
                  className="disabled:opacity-40"
                  onClick={() => void download(d)}
                >
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${d.fileName}`}
                  disabled={!!projectId && !canEdit}
                  className="disabled:opacity-40"
                  onClick={() => void remove(d)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {projectId && previewing && (
        <FilePreviewDialog
          title={previewing.fileName}
          subtitle={previewing.type}
          cacheKey={`sales-document:${previewing.id}`}
          load={() => fetchProjectDocument(projectId, previewing.id)}
          onClose={() => setPreviewing(null)}
        />
      )}

      {projectId && (
        <AddDocumentDrawer
          open={adding}
          projectId={projectId}
          onClose={() => setAdding(false)}
          onSaved={() => setRev((n) => n + 1)}
        />
      )}
    </div>
  )
}
