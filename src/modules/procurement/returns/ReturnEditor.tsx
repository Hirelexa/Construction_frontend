import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, FormField, Input, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  compareDecimal,
  DraftFooter,
  editPermission,
  EvidenceUpload,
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
import { DocPicker } from '../orders/parts'
import { decimalError, isPositive, pad, subQty } from '../orders/qty'
import { InvoiceLinePicker, LotLabel, RESOLUTION } from './parts'

type Return = rc5.Rc5Return
type Lot = { receiptLine: rc5.Rc5Ref; bucket: 'accepted' | 'rejected'; quantity: string; itemId?: string }

const blank = (on: string): Return => ({ vendor_id: '', on, reason: '', resolution: 'replace', lines: [], documents: [] })
const lotKey = (r: rc5.Rc5Ref, b: string) => `${r.id}:${r.line_key ?? ''}:${b}`

/**
 * P15 return editor. Only eligible lots are offered: the accepted or rejected quantity a posted inspection recorded, or the
 * accepted quantity of a posted receipt the policy auto-accepted. One supplier per return; a replacement reopens order
 * capacity once, a credit after invoicing opens a credit exception. Dispatch proof is attached as evidence.
 */
export function ReturnEditor({
  record,
  inspectionId,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'return'>
  inspectionId?: string
  onSaved: (r: RecordOf<'return'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const item = useOptionLabel('item')
  const vendorName = useOptionLabel('vendor')
  const draft = useDraft('return', record?.data ?? blank(today(ctx?.timezone)), record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Return>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (i: number, patch: Partial<rc5.Rc5SentBack>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))

  // Source of lots: a posted inspection, or a posted receipt the policy accepted without inspection.
  const [tab, setTab] = useState<'inspection' | 'receipt'>('inspection')
  const [insId, setInsId] = useState(inspectionId ?? '')
  const [rcId, setRcId] = useState('')
  const ins = useRecord('inspection', tab === 'inspection' && insId ? insId : undefined)
  const insRec = ins.status === 'ready' ? ins.data : undefined
  const receiptId = tab === 'inspection' ? insRec?.data.receipt.id : rcId || undefined
  const receipt = useRecord('receipt', receiptId)
  const rc = receipt.status === 'ready' ? receipt.data : undefined
  const order = useRecord('order', rc?.data.order.id)
  const o = order.status === 'ready' ? order.data : undefined
  const itemOf = (lineKey?: string) => o?.data.lines.find((x) => x.key === rc?.data.lines.find((l) => l.key === lineKey)?.order_line.line_key)?.item_id
  const ref = (lineKey: string): rc5.Rc5Ref => ({ kind: 'receipt', id: rc!.id, version: rc!.version, line_key: lineKey })
  const lots: Lot[] = !rc
    ? []
    : tab === 'inspection' && insRec
      ? insRec.data.lines.flatMap((q) => {
          const k = q.receipt_line.line_key ?? ''
          const out: Lot[] = []
          if (isPositive(q.accepted)) out.push({ receiptLine: ref(k), bucket: 'accepted', quantity: q.accepted, itemId: itemOf(k) })
          if (isPositive(q.rejected)) out.push({ receiptLine: ref(k), bucket: 'rejected', quantity: q.rejected, itemId: itemOf(k) })
          return out
        })
      : tab === 'receipt'
        ? rc.data.lines
            .map((l) => ({ receiptLine: ref(l.key), bucket: 'accepted' as const, quantity: subQty(l.delivered, l.damaged) ?? '0.000', itemId: itemOf(l.key) }))
            .filter((l) => isPositive(l.quantity))
        : []
  const supplier = o?.data.vendor_id
  const refusal = (lot: Lot): string | null => {
    if (d.lines.some((l) => lotKey(l.receipt_line, l.from_bucket) === lotKey(lot.receiptLine, lot.bucket))) return 'Already on this return'
    if (supplier && d.vendor_id && supplier !== d.vendor_id) return 'Another supplier: one supplier per return'
    return null
  }
  const addLot = (lot: Lot) =>
    draft.setData((x) => ({
      ...x,
      vendor_id: x.vendor_id || supplier || '',
      lines: [...x.lines, { key: newLineKey(), receipt_line: lot.receiptLine, from_bucket: lot.bucket, quantity: '' }],
    }))
  const upper = new Map(lots.map((l) => [lotKey(l.receiptLine, l.bucket), l.quantity]))
  // A deep link from an inspection (`?inspection=`) offers its lots; the supplier comes from its order.
  const filled = useRef(false)
  useEffect(() => {
    if (filled.current || record || !supplier || d.vendor_id) return
    filled.current = true
    set({ vendor_id: supplier })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [supplier])
  const clean = useAllClean(d.documents)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Supplier and resolution</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Supplier" required error={f['vendor_id']}>
            <OptionSelect kind="vendor" value={d.vendor_id} disabled={d.lines.length > 0} onChange={(v) => set({ vendor_id: v })} />
          </FormField>
          <FormField label="Return date" required error={f['on']}>
            <Input type="date" value={d.on} onChange={(e) => set({ on: e.target.value })} />
          </FormField>
        </div>
        <fieldset className="mt-3">
          <legend className="text-label font-medium text-foreground-body">Resolution *</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {(Object.keys(RESOLUTION) as Return['resolution'][]).map((r) => (
              <label
                key={r}
                className={`flex cursor-pointer flex-col gap-1 rounded-control border p-3 ${d.resolution === r ? 'border-brand bg-pale' : 'border-line'}`}
              >
                <span className="flex items-center gap-2 font-medium">
                  <input type="radio" name="resolution" checked={d.resolution === r} onChange={() => set({ resolution: r })} />
                  {RESOLUTION[r].title}
                </span>
                <span className="text-caption text-foreground-muted">{RESOLUTION[r].effect}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-3">
          <FormField label="Reason for the return" required error={f['reason']}>
            <Textarea maxLength={1000} value={d.reason} onChange={(e) => set({ reason: e.target.value })} />
          </FormField>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Eligible lots</h2>
        <div className="mb-3 flex flex-wrap gap-2">
          <Button size="sm" variant={tab === 'inspection' ? 'primary' : 'outline'} aria-pressed={tab === 'inspection'} onClick={() => setTab('inspection')}>
            From an inspection
          </Button>
          <Button size="sm" variant={tab === 'receipt' ? 'primary' : 'outline'} aria-pressed={tab === 'receipt'} onClick={() => setTab('receipt')}>
            From an auto-accepted receipt
          </Button>
        </div>
        {tab === 'inspection' ? (
          <DocPicker kind="inspection" statuses={['posted']} label="Posted inspection" value={insId} onChange={(id) => setInsId(id)} />
        ) : (
          <>
            <DocPicker kind="receipt" statuses={['posted']} vendorId={d.vendor_id || undefined} label="Posted receipt" value={rcId} onChange={(id) => setRcId(id)} />
            <p className="mt-1 text-caption text-foreground-muted">
              Only where the policy accepted the undamaged quantity without inspection; otherwise return from the inspection.
            </p>
          </>
        )}
        {supplier && <p className="mt-2 text-caption">Supplier of this lot: {vendorName(supplier)}</p>}
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {lots.map((lot) => {
            const why = refusal(lot)
            return (
              <li key={lotKey(lot.receiptLine, lot.bucket)} className="flex flex-wrap items-center justify-between gap-2 py-2 text-body">
                <span className="flex items-center gap-2">
                  {item(lot.itemId)}
                  <Badge tone={lot.bucket === 'rejected' ? 'danger' : 'success'}>{lot.bucket === 'rejected' ? 'Rejected' : 'Accepted'}</Badge>
                  <span className="text-caption">up to {qty(lot.quantity)}</span>
                </span>
                {why ? (
                  <span className="text-caption text-foreground-muted">{why}</span>
                ) : (
                  <Button size="sm" onClick={() => addLot(lot)}>
                    Add
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        {rc && lots.length === 0 && <p className="text-caption text-foreground-muted">No returnable quantity on this document.</p>}
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Lines ({d.lines.length})</h2>
        {f['lines'] && <p role="alert" className="mb-2 text-caption text-danger">{f['lines']}</p>}
        <ol className="flex flex-col gap-3">
          {d.lines.map((l, i) => {
            const cap = upper.get(lotKey(l.receipt_line, l.from_bucket))
            const over = cap && decimalError(l.quantity, 'qty') === undefined && compareDecimal(l.quantity, cap, 3) > 0
            return (
              <li key={l.key} className="grid gap-3 rounded-control border border-line p-3 lg:grid-cols-[1fr_160px_1.4fr_auto]">
                <LotLabel r={l.receipt_line} bucket={l.from_bucket} />
                <FormField label="Quantity" required error={f[`lines.${i}.quantity`] ?? (l.quantity ? decimalError(l.quantity, 'qty') : undefined)}>
                  <Input inputMode="decimal" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} onBlur={(e) => setLine(i, { quantity: pad(e.target.value, 3) })} />
                  {over && <span className="text-caption text-warning">More than this lot held at inspection; the server checks what is left.</span>}
                </FormField>
                <InvoiceLinePicker
                  vendorId={d.vendor_id}
                  receiptLine={l.receipt_line}
                  value={l.invoice_line}
                  error={f[`lines.${i}.invoice_line`]}
                  onChange={(r) => setLine(i, { invoice_line: r })}
                />
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => draft.setData((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}
                >
                  Remove
                </Button>
              </li>
            )
          })}
        </ol>
        {d.resolution === 'credit' && d.lines.some((l) => l.invoice_line) && (
          <p role="note" className="mt-3 rounded-control bg-warning-soft px-3 py-2 text-caption">
            Some lots were already invoiced: posting opens a credit exception until the supplier's credit note is approved.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Dispatch proof</h2>
        <EvidenceUpload purpose="receipt" label="Add the dispatch note or gate-out proof" value={d.documents} onChange={(ids) => set({ documents: ids })} />
        {clean === false && <p className="mt-2 text-caption text-warning">Some files are not clean yet; posting waits for the scan.</p>}
      </Card>

      <Card>
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('return'))} onSaved={onSaved} onReload={onReload} />
        {onCancel && (
          <Button className="mt-3" variant="ghost" onClick={onCancel}>
            Close without saving
          </Button>
        )}
      </Card>
    </div>
  )
}
