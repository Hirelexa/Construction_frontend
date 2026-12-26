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
  qty,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useOptionLabel,
  useRecord,
  type RecordOf,
} from '../core'
import { DocPicker, Facts, RefLink } from '../orders/parts'
import { decimalError, isNegative, isPositive, pad, subQty, sumQty } from '../orders/qty'
import { StoreBalances } from '../receiving/ReceiptDetail'
import { useInspected } from './useInspected'

type Inspection = rc5.Rc5Inspection
type Quality = rc5.Rc5Quality

const blank = (on: string): Inspection => ({ receipt: { kind: 'receipt', id: '', version: 0 }, inspected_on: on, lines: [], documents: [] })

const ok = (v: string) => decimalError(v, 'qty') === undefined

/**
 * P14 inspection editor: a posted goods receipt's lines with what is still to inspect (delivered less already accepted and
 * rejected), accepted, rejected and unresolved quantities with reasons and certificates. Unresolved stays in quarantine;
 * accepted becomes stock and invoiceable; rejected is never available and may be returned. Guidance only: the server decides
 * the unchecked quantity at preview and post.
 */
export function InspectionEditor({
  record,
  receiptId,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'inspection'>
  receiptId?: string
  onSaved: (r: RecordOf<'inspection'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const item = useOptionLabel('item')
  const vendor = useOptionLabel('vendor')
  const store = useOptionLabel('store')
  const draft = useDraft('inspection', record?.data ?? blank(today(ctx?.timezone)), record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Inspection>) => draft.setData((x) => ({ ...x, ...patch }))
  const receipt = useRecord('receipt', d.receipt.id || receiptId || undefined)
  const rc = receipt.status === 'ready' ? receipt.data : undefined
  useEffect(() => {
    if (!rc || d.lines.length > 0) return
    if (d.receipt.id !== rc.id || d.receipt.version !== rc.version) set({ receipt: { kind: 'receipt', id: rc.id, version: rc.version } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rc?.id, rc?.version])
  const order = useRecord('order', rc?.data.order.id)
  const o = order.status === 'ready' ? order.data : undefined
  const itemOf = (l: rc5.Rc5Received) => o?.data.lines.find((x) => x.key === l.order_line.line_key)?.item_id
  const prior = useInspected(rc?.id, record?.id)
  const p = prior.data
  const idx = (k: string) => d.lines.findIndex((q) => q.receipt_line.line_key === k)
  const setRow = (k: string, patch: Partial<Quality>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((q) => (q.receipt_line.line_key === k ? { ...q, ...patch } : q)) }))
  const toggle = (l: rc5.Rc5Received, on: boolean) =>
    draft.setData((x) => ({
      ...x,
      lines: on
        ? [...x.lines, { key: newLineKey(), receipt_line: { kind: 'receipt', id: rc!.id, version: rc!.version, line_key: l.key }, accepted: '', rejected: '0.000' }]
        : x.lines.filter((q) => q.receipt_line.line_key !== l.key),
    }))
  const remaining = (l: rc5.Rc5Received) => {
    if (!p) return null
    const done = sumQty([p.get(l.key).accepted, p.get(l.key).rejected])
    return subQty(l.delivered, done)
  }
  const unresolved = (l: rc5.Rc5Received) => {
    const i = idx(l.key)
    const rest = remaining(l)
    if (i < 0 || !rest) return rest
    const q = d.lines[i]
    if (!ok(q.accepted) || !ok(q.rejected)) return null
    return subQty(rest, sumQty([q.accepted, q.rejected]))
  }
  const clean = useAllClean(d.documents)
  const totalAcc = sumQty(d.lines.map((q) => q.accepted))
  const totalRej = sumQty(d.lines.map((q) => q.rejected))

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Receipt to inspect</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DocPicker
            kind="receipt"
            statuses={['posted']}
            label="Posted receipt"
            value={d.receipt.id}
            disabled={d.lines.length > 0}
            onChange={(id, s) => set({ receipt: { kind: 'receipt', id, version: s?.version ?? 0 }, lines: [] })}
          />
          <FormField label="Inspection date" required error={f['inspected_on']}>
            <Input type="date" value={d.inspected_on} onChange={(e) => set({ inspected_on: e.target.value })} />
          </FormField>
        </div>
        {rc && (
          <div className="mt-3">
            <Facts
              rows={[
                ['Receipt', <RefLink key="r" r={{ kind: 'receipt', id: rc.id, version: rc.version }} label={`${rc.reference} v${rc.version}`} />],
                ['Supplier', o ? vendor(o.data.vendor_id) : '—'],
                ['Received', localDate(rc.data.received_on)],
                ['Store', rc.data.store_id ? store(rc.data.store_id) : '—'],
              ]}
            />
          </div>
        )}
        {rc?.data.kind === 'service' && (
          <p role="alert" className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-caption">
            This is a service acceptance. Services are accepted on their receipt and have no stock to inspect.
          </p>
        )}
      </Card>

      {rc && rc.data.kind === 'goods' && (
        <Card padded={false}>
          <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
          {f['lines'] && <p role="alert" className="px-4 text-caption text-danger">{f['lines']}</p>}
          {p && !p.complete && <p className="mx-4 mt-2 text-caption text-warning">Some earlier inspections could not be read; remaining may be overstated.</p>}
          <DataTable
            embedded
            rowKey={(l) => l.key}
            rows={rc.data.lines}
            columns={[
              {
                id: 'on',
                header: 'Inspect',
                width: 90,
                render: (l) => <input type="checkbox" aria-label={`Inspect ${item(itemOf(l))}`} checked={idx(l.key) >= 0} onChange={(e) => toggle(l, e.target.checked)} />,
              },
              { id: 'i', header: 'Item', render: (l) => item(itemOf(l)) },
              { id: 'd', header: 'Delivered', render: (l) => qty(l.delivered) },
              { id: 'dm', header: 'Damaged', render: (l) => qty(l.damaged) },
              { id: 'pa', header: 'Already accepted', render: (l) => qty(p ? p.get(l.key).accepted : null) },
              { id: 'pr', header: 'Already rejected', render: (l) => qty(p ? p.get(l.key).rejected : null) },
              {
                id: 'rest',
                header: 'Remaining to inspect',
                render: (l) => {
                  const r = remaining(l)
                  return <Badge tone={isPositive(r) ? 'warning' : 'neutral'}>{qty(r)}</Badge>
                },
              },
              {
                id: 'a',
                header: 'Accepted',
                width: 150,
                render: (l) => {
                  const i = idx(l.key)
                  if (i < 0) return '—'
                  const q = d.lines[i]
                  const usable = subQty(remaining(l), l.damaged)
                  const warn = usable && ok(q.accepted) && compareDecimal(q.accepted, usable, 3) > 0
                  return (
                    <FormField label="Accepted" error={f[`lines.${i}.accepted`] ?? (q.accepted ? decimalError(q.accepted, 'qty') : undefined)}>
                      <Input inputMode="decimal" value={q.accepted} onChange={(e) => setRow(l.key, { accepted: e.target.value })} onBlur={(e) => setRow(l.key, { accepted: pad(e.target.value, 3) })} />
                      {warn && <span className="text-caption text-warning">More than the undamaged remainder; damaged goods are never available.</span>}
                    </FormField>
                  )
                },
              },
              {
                id: 'r',
                header: 'Rejected',
                width: 150,
                render: (l) => {
                  const i = idx(l.key)
                  if (i < 0) return '—'
                  const q = d.lines[i]
                  return (
                    <FormField label="Rejected" error={f[`lines.${i}.rejected`] ?? decimalError(q.rejected, 'qty')}>
                      <Input inputMode="decimal" value={q.rejected} onChange={(e) => setRow(l.key, { rejected: e.target.value })} onBlur={(e) => setRow(l.key, { rejected: pad(e.target.value, 3) })} />
                    </FormField>
                  )
                },
              },
              {
                id: 'why',
                header: 'Reason',
                width: 220,
                render: (l) => {
                  const i = idx(l.key)
                  if (i < 0) return '—'
                  const q = d.lines[i]
                  const need = isPositive(q.rejected) && !q.reason
                  return (
                    <FormField label="Reason" error={f[`lines.${i}.reason`] ?? (need ? 'Give the reason for the rejection' : undefined)}>
                      <Input maxLength={500} value={q.reason ?? ''} onChange={(e) => setRow(l.key, { reason: e.target.value || undefined })} />
                    </FormField>
                  )
                },
              },
              {
                id: 'u',
                header: 'Left unresolved',
                render: (l) => {
                  const u = unresolved(l)
                  if (idx(l.key) < 0) return '—'
                  return isNegative(u) ? <span className="text-danger">Exceeds remaining by {qty(u?.slice(1))}</span> : qty(u)
                },
              },
            ]}
          />
          <p className="px-4 py-2 text-caption text-foreground-muted">
            Accepted plus rejected cannot exceed what is still unchecked. Whatever is left unresolved stays in quarantine.
          </p>
        </Card>
      )}

      {rc && rc.data.kind === 'goods' && (
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Effect when posted (guidance)</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-control border border-line p-3">
              <p className="text-caption text-foreground-muted">Moves to accepted stock and becomes invoiceable</p>
              <p className="text-body font-semibold">{qty(totalAcc)}</p>
            </div>
            <div className="rounded-control border border-line p-3">
              <p className="text-caption text-foreground-muted">Moves to rejected (never available; returnable)</p>
              <p className="text-body font-semibold">{qty(totalRej)}</p>
            </div>
            <div className="rounded-control border border-line p-3">
              <p className="text-caption text-foreground-muted">Stays in quarantine</p>
              <p className="text-body font-semibold">The unresolved quantities above</p>
            </div>
          </div>
          <p className="mt-2 text-caption text-foreground-muted">
            Invoiceable quantity is accepted less returned and already billed; matching uses the server's figure.
          </p>
          {rc.data.store_id && <StoreBalances storeId={rc.data.store_id} itemIds={rc.data.lines.map((l) => itemOf(l) ?? '').filter(Boolean)} />}
        </Card>
      )}

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Certificates and test reports</h2>
        <EvidenceUpload purpose="inspection" label="Add certificates" value={d.documents} onChange={(ids) => set({ documents: ids })} />
        {clean === false && <p className="mt-2 text-caption text-warning">Some files are not clean yet; posting waits for the scan.</p>}
      </Card>

      <Card>
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('inspection'))} onSaved={onSaved} onReload={onReload} />
        {onCancel && (
          <Button className="mt-3" variant="ghost" onClick={onCancel}>
            Close without saving
          </Button>
        )}
      </Card>
    </div>
  )
}
