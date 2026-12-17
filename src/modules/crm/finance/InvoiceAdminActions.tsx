import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { Button, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { cn } from '@shared/utils/cn'
import { inr } from '@shared/utils/format'
import {
  deleteInvoice,
  loadInvoice,
  updateInvoice,
  type InvoiceDetail,
  type InvoiceEdit,
  type InvoiceRow,
} from './api'
import { useFinance } from './useFinance'

type Props = {
  invoice: InvoiceRow
  /** Small buttons, for a list of invoices. */
  compact?: boolean
  onChanged: () => void
  onDeleted: (id: string) => void
}

/** Edit and delete an invoice. Only the organization's administrators see (and may use) them. */
export default function InvoiceAdminActions({ invoice, compact, onChanged, onDeleted }: Props) {
  const isAdmin = useCan('roles:manage')
  const [open, setOpen] = useState<'edit' | 'delete' | null>(null)
  if (!isAdmin) return null
  const close = () => setOpen(null)
  const actions = [
    ...(invoice.status === 'void'
      ? [] // a void invoice is kept as it was
      : [{ id: 'edit' as const, label: 'Edit', Icon: Pencil }]),
    { id: 'delete' as const, label: 'Delete', Icon: Trash2 },
  ]
  return (
    <>
      {actions.map(({ id, label, Icon }) =>
        compact ? (
          <button
            key={id}
            type="button"
            title={`${label} invoice`}
            aria-label={`${label} ${invoice.number}`}
            onClick={() => setOpen(id)}
            className={cn(
              'inline-flex cursor-pointer items-center rounded border border-line p-1 hover:bg-hover',
              id === 'delete' && 'text-danger',
            )}
          >
            <Icon size={12} aria-hidden="true" />
          </button>
        ) : (
          <Button key={id} onClick={() => setOpen(id)}>
            <Icon size={13} className="mr-2" /> {label}
          </Button>
        ),
      )}
      {open === 'edit' && (
        <EditInvoice invoice={invoice} onClose={close} onDone={() => (close(), onChanged())} />
      )}
      {open === 'delete' && (
        <DeleteInvoice
          invoice={invoice}
          onClose={close}
          onDone={() => (close(), onDeleted(invoice.id))}
        />
      )}
    </>
  )
}

type DialogProps = { invoice: InvoiceRow; onClose: () => void; onDone: () => void }

function EditInvoice({ invoice, onClose, onDone }: DialogProps) {
  const { projectId } = useFinance()
  const found = useAsync(`invoice-edit:${projectId}:${invoice.id}`, () =>
    loadInvoice(projectId, invoice.id),
  )
  // Only the answer to this request: an earlier one may be from before another change.
  if (found.data && !found.loading) {
    return <EditForm invoice={found.data} onClose={onClose} onDone={onDone} />
  }
  return (
    <Modal open onClose={onClose} title={`Edit ${invoice.number}`}>
      {found.error ? (
        <p role="alert" className="text-body text-danger">
          {errorMessage(found.error)}
        </p>
      ) : (
        <p role="status" className="text-body text-foreground-muted">
          Loading invoice…
        </p>
      )}
    </Modal>
  )
}

const isAmount = (text: string) => /^\d+(\.\d{1,2})?$/.test(text.trim()) && Number(text) > 0
const isPercent = (text: string) => /^\d+(\.\d{1,2})?$/.test(text.trim()) && Number(text) <= 100

function EditForm({
  invoice,
  onClose,
  onDone,
}: Omit<DialogProps, 'invoice'> & { invoice: InvoiceDetail }) {
  const { projectId } = useFinance()
  const toast = useToast()
  const was: Required<InvoiceEdit> = {
    buyer: invoice.buyer,
    address: invoice.address ?? '',
    description: invoice.milestone ?? '',
    amount: String(invoice.taxable),
    taxPercent: String(invoice.taxPercent),
    dueOn: invoice.dueOn,
  }
  const [form, setForm] = useState(was)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const set = (field: keyof InvoiceEdit) => (e: { target: { value: string } }) =>
    setForm({ ...form, [field]: e.target.value })

  const changes: InvoiceEdit = Object.fromEntries(
    Object.entries(form).filter(
      ([field, value]) => value.trim() !== was[field as keyof InvoiceEdit].trim(),
    ),
  )
  const valid =
    form.buyer.trim() !== '' &&
    (changes.description === undefined || changes.description.trim() !== '') &&
    isAmount(form.amount) &&
    isPercent(form.taxPercent) &&
    form.dueOn >= invoice.issuedOn

  const save = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await updateInvoice(projectId, invoice.id, changes)
      toast(`${invoice.number} updated`)
      onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={`Edit ${invoice.number}`}
      subtitle="The invoice number and date stay the same. The change is kept in the audit log."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid || busy || Object.keys(changes).length === 0}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Billed to" required>
          <Input value={form.buyer} maxLength={200} onChange={set('buyer')} />
        </FormField>
        <FormField label="Address">
          <Textarea value={form.address} maxLength={500} onChange={set('address')} />
        </FormField>
        {!invoice.milestoneId && (
          <FormField label="Description" required>
            <Input value={form.description} maxLength={80} onChange={set('description')} />
          </FormField>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="Amount before tax (₹)" required>
            <Input inputMode="decimal" value={form.amount} onChange={set('amount')} />
          </FormField>
          <FormField label="Tax (%)" required>
            <Input inputMode="decimal" value={form.taxPercent} onChange={set('taxPercent')} />
          </FormField>
          <FormField label="Due date" required>
            <Input type="date" min={invoice.issuedOn} value={form.dueOn} onChange={set('dueOn')} />
          </FormField>
        </div>
        {invoice.received > 0 && (
          <p className="text-caption text-foreground-muted">
            {inr(invoice.received)} is already received, so the total cannot be less than that.
          </p>
        )}
        {error && (
          <p role="alert" className="text-caption text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}

function DeleteInvoice({ invoice, onClose, onDone }: DialogProps) {
  const { projectId } = useFinance()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const paid = invoice.received > 0

  const remove = async () => {
    setBusy(true)
    setError(undefined)
    try {
      await deleteInvoice(projectId, invoice.id, reason)
      toast(`${invoice.number} deleted`)
      onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Modal
      closeOnBackdrop={false}
      open
      onClose={onClose}
      title={`Delete ${invoice.number}?`}
      subtitle={`${invoice.buyer} · ${inr(invoice.total)}`}
      footer={
        <>
          <Button onClick={onClose}>{paid ? 'Close' : 'Cancel'}</Button>
          {!paid && (
            <Button
              variant="primary"
              disabled={reason.trim().length < 3 || busy}
              onClick={() => void remove()}
            >
              {busy ? 'Deleting…' : 'Delete invoice'}
            </Button>
          )}
        </>
      }
    >
      {paid ? (
        <p className="text-body">
          {inr(invoice.received)} is received against this invoice, so it cannot be deleted. You can
          edit it instead.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-body">
            This cannot be undone, and the number will not be used again. If the buyer already has
            this invoice, void it instead: a void invoice stays on record.
          </p>
          <FormField label="Reason" required>
            <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          {error && (
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
