import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, DataTable } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  editPermission,
  EvidenceList,
  ExportButton,
  lineEstimate,
  localDate,
  Money,
  qty,
  RecordHeader,
  screen,
  sumMoney,
  useAccess,
  useOptionLabel,
  useRecord,
  type RecordOf,
} from '../core'
import { OrderEditor, ScheduleCheck } from './OrderEditor'
import { DimView, Facts, RefLink, useItemInfo } from './parts'

const EDITABLE = new Set(['draft', 'returned'])
export const OPEN_ORDER = new Set(['issued', 'partial'])

/**
 * One purchase order (P10, also embedded by P27): supplier, route and direct-buy justification, commercial terms, lines with
 * their award and requisition sources, costs, taxes and delivery dates, the payment schedule checked against the server's gross,
 * documents, the allowed actions (submit, decide, issue, close, cancellation), the authorized PDF and the history.
 */
export function OrderDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('order', id)
  return (
    <Boundary state={rec} what="The purchase order">
      {(r) => (
        <OrderView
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

function OrderView({ record, onChanged, onReload }: { record: RecordOf<'order'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const [editing, setEditing] = useState(false)
  const d = record.data
  if (editing)
    return (
      <OrderEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const canEdit = EDITABLE.has(record.status) && can(editPermission('order'))
  const open = OPEN_ORDER.has(record.status)
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="order"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="order" record={record} onDone={onChanged} />
            {canEdit && (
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
            ['Order date', localDate(d.ordered_on)],
            ['Route', d.mode === 'direct' ? <Badge tone="warning">Direct purchase</Badge> : <Badge tone="info">Competitive award</Badge>],
            ['Commercial terms', d.terms],
            d.replaces ? ['Replaces', <RefLink key="r" r={d.replaces} label={`Order version ${d.replaces.version}`} />] : null,
            d.amendment_reason ? ['Amendment reason', d.amendment_reason] : null,
          ]}
        />
        {d.mode === 'direct' && (
          <div className="rounded-control bg-warning-soft px-3 py-2 text-caption" role="note">
            <p className="font-semibold">Direct purchase justification</p>
            <p>{d.justification ?? 'None recorded'}</p>
          </div>
        )}
      </RecordHeader>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
        <OrderLines order={d} />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Payment schedule</h2>
        <ScheduleView schedule={d.schedule} gross={record.amounts?.gross ?? null} />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Documents and print</h2>
        <EvidenceList ids={d.documents} />
        {record.status !== 'draft' && (
          <div className="mt-3">
            <ExportButton
              label="Order PDF"
              scopeKey={`${record.id}:${record.version}`}
              report={{
                kind: 'order_pdf',
                start: d.ordered_on,
                end: d.ordered_on,
                vendor_id: d.vendor_id,
                subject: { kind: 'order', id: record.id, version: record.version },
                format: 'pdf',
              }}
            />
            <p className="mt-1 text-caption text-foreground-muted">Issuing never emails the supplier; share the PDF yourself.</p>
          </div>
        )}
      </Card>

      {open && (
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Next steps</h2>
          <div className="flex flex-wrap gap-2">
            {can(editPermission('receipt')) && (
              <>
                <Link className="text-brand hover:underline" to={`${screen('P12').path}/new?order=${record.id}`}>
                  Record a goods receipt
                </Link>
                <Link className="text-brand hover:underline" to={`${screen('P13').path}/new?order=${record.id}`}>
                  Accept services
                </Link>
              </>
            )}
            <Link className="text-brand hover:underline" to={`${screen('P11').path}/${record.id}`}>
              Delivery tracking, amendment and cancellation
            </Link>
          </div>
        </Card>
      )}

      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** The lines of an order with their sources (wide table: scrolls sideways on a phone). */
export function OrderLines({ order }: { order: rc5.Rc5Order }) {
  const item = useOptionLabel('item')
  const store = useOptionLabel('store')
  const info = useItemInfo(order.lines.map((l) => l.item_id))
  return (
    <DataTable
      embedded
      rowKey={(l) => l.key}
      rows={order.lines}
      columns={[
        {
          id: 'i',
          header: 'Item',
          render: (l) => (
            <span className="flex flex-col">
              <span>{item(l.item_id)}</span>
              {info(l.item_id) && <span className="text-caption text-foreground-muted">{info(l.item_id)?.kind === 'service' ? 'Service' : 'Material'}</span>}
            </span>
          ),
        },
        { id: 'q', header: 'Quantity', render: (l) => qty(l.cost.quantity, info(l.item_id)?.unit) },
        { id: 'r', header: 'Unit rate (₹)', render: (l) => l.cost.unit_rate },
        { id: 'd', header: 'Discount', render: (l) => <Money value={l.cost.discount} /> },
        { id: 't', header: 'Tax rate', render: (l) => l.cost.tax_rate },
        { id: 'f', header: 'Freight', render: (l) => <Money value={l.cost.freight} /> },
        { id: 'o', header: 'Other', render: (l) => <Money value={l.cost.other} /> },
        { id: 'b', header: 'Base (estimate)', render: (l) => <Money value={lineEstimate(l.cost.quantity, l.cost.unit_rate, l.cost.discount)} /> },
        { id: 'w', header: 'Expected', render: (l) => localDate(l.delivery_on) },
        { id: 's', header: 'Store', render: (l) => (l.store_id ? store(l.store_id) : '—') },
        {
          id: 'src',
          header: 'Source',
          render: (l) => (
            <span className="flex flex-col text-caption">
              <RefLink r={l.need} />
              {l.award_line && <RefLink r={l.award_line} />}
            </span>
          ),
        },
        { id: 'dim', header: 'Budget dimensions', width: 320, render: (l) => <DimView d={l.dimensions} /> },
      ]}
    />
  )
}

const TERM: Record<rc5.Rc5Term['kind'], string> = { advance: 'Advance', delivery: 'On delivery', milestone: 'Milestone', balance: 'Balance' }

export function ScheduleView({ schedule, gross }: { schedule: readonly rc5.Rc5Term[]; gross: string | null }) {
  return (
    <>
      <ul className="flex flex-col divide-y divide-line">
        {schedule.map((t) => (
          <li key={t.key} className="flex flex-wrap justify-between gap-2 py-2 text-body">
            <span>
              {TERM[t.kind]} · due {localDate(t.due_on)}
            </span>
            <Money value={t.amount} />
          </li>
        ))}
      </ul>
      <ScheduleCheck total={sumMoney(schedule.map((t) => t.amount))} gross={gross} />
    </>
  )
}
