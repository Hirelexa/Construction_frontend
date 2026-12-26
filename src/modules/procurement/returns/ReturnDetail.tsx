import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, DataTable } from '@shared/components'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  docPath,
  docs,
  editPermission,
  EvidenceList,
  localDate,
  Money,
  qty,
  RecordHeader,
  StatusBadge,
  useAccess,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  type RecordOf,
} from '../core'
import { Facts, LinkedExceptions, RefLink } from '../orders/parts'
import { LotLabel, RESOLUTION } from './parts'
import { ReturnEditor } from './ReturnEditor'

const EDITABLE = new Set(['draft', 'returned'])

/**
 * One supplier return (P15, also embedded by P27): lots by source bucket, the replacement or credit consequence, invoice lines,
 * dispatch proof, the credit exception the server opened and the credit notes recorded against it.
 */
export function ReturnDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('return', id)
  return (
    <Boundary state={rec} what="The return">
      {(r) => (
        <ReturnView
          record={r}
          onReload={rec.reload}
          onChanged={() => {
            rec.reload()
            onChanged?.()
          }}
        />
      )}
    </Boundary>
  )
}

function ReturnView({ record, onChanged, onReload }: { record: RecordOf<'return'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const [editing, setEditing] = useState(false)
  const d = record.data
  if (editing)
    return (
      <ReturnEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="return"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="return" record={record} onDone={onChanged} />
            {EDITABLE.has(record.status) && can(editPermission('return')) && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <Facts
          rows={[
            ['Supplier', vendor(d.vendor_id)],
            ['Return date', localDate(d.on)],
            ['Resolution', <Badge key="r" tone={d.resolution === 'credit' ? 'warning' : 'info'}>{RESOLUTION[d.resolution].title}</Badge>],
            ['Reason', d.reason],
          ]}
        />
        <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
          {RESOLUTION[d.resolution].effect}
        </p>
      </RecordHeader>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Returned lots</h2>
        <DataTable
          embedded
          rowKey={(l) => l.key}
          rows={d.lines}
          columns={[
            { id: 'lot', header: 'Lot', width: 260, render: (l) => <LotLabel r={l.receipt_line} bucket={l.from_bucket} /> },
            { id: 'q', header: 'Quantity', render: (l) => qty(l.quantity) },
            { id: 'inv', header: 'Invoice line', render: (l) => (l.invoice_line ? <RefLink r={l.invoice_line} /> : 'Not invoiced') },
          ]}
        />
      </Card>

      {d.resolution === 'credit' && <LinkedExceptions sourceId={record.id} title="Credit awaited" />}
      {d.resolution === 'credit' && <CreditNotes returnId={record.id} />}

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Dispatch proof</h2>
        <EvidenceList ids={d.documents} />
      </Card>

      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** Supplier credit notes recorded against this return (P19), with their state. */
function CreditNotes({ returnId }: { returnId: string }) {
  const { projectId, can } = useAccess()
  const allowed = can(viewPermission('adjustment'))
  const q = useP5Query(
    `ret-credits:${projectId}:${returnId}`,
    (signal) => docs.list(projectId, { kind: 'adjustment', source_id: returnId, limit: 50 }, { signal }),
    allowed,
  )
  if (!allowed) return null
  return (
    <Card>
      <h2 className="mb-2 text-subheading font-semibold">Supplier credit notes</h2>
      <Boundary state={q} what="Credit notes" isEmpty={(p) => p.items.length === 0} emptyTitle="No credit note recorded yet">
        {(p) => (
          <ul className="flex flex-col divide-y divide-line">
            {p.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="text-brand hover:underline" to={docPath('adjustment', s.id)}>
                  {s.reference}
                </Link>
                <span className="flex items-center gap-2">
                  <StatusBadge status={s.status} />
                  <Money value={s.amount} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Boundary>
    </Card>
  )
}
