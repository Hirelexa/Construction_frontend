import { useState } from 'react'
import { Download, FileText, Plus, Trash2 } from 'lucide-react'
import { Button, EmptyState, Tabs, Text, useToast } from '@shared/components'
import AddDocumentsDrawer from '../components/AddDocumentsDrawer'
import { DOCUMENT_TYPES } from '../constants'
import { fmtDate } from '../format'
import { userName } from '../services/activityService'
import { deleteProjectDocument } from '../services/documentService'
import { useDb } from '../store'

const size = (b: number) =>
  b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

export default function DocumentsPage() {
  const db = useDb()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [type, setType] = useState('all')
  const docs = db.documents.filter((d) => type === 'all' || d.type === type)
  const add = (
    <Button variant="primary" size="lg" onClick={() => setOpen(true)}>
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
        {db.documents.length > 0 && add}
      </header>

      {db.documents.length === 0 ? (
        <EmptyState
          icon={<FileText size={32} />}
          title="No documents yet"
          description="Add brochures, cost sheets and plans so your team can find and share them."
          action={add}
        />
      ) : (
        <>
          <Tabs
            label="Document types"
            active={type}
            onChange={setType}
            items={[
              { id: 'all', label: 'All', count: db.documents.length },
              ...DOCUMENT_TYPES.filter((t) => db.documents.some((d) => d.type === t)).map((t) => ({
                id: t,
                label: t,
                count: db.documents.filter((d) => d.type === t).length,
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
                <span className="text-foreground-muted">{d.type}</span>
                <span className="text-foreground-muted">{size(d.sizeBytes)}</span>
                <span className="text-foreground-muted">
                  {userName(db, d.uploadedById)} · {fmtDate(d.uploadedAt)}
                </span>
                <button
                  type="button"
                  aria-label={`Download ${d.fileName}`}
                  onClick={() => toast('Download started')}
                >
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${d.fileName}`}
                  onClick={() => deleteProjectDocument(d.id)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <AddDocumentsDrawer open={open} onClose={() => setOpen(false)} />
    </div>
  )
}
