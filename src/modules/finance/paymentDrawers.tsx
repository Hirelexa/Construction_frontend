import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import {
  Badge,
  Button,
  Drawer,
  FileDrop,
  FormField,
  Input,
  Select,
  useToast,
} from '@shared/components'
import {
  addMilestone,
  completeMilestone,
  raiseInvoice,
  recordPayment,
  useDataset,
} from '@shared/data/store'
import { invoiceViews, type InvoiceView } from '@shared/data/selectors'
import type { Dataset, Owner, PaymentMode } from '@shared/data/types'
import { cn } from '@shared/utils/cn'
import { addDays, inr } from '@shared/utils/format'

type Common = { open: boolean; onClose: () => void }

const MODES: PaymentMode[] = ['NEFT', 'UPI', 'Cheque', 'RTGS', 'Cash', 'Card']

/** Search owners by phone, last name, first name or email. */
function searchOwners(d: Dataset, q: string): Owner[] {
  const needle = q.trim().toLowerCase()
  if (needle.length < 2) return []
  const digits = needle.replace(/\D/g, '')
  return d.owners
    .filter(
      (o) =>
        o.name.toLowerCase().includes(needle) ||
        o.email.toLowerCase().includes(needle) ||
        (digits.length >= 3 && o.phone.replace(/\D/g, '').includes(digits)),
    )
    .slice(0, 6)
}

function BuyerSearch({ onPick, picked }: { onPick: (o: Owner) => void; picked?: Owner }) {
  const d = useDataset()
  const [q, setQ] = useState('')
  const results = useMemo(() => searchOwners(d, q), [d, q])
  return (
    <div>
      <FormField label="Buyer" required>
        <Input
          aria-label="Search buyer"
          placeholder="Search by phone, last name or email"
          value={picked && q === '' ? picked.name : q}
          onChange={(e) => setQ(e.target.value)}
        />
      </FormField>
      {results.length > 0 && (
        <ul className="mt-2 rounded-control border border-line">
          {results.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(o)
                  setQ('')
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-body hover:bg-hover"
              >
                <span>{o.name}</span>
                <span className="text-caption text-foreground-muted">{o.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picked && q === '' && (
        <div className="mt-2 text-caption text-foreground-muted">
          {picked.name} · {picked.phone} · {picked.email}
        </div>
      )}
    </div>
  )
}

/** Record a payment: find the buyer, choose the open invoice, enter the receipt. */
export function RecordPaymentDrawer({
  open,
  onClose,
  invoice,
}: Common & { invoice?: InvoiceView }) {
  const d = useDataset()
  const toast = useToast()
  const views = useMemo(() => invoiceViews(d), [d])
  const [owner, setOwner] = useState<Owner>()
  const [invoiceId, setInvoiceId] = useState<string>()
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<PaymentMode>('NEFT')
  const [ref, setRef] = useState('')
  const [date, setDate] = useState(d.today)
  const [file, setFile] = useState<string>()

  const ownerId = owner?.id ?? d.bookings.find((b) => b.id === invoice?.bookingId)?.ownerId
  const ownerRecord = owner ?? d.owners.find((o) => o.id === ownerId)
  const bookingIds = new Set(d.bookings.filter((b) => b.ownerId === ownerId).map((b) => b.id))
  const open_ = views.filter((v) => bookingIds.has(v.bookingId) && v.balance > 0)
  const chosen = views.find((v) => v.id === (invoiceId ?? invoice?.id)) ?? open_[0]
  const value = Number(amount || chosen?.balance || 0)
  const valid = chosen && value > 0 && value <= chosen.balance && ref.trim()

  const submit = () => {
    if (!chosen || !valid) return
    recordPayment({ invoiceId: chosen.id, amount: value, mode, ref: ref.trim(), date })
    toast(`${inr(value)} recorded against ${chosen.number}`)
    setOwner(undefined)
    setInvoiceId(undefined)
    setAmount('')
    setRef('')
    setFile(undefined)
    onClose()
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Record payment"
      subtitle="Attach a receipt to the buyer's invoice."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid} onClick={submit}>
            Record payment
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <BuyerSearch
          picked={ownerRecord}
          onPick={(o) => (setOwner(o), setInvoiceId(undefined), setAmount(''))}
        />
        <FormField label="Invoice" required>
          <select
            aria-label="Invoice"
            value={chosen?.id ?? ''}
            onChange={(e) => (setInvoiceId(e.target.value), setAmount(''))}
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
          >
            {open_.length === 0 && <option value="">No open invoices</option>}
            {open_.map((v) => (
              <option key={v.id} value={v.id}>
                {v.number} · {v.milestone} · balance {inr(v.balance)}
              </option>
            ))}
          </select>
        </FormField>
        <FormField
          label="Amount (₹)"
          required
          error={chosen && value > chosen.balance ? 'More than the balance due' : undefined}
        >
          <Input
            type="number"
            min={0}
            value={amount}
            placeholder={chosen ? String(chosen.balance) : ''}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Mode">
            <Select
              aria-label="Mode"
              options={MODES}
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
            />
          </FormField>
          <FormField label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        </div>
        <FormField label="Reference" required>
          <Input
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            placeholder="UTR / cheque number"
          />
        </FormField>
        <FileDrop
          multiple={false}
          label={file ?? 'Attach receipt (optional)'}
          onFiles={(f) => setFile(f[0].name)}
        />
      </div>
    </Drawer>
  )
}

/** Raise a demand invoice for a booking and milestone. */
export function RaiseInvoiceDrawer({
  open,
  onClose,
  onRaised,
}: Common & { onRaised: (id: string) => void }) {
  const d = useDataset()
  const toast = useToast()
  const [owner, setOwner] = useState<Owner>()
  const [bookingId, setBookingId] = useState('')
  const [milestoneId, setMilestoneId] = useState('')
  const [amount, setAmount] = useState('')
  const [dueOn, setDueOn] = useState(addDays(d.today, 15))

  const bookings = d.bookings.filter((b) => b.ownerId === owner?.id)
  const booking = bookings.find((b) => b.id === bookingId) ?? bookings[0]
  const milestone = d.milestones.find((m) => m.id === milestoneId) ?? d.milestones[0]
  const suggested =
    booking && milestone
      ? Math.round((booking.agreementValue * milestone.share) / 100 / 100) * 100
      : 0
  const value = Number(amount || suggested)
  const valid = booking && milestone && value > 0

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Raise invoice"
      subtitle="Demand invoice to a buyer for a construction milestone."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => {
              if (!booking || !milestone) return
              const id = raiseInvoice({
                bookingId: booking.id,
                milestoneId: milestone.id,
                amount: value,
                dueOn,
              })
              onRaised(id)
              toast(`Invoice raised for ${owner?.name}`)
              setOwner(undefined)
              setAmount('')
              onClose()
            }}
          >
            Raise invoice
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <BuyerSearch picked={owner} onPick={(o) => (setOwner(o), setBookingId(''))} />
        {owner && (
          <>
            <FormField label="Booking">
              <select
                aria-label="Booking"
                value={booking?.id ?? ''}
                onChange={(e) => setBookingId(e.target.value)}
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
              >
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.unitId}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Milestone">
              <select
                aria-label="Milestone"
                value={milestone?.id ?? ''}
                onChange={(e) => (setMilestoneId(e.target.value), setAmount(''))}
                className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
              >
                {d.milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.share}%
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Amount (₹)">
              <Input
                type="number"
                min={0}
                value={amount}
                placeholder={String(suggested)}
                onChange={(e) => setAmount(e.target.value)}
              />
            </FormField>
            <FormField label="Due date">
              <Input type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
            </FormField>
          </>
        )}
      </div>
    </Drawer>
  )
}

/** Milestone setup: name and share of agreement value; completing one raises its invoices. */
export function MilestonesDrawer({ open, onClose }: Common) {
  const d = useDataset()
  const toast = useToast()
  const [name, setName] = useState('')
  const [share, setShare] = useState('')
  const total = d.milestones.reduce((s, m) => s + m.share, 0)
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Payment milestones"
      subtitle="Share of the agreement value collected at each construction stage."
    >
      <ul className="flex flex-col gap-2">
        {d.milestones.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between gap-3 rounded-control border border-line px-3 py-2"
          >
            <span>
              <span className="block text-body">{m.name}</span>
              <span className="block text-caption text-foreground-muted">
                {m.share}% of agreement value
              </span>
            </span>
            {m.complete ? (
              <Badge tone="success">
                <Check size={11} /> Complete
              </Badge>
            ) : (
              <Button
                className="h-[32px] px-[10px]"
                onClick={() => {
                  const n = completeMilestone(m.id)
                  toast(`${m.name} complete: ${n} invoices raised`)
                }}
              >
                Mark complete
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p
        className={cn(
          'mt-2 text-caption',
          total === 100 ? 'text-foreground-muted' : 'text-warning',
        )}
      >
        Total {total}% {total === 100 ? '' : '(should add up to 100%)'}
      </p>
      <div className="mt-4 grid grid-cols-[1fr_90px_auto] items-end gap-2">
        <FormField label="New milestone">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Terrace slab"
          />
        </FormField>
        <FormField label="Share %">
          <Input
            type="number"
            min={0}
            max={100}
            value={share}
            onChange={(e) => setShare(e.target.value)}
          />
        </FormField>
        <Button
          variant="primary"
          disabled={!name.trim() || Number(share) <= 0}
          onClick={() => {
            addMilestone(name.trim(), Number(share))
            setName('')
            setShare('')
          }}
        >
          Add
        </Button>
      </div>
    </Drawer>
  )
}
