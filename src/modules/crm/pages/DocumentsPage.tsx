import { useState } from 'react'
import { Download, FileText, Plus, Trash2 } from 'lucide-react'
import { Button, EmptyState, PageHeader, Tabs, useToast } from '@shared/components'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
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
  const headerLine = useHeaderLine('Sales')
  const [open, setOpen] = useState(false)
  const [type, setType] = useState('all')
  const docs = db.documents.filter((d) => type === 'all' || d.type === type)
  const add = (
    <Button variant="primary" size="lg" onClick={() => setOpen(true)}>
      <Plus size={14} className="mr-2" /> Add document
    </Button>
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title="Documents"
        subtitle="Brochures, cost sheets, floor plans and agreement templates for the sales team."
        actions={db.documents.length > 0 ? add : undefined}
      />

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
          <ul className="flex flex-col overflow-hidden rounded-card border border-line bg-surface">
            {docs.map((d) => (
              <li
                key={d.id}
                className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 border-t border-line px-4 py-3 text-body first:border-t-0 md:grid-cols-[36px_minmax(0,1fr)_160px_80px_220px_auto]"
              >
                <span className="flex h-[36px] w-[36px] items-center justify-center rounded-control bg-pale text-brand">
                  <FileText size={17} />
                </span>
                <span className="min-w-0 truncate font-medium text-foreground-ink">
                  {d.fileName}
                </span>
                <span className="hidden text-foreground-muted md:block">{d.type}</span>
                <span className="hidden tabular-nums text-foreground-muted md:block">
                  {size(d.sizeBytes)}
                </span>
                <span className="hidden truncate text-foreground-muted md:block">
                  {userName(db, d.uploadedById)} · {fmtDate(d.uploadedAt)}
                </span>
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Download ${d.fileName}`}
                    onClick={() => toast('Download started')}
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-control text-foreground-muted hover:bg-hover hover:text-brand"
                  >
                    <Download size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${d.fileName}`}
                    onClick={() => deleteProjectDocument(d.id)}
                    className="flex h-[32px] w-[32px] items-center justify-center rounded-control text-foreground-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <AddDocumentsDrawer open={open} onClose={() => setOpen(false)} />
    </div>
  )
}
