import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, DataTable } from '@shared/components'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  editPermission,
  EvidenceList,
  localDate,
  qty,
  RecordHeader,
  screen,
  useAccess,
  useOptionLabel,
  useRecord,
  type RecordOf,
} from '../core'
import { Facts, LinkedExceptions, RefLink } from '../orders/parts'
import { isPositive, sumQty } from '../orders/qty'
import { StoreBalances } from '../receiving/ReceiptDetail'
import { InspectionEditor } from './InspectionEditor'

const EDITABLE = new Set(['draft', 'returned'])

/**
 * One quality inspection (P14, also embedded by P27): the receipt it checks, accepted, rejected and reasons per line,
 * certificates, the stock effect (accepted to stock and invoiceable, rejected never available, the rest in quarantine), the
 * store's current buckets, a failed-QC exception if one was opened, and the way to return goods.
 */
export function InspectionDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('inspection', id)
  return (
    <Boundary state={rec} what="The inspection">
      {(r) => (
        <InspectionView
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

function InspectionView({ record, onChanged, onReload }: { record: RecordOf<'inspection'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const [editing, setEditing] = useState(false)
  const item = useOptionLabel('item')
  const store = useOptionLabel('store')
  const d = record.data
  const receipt = useRecord('receipt', d.receipt.id)
  const rc = receipt.status === 'ready' ? receipt.data : undefined
  const order = useRecord('order', rc?.data.order.id)
  const o = order.status === 'ready' ? order.data : undefined
  const rline = (k?: string) => rc?.data.lines.find((l) => l.key === k)
  const itemOf = (k?: string) => o?.data.lines.find((x) => x.key === rline(k)?.order_line.line_key)?.item_id
  if (editing)
    return (
      <InspectionEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const posted = record.status === 'posted'
  const acc = sumQty(d.lines.map((l) => l.accepted))
  const rej = sumQty(d.lines.map((l) => l.rejected))
  const returnable = d.lines.some((l) => isPositive(l.rejected) || isPositive(l.accepted))
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="inspection"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="inspection" record={record} onDone={onChanged} />
            {EDITABLE.has(record.status) && can(editPermission('inspection')) && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <Facts
          rows={[
            ['Receipt', <RefLink key="r" r={d.receipt} label={rc ? `${rc.reference} v${d.receipt.version}` : `Receipt v${d.receipt.version}`} />],
            ['Inspected on', localDate(d.inspected_on)],
            ['Store', rc?.data.store_id ? store(rc.data.store_id) : '—'],
          ]}
        />
      </RecordHeader>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
        <DataTable
          embedded
          rowKey={(l) => l.key}
          rows={d.lines}
          columns={[
            { id: 'i', header: 'Item', render: (l) => item(itemOf(l.receipt_line.line_key)) },
            { id: 'd', header: 'Delivered', render: (l) => qty(rline(l.receipt_line.line_key)?.delivered ?? null) },
            { id: 'dm', header: 'Damaged', render: (l) => qty(rline(l.receipt_line.line_key)?.damaged ?? null) },
            { id: 'a', header: 'Accepted', render: (l) => qty(l.accepted) },
            { id: 'r', header: 'Rejected', render: (l) => qty(l.rejected) },
            { id: 'w', header: 'Reason', render: (l) => l.reason ?? '—' },
          ]}
        />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Stock and invoicing effect</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-control border border-line p-3">
            <p className="text-caption text-foreground-muted">{posted ? 'Accepted into stock, invoiceable' : 'Will be accepted (when posted)'}</p>
            <p className="text-body font-semibold">{qty(acc)}</p>
          </div>
          <div className="rounded-control border border-line p-3">
            <p className="text-caption text-foreground-muted">{posted ? 'Rejected, never available' : 'Will be rejected'}</p>
            <p className="text-body font-semibold">{qty(rej)}</p>
          </div>
          <div className="rounded-control border border-line p-3">
            <p className="text-caption text-foreground-muted">Quarantine</p>
            <p className="text-body">Anything not yet accepted or rejected stays in quarantine.</p>
          </div>
        </div>
        <p className="mt-2 text-caption text-foreground-muted">
          Invoiceable is accepted less returned and already billed; matching uses the server's figure.
        </p>
        {rc?.data.store_id && <StoreBalances storeId={rc.data.store_id} itemIds={d.lines.map((l) => itemOf(l.receipt_line.line_key) ?? '').filter(Boolean)} />}
        {posted && returnable && can(editPermission('return')) && (
          <Link className="mt-3 inline-block text-brand hover:underline" to={`${screen('P15').path}/new?inspection=${record.id}`}>
            Return goods to the supplier
          </Link>
        )}
      </Card>

      <LinkedExceptions sourceId={record.id} title="Quality exceptions" />

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Certificates and reports</h2>
        <EvidenceList ids={d.documents} />
      </Card>

      <AuditTrail subjectId={record.id} />
    </div>
  )
}
