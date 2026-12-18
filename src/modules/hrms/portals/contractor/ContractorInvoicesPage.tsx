import { useMemo, useState, type FormEvent } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  useToast,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { listInvoices, listPayments, submitInvoice, type Invoice } from '../../billingApi'
import { loadBillableMusters, type BillableMuster } from './workspaceApi'
import { fromPaise, invoiceTone, label, money, toPaise } from './format'
import { ErrorState, Loading } from './ui'

const STAGE: Record<string, string> = {
  submitted: 'Waiting for the site manager to verify manpower',
  manpower_verified: 'Waiting for HR to verify the records',
  records_verified: 'Waiting for final approval',
  approved: 'Approved. Payment will follow.',
  paid: 'Paid in full',
}

const isAmount = (text: string): boolean => text === '' || /^\d+(\.\d{1,2})?$/.test(text)

/** Invoice locked muster rolls, check the totals before sending, and follow each invoice to payment. */
export default function ContractorInvoicesPage() {
  const [revision, setRevision] = useState(0)
  const billable = useAsync(`hrms:contractor:billable:${revision}`, loadBillableMusters)
  const invoices = useAsync(`hrms:contractor:invoices:${revision}`, listInvoices)
  const payments = useAsync(`hrms:contractor:payments:${revision}`, listPayments)
  if (billable.error !== undefined) return <ErrorState error={billable.error} />
  if (invoices.error !== undefined) return <ErrorState error={invoices.error} />
  if (!billable.data || !invoices.data) return <Loading what="invoices" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor billing"
        title="Invoices"
        subtitle="Invoice locked muster rolls that are not billed yet, then follow each invoice to payment."
      />
      <InvoiceBuilder musters={billable.data} onSent={() => setRevision((n) => n + 1)} />
      <Card padded={false}>
        <div className="px-4 py-3">
          <Text as="h2" variant="subheading">
            Your invoices
          </Text>
        </div>
        {invoices.data.items.length === 0 ? (
          <p className="px-4 pb-4 text-foreground-muted">You have not submitted an invoice yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {invoices.data.items.map((invoice) => (
              <InvoiceRow
                key={invoice.id}
                invoice={invoice}
                payments={(payments.data?.items ?? []).filter((p) => p.invoice_id === invoice.id)}
              />
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}

function InvoiceBuilder({ musters, onSent }: { musters: BillableMuster[]; onSent: () => void }) {
  const toast = useToast()
  const [selected, setSelected] = useState<string[]>([])
  const [invoiceNo, setInvoiceNo] = useState('')
  const [tax, setTax] = useState('')
  const [retention, setRetention] = useState('')
  const [deductions, setDeductions] = useState('')
  const [busy, setBusy] = useState(false)

  const groups = useMemo(() => {
    const byOrder = new Map<string, { orderNo: string; project: string; rows: BillableMuster[] }>()
    for (const row of musters) {
      const group = byOrder.get(row.work_order_id) ?? {
        orderNo: row.work_order_no,
        project: row.project_name,
        rows: [],
      }
      group.rows.push(row)
      byOrder.set(row.work_order_id, group)
    }
    return [...byOrder.entries()]
  }, [musters])

  const chosen = musters.filter((m) => selected.includes(m.id))
  const orderId = chosen[0]?.work_order_id ?? null
  const amount = chosen.reduce((sum, m) => sum + toPaise(m.total_wage), 0)
  const net = amount + toPaise(tax || 0) - toPaise(retention || 0) - toPaise(deductions || 0)
  const inputsValid = [tax, retention, deductions].every(isAmount)
  const problem = !inputsValid
    ? 'Enter amounts as numbers with up to two decimals.'
    : net < 0
      ? 'Retention and deductions are more than the invoice amount.'
      : null

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    )

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (orderId === null || problem) return
    setBusy(true)
    try {
      await submitInvoice({
        invoice_no: invoiceNo,
        work_order_id: orderId,
        muster_roll_ids: selected,
        tax: tax || '0',
        retention: retention || '0',
        deductions: deductions || '0',
        // The server checks this against the muster rolls and refuses a mismatch.
        declared_amount: fromPaise(amount),
      })
      setSelected([])
      setInvoiceNo('')
      setTax('')
      setRetention('')
      setDeductions('')
      onSent()
      toast('Invoice submitted.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (musters.length === 0) {
    return (
      <EmptyState
        title="Nothing to invoice"
        description="Muster rolls appear here once HR locks them and no invoice bills them yet."
      />
    )
  }

  return (
    <Card>
      <Text as="h2" variant="subheading">
        Ready to invoice
      </Text>
      <form className="mt-3 flex flex-col gap-4" onSubmit={submit}>
        {groups.map(([workOrderId, group]) => {
          const locked = orderId !== null && orderId !== workOrderId
          return (
            <fieldset key={workOrderId} disabled={locked} className="min-w-0 disabled:opacity-50">
              <legend className="text-caption font-medium text-foreground-body">
                {group.orderNo} · {group.project}
              </legend>
              <ul className="mt-1 divide-y divide-line">
                {group.rows.map((row) => (
                  <li key={row.id}>
                    <label className="flex cursor-pointer items-center justify-between gap-3 py-2">
                      <span className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selected.includes(row.id)}
                          onChange={() => toggle(row.id)}
                          aria-label={`Muster roll ${fmtDayYear(row.work_date)}`}
                        />
                        <span>
                          {fmtDayYear(row.work_date)} · {row.worker_count} worker
                          {row.worker_count === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span>{money(row.total_wage)}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )
        })}
        <p className="text-caption text-foreground-muted">
          One invoice covers one work order. Pick the muster rolls it bills.
        </p>

        <div className="grid gap-3 md:grid-cols-4">
          <FormField label="Invoice number" required>
            <Input
              value={invoiceNo}
              onChange={(e) => setInvoiceNo(e.target.value)}
              required
              maxLength={60}
            />
          </FormField>
          <FormField label="Tax (GST)">
            <Input
              inputMode="decimal"
              value={tax}
              onChange={(e) => setTax(e.target.value)}
              placeholder="0.00"
            />
          </FormField>
          <FormField label="Retention">
            <Input
              inputMode="decimal"
              value={retention}
              onChange={(e) => setRetention(e.target.value)}
              placeholder="0.00"
            />
          </FormField>
          <FormField label="Other deductions">
            <Input
              inputMode="decimal"
              value={deductions}
              onChange={(e) => setDeductions(e.target.value)}
              placeholder="0.00"
            />
          </FormField>
        </div>

        <dl className="grid gap-2 rounded-control bg-canvas px-3 py-2 text-body sm:grid-cols-3">
          <div>
            <dt className="text-caption text-foreground-muted">Muster rolls</dt>
            <dd>{chosen.length}</dd>
          </div>
          <div>
            <dt className="text-caption text-foreground-muted">Amount from muster rolls</dt>
            <dd>{money(amount / 100)}</dd>
          </div>
          <div>
            <dt className="text-caption text-foreground-muted">Net payable</dt>
            <dd className="font-medium">{money(net / 100)}</dd>
          </div>
        </dl>
        {problem && chosen.length > 0 && (
          <p role="alert" className="text-caption text-danger">
            {problem}
          </p>
        )}
        <div>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || chosen.length === 0 || invoiceNo.trim() === '' || problem !== null}
          >
            {busy ? 'Submitting…' : 'Submit invoice'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function InvoiceRow({
  invoice,
  payments,
}: {
  invoice: Invoice
  payments: {
    id: string
    amount: string
    paid_on: string | null
    mode: string
    reference: string | null
    status: string
  }[]
}) {
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="font-medium">{invoice.invoice_no}</div>
          <Text variant="caption" tone="muted">
            {fmtDayYear(invoice.period_start)} to {fmtDayYear(invoice.period_end)} ·{' '}
            {invoice.muster_roll_ids.length} muster roll
            {invoice.muster_roll_ids.length === 1 ? '' : 's'}
          </Text>
        </div>
        <div className="text-right">
          <div>{money(invoice.net_amount)}</div>
          <Text variant="caption" tone="muted">
            Paid {money(invoice.paid_amount)} · Balance {money(invoice.balance)}
          </Text>
        </div>
        <Badge tone={invoiceTone(invoice.status)}>{label(invoice.status)}</Badge>
      </div>
      <p className="mt-1 text-caption text-foreground-muted">
        {invoice.status === 'rejected'
          ? `Rejected${invoice.decision_note ? `: ${invoice.decision_note}` : ''}`
          : (STAGE[invoice.status] ?? '')}
      </p>
      {payments.length > 0 && (
        <ul className="mt-2 divide-y divide-line rounded-control bg-canvas px-3">
          {payments.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 py-1 text-caption"
            >
              <span>
                {money(p.amount)} · {label(p.mode)}
                {p.reference ? ` · ${p.reference}` : ''}
              </span>
              <span className="text-foreground-muted">
                {p.paid_on ? fmtDayYear(p.paid_on) : 'Not paid yet'} · {p.status}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
