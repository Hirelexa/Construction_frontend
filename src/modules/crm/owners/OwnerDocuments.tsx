import { useState } from 'react'
import { Download, FileText, Trash2 } from 'lucide-react'
import { Badge, FileDrop, Select, useToast } from '@shared/components'
import { addOwnerDocument, removeOwnerDocument, useDataset } from '@shared/data/store'
import type { OwnerDocument } from '@shared/data/types'
import { fileSize, fmtDay } from '@shared/utils/format'

const TYPES: OwnerDocument['type'][] = [
  'Agreement (signed)',
  'KYC',
  'Sanction letter',
  'Receipt',
  'Other',
]

type Props = { ownerId: string; bookingId?: string }

/** Upload and list an owner's documents (scanned signed agreements, KYC, sanction letters). */
export default function OwnerDocuments({ ownerId, bookingId }: Props) {
  const d = useDataset()
  const toast = useToast()
  const [type, setType] = useState<OwnerDocument['type']>('Agreement (signed)')
  const docs = d.documents.filter(
    (x) => x.ownerId === ownerId && (!bookingId || x.bookingId === bookingId || !x.bookingId),
  )

  return (
    <section aria-label="Documents">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-subheading">Documents</h3>
        <div className="w-[190px]">
          <Select
            aria-label="Document type"
            options={TYPES}
            value={type}
            onChange={(e) => setType(e.target.value as OwnerDocument['type'])}
          />
        </div>
      </div>
      <FileDrop
        label="Upload a scanned document"
        hint={`Saved as ${type}`}
        onFiles={(files) => {
          files.forEach((f) =>
            addOwnerDocument({ ownerId, bookingId, name: f.name, type, size: fileSize(f.size) }),
          )
          toast(`${files.length} document${files.length > 1 ? 's' : ''} uploaded`)
        }}
      />
      <ul className="mt-3 flex flex-col gap-2">
        {docs.map((x) => (
          <li
            key={x.id}
            className="flex items-center gap-3 rounded-control border border-line px-3 py-2"
          >
            <FileText size={16} className="shrink-0 text-brand" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-body">{x.name}</div>
              <div className="text-caption text-foreground-muted">
                {fmtDay(x.uploadedAt)} · {x.uploadedBy} · {x.size}
              </div>
            </div>
            <Badge tone="outline">{x.type}</Badge>
            <button
              type="button"
              aria-label={`Download ${x.name}`}
              title="Download"
              onClick={() => toast(`Downloading ${x.name}`)}
              className="text-foreground-muted hover:text-brand"
            >
              <Download size={15} />
            </button>
            <button
              type="button"
              aria-label={`Delete ${x.name}`}
              title="Delete"
              onClick={() => (removeOwnerDocument(x.id), toast('Document removed'))}
              className="text-foreground-muted hover:text-danger"
            >
              <Trash2 size={15} />
            </button>
          </li>
        ))}
        {docs.length === 0 && (
          <li className="py-3 text-center text-body text-foreground-muted">No documents yet</li>
        )}
      </ul>
    </section>
  )
}
