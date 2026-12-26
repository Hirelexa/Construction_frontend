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
  qty,
  RecordHeader,
  screen,
  stock,
  StatusBadge,
  today,
  useAccess,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  type RecordOf,
} from '../core'
import { Facts, RefLink, useItemInfo } from '../orders/parts'
import { subQty } from '../orders/qty'
import { ReceiptEditor } from './ReceiptEditor'

const EDITABLE = new Set(['draft', 'returned'])

/**
 * One receipt (P12 goods, P13 service; also embedded by P27). Goods show the gate entry apart from the stock effect: posted
 * quantities sit in the store's quarantine until inspected and damaged quantities never become available. A service acceptance
 * shows no store movement. `screenId` says which screen is showing it, so a receipt of the other kind links to its own screen.
 */
export function ReceiptDetail({ id, onChanged, screenId }: { id: string; onChanged?: () => void; screenId?: 'P12' | 'P13' }) {
  const rec = useRecord('receipt', id)
  return (
    <Boundary state={rec} what="The receipt">
      {(r) => (
        <ReceiptView
          record={r}
          screenId={screenId}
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

function ReceiptView({
  record,
  onChanged,
  onReload,
  screenId,
}: {
  record: RecordOf<'receipt'>
  onChanged: () => void
  onReload: () => void
  screenId?: 'P12' | 'P13'
}) {
  const { can } = useAccess()
  const [editing, setEditing] = useState(false)
  const d = record.data
  const goods = d.kind === 'goods'
  const vendor = useOptionLabel('vendor')
  const store = useOptionLabel('store')
  const item = useOptionLabel('item')
  const order = useRecord('order', d.order.id)
  const o = order.status === 'ready' ? order.data : undefined
  const lineOf = (key?: string) => o?.data.lines.find((l) => l.key === key)
  const info = useItemInfo(o?.data.lines.map((l) => l.item_id) ?? [])
  if (editing)
    return (
      <ReceiptEditor
        kind={d.kind}
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const other = screenId === 'P12' && !goods ? 'P13' : screenId === 'P13' && goods ? 'P12' : null
  const posted = record.status === 'posted'
  return (
    <div className="flex flex-col gap-4">
      {other && (
        <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
          This is a {goods ? 'goods receipt' : 'service acceptance'}.{' '}
          <Link className="text-brand hover:underline" to={`${screen(other).path}/${record.id}`}>
            Open it in {screen(other).title.toLowerCase()}
          </Link>
        </p>
      )}
      <RecordHeader
        kind="receipt"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="receipt" record={record} onDone={onChanged} />
            {EDITABLE.has(record.status) && can(editPermission('receipt')) && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={goods ? 'info' : 'neutral'}>{goods ? 'Goods receipt' : 'Service acceptance'}</Badge>
        </div>
      </RecordHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">{goods ? 'Gate entry' : 'Service reference'}</h2>
          <Facts
            rows={[
              ['Order', <RefLink key="o" r={d.order} label={o ? `${o.reference} v${d.order.version}` : `Order v${d.order.version}`} />],
              ['Supplier', o ? vendor(o.data.vendor_id) : '—'],
              [goods ? 'Receipt date' : 'Acceptance date', localDate(d.received_on)],
              [goods ? 'Supplier delivery slip' : 'Service reference', d.delivery_reference],
              goods ? ['Gate entry', d.gate_entry ?? '—'] : null,
              goods ? ['Store', d.store_id ? store(d.store_id) : '—'] : null,
            ]}
          />
        </Card>
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Stock effect</h2>
          {!goods ? (
            <p className="text-body">No store movement: a service acceptance never creates stock. Accepted quantities become invoiceable.</p>
          ) : posted ? (
            <p className="text-body">
              Delivered quantities are held in quarantine at {d.store_id ? store(d.store_id) : 'the store'} under reference{' '}
              <strong>{record.reference}</strong> until inspected. Damaged quantities never become available.
            </p>
          ) : (
            <p className="text-body">Nothing moves until this receipt is posted. Gate entry alone is not accepted stock.</p>
          )}
          {goods && posted && d.store_id && <StoreBalances storeId={d.store_id} itemIds={o?.data.lines.map((l) => l.item_id) ?? []} />}
        </Card>
      </div>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
        <DataTable
          embedded
          rowKey={(l) => l.key}
          rows={d.lines}
          columns={[
            {
              id: 'i',
              header: 'Item',
              render: (l) => {
                const ol = lineOf(l.order_line.line_key)
                return ol ? item(ol.item_id) : `Order line ${l.order_line.line_key?.slice(0, 8) ?? ''}`
              },
            },
            { id: 'o', header: 'Ordered', render: (l) => qty(lineOf(l.order_line.line_key)?.cost.quantity ?? null) },
            { id: 'd', header: goods ? 'Delivered' : 'Accepted', render: (l) => qty(l.delivered, info(lineOf(l.order_line.line_key)?.item_id ?? '')?.unit) },
            ...(goods
              ? [
                  { id: 'dm', header: 'Damaged', render: (l: (typeof d.lines)[number]) => qty(l.damaged) },
                  { id: 'q', header: 'To inspection', render: (l: (typeof d.lines)[number]) => qty(subQty(l.delivered, l.damaged)) },
                  { id: 'b', header: 'Batch', render: (l: (typeof d.lines)[number]) => l.batch ?? '—' },
                  { id: 'x', header: 'Expiry', render: (l: (typeof d.lines)[number]) => localDate(l.expires_on) },
                ]
              : []),
          ]}
        />
      </Card>

      {goods && <Inspections receipt={record} />}

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">{goods ? 'Photos and documents' : 'Completion evidence'}</h2>
        <EvidenceList ids={d.documents} />
      </Card>

      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** Current quarantine, accepted and available at the receiving store for this order's items (server balances, today). */
export function StoreBalances({ storeId, itemIds }: { storeId: string; itemIds: readonly string[] }) {
  const { projectId, ctx, can } = useAccess()
  const item = useOptionLabel('item')
  const on = today(ctx?.timezone)
  const ids = new Set(itemIds)
  const q = useP5Query(
    `rcpt-bal:${projectId}:${storeId}:${on}`,
    (signal) => stock.balances(projectId, { as_of: on, store_id: storeId, limit: 100 }, { signal }),
    can('procurement_stock:view'),
  )
  if (!can('procurement_stock:view')) return null
  return (
    <div className="mt-3">
      <Boundary state={q} what="Store balances">
        {(p) => (
          <ul className="flex flex-col gap-1 text-caption">
            {p.items
              .filter((b) => ids.has(b.item_id))
              .map((b) => (
                <li key={b.item_id} className="flex flex-wrap gap-x-3">
                  <span className="font-medium">{item(b.item_id)}</span>
                  <span>Quarantine {qty(b.quarantine, b.unit)}</span>
                  <span>Accepted {qty(b.accepted, b.unit)}</span>
                  <span>Available {qty(b.available, b.unit)}</span>
                </li>
              ))}
          </ul>
        )}
      </Boundary>
      <p className="mt-1 text-caption text-foreground-muted">Store balances as of {localDate(on)}, all sources together.</p>
    </div>
  )
}

/** Inspections recorded against this receipt and the way to start one. */
function Inspections({ receipt }: { receipt: RecordOf<'receipt'> }) {
  const { projectId, can } = useAccess()
  const allowed = can(viewPermission('inspection'))
  const q = useP5Query(
    `rcpt-ins:${projectId}:${receipt.id}:${receipt.version}`,
    (signal) => docs.list(projectId, { kind: 'inspection', source_id: receipt.id, limit: 50 }, { signal }),
    allowed,
  )
  if (!allowed) return null
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading font-semibold">Quality inspections</h2>
        {receipt.status === 'posted' && can(editPermission('inspection')) && (
          <Link className="text-brand hover:underline" to={`${screen('P14').path}/new?receipt=${receipt.id}`}>
            Inspect this receipt
          </Link>
        )}
      </div>
      <Boundary state={q} what="Inspections" isEmpty={(p) => p.items.length === 0} emptyTitle="Not inspected yet: everything delivered is in quarantine">
        {(p) => (
          <ul className="flex flex-col divide-y divide-line">
            {p.items.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link className="text-brand hover:underline" to={docPath('inspection', s.id)}>
                  {s.reference}
                </Link>
                <span className="flex items-center gap-2 text-caption">
                  {localDate(s.event_on)} <StatusBadge status={s.status} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </Boundary>
    </Card>
  )
}
