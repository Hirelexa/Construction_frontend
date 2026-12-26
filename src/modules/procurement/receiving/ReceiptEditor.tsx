import { useEffect } from 'react'
import { Badge, Button, Card, DataTable, FormField, Input } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  compareDecimal,
  DraftFooter,
  editPermission,
  EvidenceUpload,
  localDate,
  newLineKey,
  OptionSelect,
  qty,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useOptionLabel,
  useRecord,
  type RecordOf,
} from '../core'
import { DocPicker, Facts, useItemInfo, useOrderProgress } from '../orders/parts'
import { decimalError, isPositive, pad, subQty } from '../orders/qty'

type Receipt = rc5.Rc5Receipt
type Received = rc5.Rc5Received

const blank = (kind: Receipt['kind'], on: string): Receipt => ({
  order: { kind: 'order', id: '', version: 0 },
  kind,
  received_on: on,
  delivery_reference: '',
  lines: [],
  documents: [],
})

/**
 * P12 goods receipt / P13 service acceptance editor. Goods: an issued order's remaining lines, the receiving store, gate entry,
 * the supplier's delivery slip, receipt date, batch, expiry, delivered and damaged quantities (damaged is part of delivered) and
 * photos; posted goods go to the store's quarantine, never straight to available stock. Services: eligible service lines, the
 * service reference, acceptance date and completion evidence, with no store and no stock movement.
 */
export function ReceiptEditor({
  kind,
  record,
  orderId,
  onSaved,
  onCancel,
  onReload,
}: {
  kind: Receipt['kind']
  record?: RecordOf<'receipt'>
  orderId?: string
  onSaved: (r: RecordOf<'receipt'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const item = useOptionLabel('item')
  const draft = useDraft('receipt', record?.data ?? blank(kind, today(ctx?.timezone)), record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const goods = d.kind === 'goods'
  const set = (patch: Partial<Receipt>) => draft.setData((x) => ({ ...x, ...patch }))
  const order = useRecord('order', d.order.id || orderId || undefined)
  const o = order.status === 'ready' ? order.data : undefined
  // The order reference carries the order's current version; a deep link (`?order=`) fills it once the order is read.
  useEffect(() => {
    if (!o || d.lines.length > 0) return
    if (d.order.id !== o.id || d.order.version !== o.version)
      draft.setData((x) => ({
        ...x,
        order: { kind: 'order', id: o.id, version: o.version },
        ...(goods && !x.store_id ? { store_id: o.data.lines.find((l) => l.store_id)?.store_id } : {}),
      }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o?.id, o?.version])
  const progress = useOrderProgress(o)
  const info = useItemInfo(o?.data.lines.map((l) => l.item_id) ?? [])
  const eligible = (o?.data.lines ?? []).filter((l) => {
    const k = info(l.item_id)?.kind
    return goods ? k !== 'service' : k !== 'material'
  })
  const idx = (lineKey: string) => d.lines.findIndex((r) => r.order_line.line_key === lineKey)
  const setRow = (lineKey: string, patch: Partial<Received>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((r) => (r.order_line.line_key === lineKey ? { ...r, ...patch } : r)) }))
  const toggle = (l: rc5.Rc5OrderLine, on: boolean) =>
    draft.setData((x) => ({
      ...x,
      lines: on
        ? [
            ...x.lines,
            {
              key: newLineKey(),
              order_line: { kind: 'order', id: o!.id, version: o!.version, line_key: l.key },
              delivered: '',
              damaged: '0.000',
            },
          ]
        : x.lines.filter((r) => r.order_line.line_key !== l.key),
    }))
  const clean = useAllClean(d.documents)
  const done = (k: string) => progress.data?.lines.get(k)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">{goods ? 'Order and gate entry' : 'Order and service reference'}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DocPicker
            kind="order"
            statuses={['issued', 'partial']}
            label="Issued order"
            value={d.order.id}
            disabled={d.lines.length > 0}
            onChange={(id, s) => set({ order: { kind: 'order', id, version: s?.version ?? 0 }, lines: [] })}
          />
          {goods && (
            <FormField label="Receiving store" required error={f['store_id']}>
              <OptionSelect kind="store" value={d.store_id ?? ''} onChange={(v) => set({ store_id: v || undefined })} />
            </FormField>
          )}
          <FormField label={goods ? 'Receipt date' : 'Acceptance date'} required error={f['received_on']}>
            <Input type="date" value={d.received_on} onChange={(e) => set({ received_on: e.target.value })} />
          </FormField>
          <FormField label={goods ? 'Supplier delivery slip' : 'Service reference'} required error={f['delivery_reference']}>
            <Input maxLength={500} value={d.delivery_reference} onChange={(e) => set({ delivery_reference: e.target.value })} />
          </FormField>
          {goods && (
            <FormField label="Gate entry reference" error={f['gate_entry']}>
              <Input maxLength={500} value={d.gate_entry ?? ''} onChange={(e) => set({ gate_entry: e.target.value || undefined })} />
            </FormField>
          )}
        </div>
        {d.lines.length > 0 && <p className="mt-2 text-caption text-foreground-muted">Clear the lines below to choose another order.</p>}
        {o && (
          <div className="mt-3">
            <Facts
              rows={[
                ['Supplier', vendor(o.data.vendor_id)],
                ['Order', `${o.reference} v${o.version}`],
                ['Ordered on', localDate(o.data.ordered_on)],
              ]}
            />
          </div>
        )}
        {goods ? (
          <p className="mt-3 rounded-control bg-info-soft px-3 py-2 text-caption" role="note">
            Gate entry records what arrived. Posted goods go to the store's quarantine; they become available only after inspection (or
            the policy's traceable auto-acceptance). Damaged quantity is never available.
          </p>
        ) : (
          <p className="mt-3 rounded-control bg-info-soft px-3 py-2 text-caption" role="note">
            A service acceptance creates no store movement and no stock. Record the service period and completion in the evidence below.
          </p>
        )}
      </Card>

      {o && (
        <Card padded={false}>
          <h2 className="px-4 pt-4 text-subheading font-semibold">{goods ? 'Delivered lines' : 'Accepted service lines'}</h2>
          {f['lines'] && <p role="alert" className="px-4 text-caption text-danger">{f['lines']}</p>}
          {progress.data && !progress.data.complete && (
            <p className="mx-4 mt-2 text-caption text-warning">Earlier receipts could not all be read; "already received" may be understated.</p>
          )}
          <DataTable
            embedded
            rowKey={(l) => l.key}
            rows={eligible}
            emptyMessage={goods ? 'No material lines on this order' : 'No service lines on this order'}
            columns={[
              {
                id: 'on',
                header: 'Include',
                width: 90,
                render: (l) => (
                  <input
                    type="checkbox"
                    aria-label={`Include ${item(l.item_id)}`}
                    checked={idx(l.key) >= 0}
                    onChange={(e) => toggle(l, e.target.checked)}
                  />
                ),
              },
              { id: 'i', header: 'Item', render: (l) => item(l.item_id) },
              { id: 'o', header: 'Ordered', render: (l) => qty(l.cost.quantity, info(l.item_id)?.unit) },
              { id: 'p', header: 'Already received', render: (l) => qty(done(l.key)?.delivered ?? (progress.data ? '0.000' : null)) },
              {
                id: 'r',
                header: 'Remaining (guidance)',
                render: (l) => {
                  const rest = subQty(l.cost.quantity, done(l.key)?.delivered ?? '0.000')
                  return isPositive(rest) ? <Badge tone="info">{qty(rest)}</Badge> : <Badge>{qty(rest)}</Badge>
                },
              },
              {
                id: 'dl',
                header: goods ? 'Delivered' : 'Accepted',
                width: 150,
                render: (l) => {
                  const i = idx(l.key)
                  if (i < 0) return '—'
                  const r = d.lines[i]
                  const rest = subQty(l.cost.quantity, done(l.key)?.delivered ?? '0.000')
                  const over = rest && r.delivered && decimalError(r.delivered, 'qty') === undefined && compareDecimal(r.delivered, rest, 3) > 0
                  return (
                    <FormField label="Quantity" error={f[`lines.${i}.delivered`] ?? (r.delivered ? decimalError(r.delivered, 'qty') : undefined)}>
                      <Input
                        inputMode="decimal"
                        value={r.delivered}
                        onChange={(e) => setRow(l.key, { delivered: e.target.value })}
                        onBlur={(e) => setRow(l.key, { delivered: pad(e.target.value, 3) })}
                      />
                      {over && <span className="text-caption text-warning">More than the remaining quantity; the server applies tolerance.</span>}
                    </FormField>
                  )
                },
              },
              ...(goods
                ? [
                    {
                      id: 'dm',
                      header: 'Damaged',
                      width: 150,
                      render: (l: rc5.Rc5OrderLine) => {
                        const i = idx(l.key)
                        if (i < 0) return '—'
                        const r = d.lines[i]
                        const tooMany =
                          decimalError(r.damaged, 'qty') === undefined &&
                          decimalError(r.delivered, 'qty') === undefined &&
                          compareDecimal(r.damaged, r.delivered, 3) > 0
                        return (
                          <FormField
                            label="Damaged"
                            error={f[`lines.${i}.damaged`] ?? decimalError(r.damaged, 'qty') ?? (tooMany ? 'Cannot exceed delivered' : undefined)}
                          >
                            <Input
                              inputMode="decimal"
                              value={r.damaged}
                              onChange={(e) => setRow(l.key, { damaged: e.target.value })}
                              onBlur={(e) => setRow(l.key, { damaged: pad(e.target.value, 3) })}
                            />
                          </FormField>
                        )
                      },
                    },
                    {
                      id: 'b',
                      header: 'Batch',
                      width: 150,
                      render: (l: rc5.Rc5OrderLine) => {
                        const i = idx(l.key)
                        if (i < 0) return '—'
                        return (
                          <FormField label="Batch" error={f[`lines.${i}.batch`]}>
                            <Input maxLength={500} value={d.lines[i].batch ?? ''} onChange={(e) => setRow(l.key, { batch: e.target.value || undefined })} />
                          </FormField>
                        )
                      },
                    },
                    {
                      id: 'x',
                      header: 'Expiry',
                      width: 160,
                      render: (l: rc5.Rc5OrderLine) => {
                        const i = idx(l.key)
                        if (i < 0) return '—'
                        return (
                          <FormField label="Expires on" error={f[`lines.${i}.expires_on`]}>
                            <Input
                              type="date"
                              value={d.lines[i].expires_on ?? ''}
                              onChange={(e) => setRow(l.key, { expires_on: e.target.value || undefined })}
                            />
                          </FormField>
                        )
                      },
                    },
                  ]
                : []),
            ]}
          />
          <p className="px-4 py-2 text-caption text-foreground-muted">
            Remaining is guidance from posted receipts you can see; the preview shows the server's remaining quantity and refuses an
            over-receipt. A delivery slip can be used once per supplier and order.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">{goods ? 'Photos and delivery documents' : 'Completion evidence'}</h2>
        <EvidenceUpload
          purpose="receipt"
          label={goods ? 'Add photos or the delivery slip' : 'Add completion proof (include the service period)'}
          value={d.documents}
          onChange={(ids) => set({ documents: ids })}
        />
        {clean === false && <p className="mt-2 text-caption text-warning">Some files are not clean yet; posting waits for the scan.</p>}
      </Card>

      <Card>
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('receipt'))} onSaved={onSaved} onReload={onReload} />
        {onCancel && (
          <Button className="mt-3" variant="ghost" onClick={onCancel}>
            Close without saving
          </Button>
        )}
      </Card>
    </div>
  )
}
