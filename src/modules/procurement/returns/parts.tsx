import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FormField } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import { docPath, screen, useOptionLabel, useRecord } from '../core'
import { DocPicker } from '../orders/parts'

/** What each resolution means for the order, stock and the payable. */
export const RESOLUTION: Record<rc5.Rc5Return['resolution'], { title: string; effect: string }> = {
  replace: {
    title: 'Replacement',
    effect:
      'The supplier replaces the goods. Posting takes the quantity out of its stock bucket and reopens it on the order once, for a later receipt. No credit note is expected.',
  },
  credit: {
    title: 'Credit',
    effect:
      'The supplier owes a credit. If the lot was already invoiced, posting opens a credit exception that stays open until an approved supplier credit note is recorded; the payable is never reduced twice.',
  },
}

/** The item and order behind one receipt line, read through the receipt and its order (as far as the person can see). */
export function LotLabel({ r, bucket }: { r: rc5.Rc5Ref; bucket?: 'accepted' | 'rejected' }) {
  const item = useOptionLabel('item')
  const receipt = useRecord('receipt', r.id)
  const rc = receipt.status === 'ready' ? receipt.data : undefined
  const order = useRecord('order', rc?.data.order.id)
  const o = order.status === 'ready' ? order.data : undefined
  const line = rc?.data.lines.find((l) => l.key === r.line_key)
  const itemId = o?.data.lines.find((l) => l.key === line?.order_line.line_key)?.item_id
  return (
    <span className="flex flex-col">
      <span className="font-medium">{itemId ? item(itemId) : `Receipt line ${r.line_key?.slice(0, 8) ?? ''}`}</span>
      <span className="text-caption text-foreground-muted">
        {bucket && `${bucket === 'accepted' ? 'Accepted' : 'Rejected'} lot · `}
        <Link className="text-brand hover:underline" to={docPath('receipt', r.id)}>
          {rc?.reference ?? 'Receipt'}
        </Link>
        {o && (
          <>
            {' · '}
            <Link className="text-brand hover:underline" to={`${screen('P11').path}/${o.id}`}>
              {o.reference}
            </Link>
          </>
        )}
      </span>
    </span>
  )
}

/**
 * Optional invoice line a returned lot was billed on (posted or disputed invoices of the same supplier). Lines that name this
 * receipt line among their accepted lots are offered first.
 */
export function InvoiceLinePicker({
  vendorId,
  receiptLine,
  value,
  onChange,
  error,
}: {
  vendorId: string
  receiptLine: rc5.Rc5Ref
  value: rc5.Rc5Ref | undefined
  onChange: (r: rc5.Rc5Ref | undefined) => void
  error?: string
}) {
  const item = useOptionLabel('item')
  const [invoiceId, setInvoiceId] = useState(value?.id ?? '')
  const inv = useRecord('invoice', invoiceId || undefined)
  const rec = inv.status === 'ready' ? inv.data : undefined
  const matches = (l: rc5.Rc5BillLine) => l.accepted_lines.some((a) => a.id === receiptLine.id && a.line_key === receiptLine.line_key)
  const lines = rec ? [...rec.data.lines.filter(matches), ...rec.data.lines.filter((l) => !matches(l))] : []
  return (
    <div className="flex flex-col gap-2">
      <DocPicker
        kind="invoice"
        statuses={['posted', 'disputed']}
        vendorId={vendorId || undefined}
        label="Invoice (if already billed)"
        placeholder="Not invoiced"
        value={invoiceId}
        onChange={(id) => {
          setInvoiceId(id)
          if (!id) onChange(undefined)
        }}
      />
      {rec && (
        <FormField label="Invoice line" error={error}>
          <NamedSelect
            label="Invoice line"
            placeholder="Choose the billed line"
            options={lines.map((l) => ({ id: l.key, label: `${item(l.item_id)} · ${l.cost.quantity}${matches(l) ? ' · billed this lot' : ''}` }))}
            value={value?.id === rec.id ? (value.line_key ?? '') : ''}
            onChange={(k) => onChange(k ? { kind: 'invoice', id: rec.id, version: rec.version, line_key: k } : undefined)}
          />
        </FormField>
      )}
    </div>
  )
}
