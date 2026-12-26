import { useState } from 'react'
import { Badge, Button, Card, DataTable } from '@shared/components'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  editPermission,
  EvidenceList,
  localDate,
  qty,
  RecordHeader,
  stock,
  today,
  useAccess,
  useOptionLabel,
  useP5Query,
  useRecord,
  type RecordOf,
} from '../core'
import { DimView, Facts, RefLink } from '../orders/parts'
import { MaterialNote, MovementTable } from './Ledger'
import { StockEditor, STOCK_KIND } from './StockEditor'

const EDITABLE = new Set(['draft', 'returned'])

/**
 * One stock document (P16, also embedded by P27): kind, store (and destination), reason, lines, documents and, once posted, the
 * ledger movements it made. A transfer shows both legs: out of the source store and into the destination.
 */
export function StockDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('stock', id)
  return (
    <Boundary state={rec} what="The stock document">
      {(r) => (
        <StockView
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

function StockView({ record, onChanged, onReload }: { record: RecordOf<'stock'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const [editing, setEditing] = useState(false)
  const store = useOptionLabel('store')
  const item = useOptionLabel('item')
  const d = record.data
  if (editing)
    return (
      <StockEditor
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
        kind="stock"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="stock" record={record} onDone={onChanged} />
            {EDITABLE.has(record.status) && can(editPermission('stock')) && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <Facts
          rows={[
            ['Kind', <Badge key="k" tone="info">{STOCK_KIND[d.kind].title}</Badge>],
            [d.kind === 'transfer' ? 'From store' : 'Store', store(d.store_id)],
            d.kind === 'transfer' ? ['To store', d.destination_id ? store(d.destination_id) : '—'] : null,
            ['Date', localDate(d.on)],
            ['Reason', d.reason],
          ]}
        />
        <MaterialNote />
      </RecordHeader>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
        <DataTable
          embedded
          rowKey={(l) => l.key}
          rows={d.lines}
          columns={[
            { id: 'i', header: 'Item', render: (l) => item(l.item_id) },
            { id: 'q', header: 'Quantity', render: (l) => qty(l.quantity) },
            { id: 'c', header: 'Unit cost (₹)', render: (l) => l.unit_cost ?? '—' },
            { id: 'r', header: 'Receipt lot', render: (l) => (l.receipt_line ? <RefLink r={l.receipt_line} /> : '—') },
            { id: 'd', header: 'Budget dimensions', width: 320, render: (l) => (l.dimensions ? <DimView d={l.dimensions} /> : '—') },
          ]}
        />
      </Card>

      {record.status === 'posted' || record.status === 'reversed' ? (
        <Legs record={record} />
      ) : (
        <Card>
          <p className="text-body">Nothing has moved yet: stock changes only when the server posts this document.</p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Supporting documents</h2>
        <EvidenceList ids={d.documents} />
      </Card>

      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** The ledger movements this document made, read from rc5ListStockMovements for its date and store(s). */
function Legs({ record }: { record: RecordOf<'stock'> }) {
  const { projectId, can, ctx } = useAccess()
  const store = useOptionLabel('store')
  const d = record.data
  const stores = [d.store_id, ...(d.kind === 'transfer' && d.destination_id ? [d.destination_id] : [])]
  const end = today(ctx?.timezone)
  const q = useP5Query(
    `legs:${projectId}:${record.id}:${record.version}:${end}`,
    () =>
      Promise.all(stores.map((s) => stock.movements(projectId, { start: d.on, end: end < d.on ? d.on : end, store_id: s, limit: 100 }))).then((pages) =>
        pages.flatMap((p) => p.items).filter((m) => m.source.id === record.id),
      ),
    can('procurement_stock:view'),
  )
  if (!can('procurement_stock:view')) return null
  return (
    <Card padded={false}>
      <h2 className="px-4 pt-4 text-subheading font-semibold">{d.kind === 'transfer' ? 'Both legs of the transfer' : 'Ledger movements'}</h2>
      <Boundary state={q} what="Movements" isEmpty={(m) => m.length === 0} emptyTitle="No movements found in the first page for these stores">
        {(moves) =>
          d.kind === 'transfer' ? (
            <div className="flex flex-col gap-2">
              {stores.map((s, i) => (
                <section key={s}>
                  <h3 className="px-4 pt-2 text-label font-semibold">
                    {i === 0 ? 'Out of' : 'Into'} {store(s)}
                  </h3>
                  <MovementTable rows={moves.filter((m) => m.store_id === s)} />
                </section>
              ))}
            </div>
          ) : (
            <MovementTable rows={moves} />
          )
        }
      </Boundary>
    </Card>
  )
}
