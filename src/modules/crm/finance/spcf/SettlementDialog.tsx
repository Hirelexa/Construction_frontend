import { useState } from 'react'
import { FormField, Input, StatTile, Textarea } from '@shared/components'
import { fromPaise, moneyInput, toPaise } from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'
import { PickerField, cancelledBookingOptions, displayMoney } from '@shared/planning'
import ActionDialog from './ActionDialog'
import { bookingPayments, createSettlement } from './creditApi'

/**
 * What a cancelled booking keeps. The buyer's recorded receipts are the money received; the amount
 * kept is taken out of it and the rest becomes the refund that can then be requested. The server
 * decides the figures and refuses a booking that is not cancelled or already has a settlement.
 */
export default function SettlementDialog({
  projectId,
  onClose,
  onDone,
}: {
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const [bookingId, setBookingId] = useState('')
  const [kept, setKept] = useState('')
  const [reason, setReason] = useState('')
  const payments = useAsync(
    `settlement-payments:${projectId}:${bookingId}`,
    () => bookingPayments(projectId, bookingId),
    { enabled: Boolean(bookingId) },
  )
  const received = payments.data
    ? payments.data
        .filter((p) => p.status === 'recorded')
        .reduce((sum, p) => sum + toPaise(p.amount), 0n)
    : null
  const amount = moneyInput(kept === '' ? '0' : kept)
  const refund = received !== null && amount ? received - toPaise(amount) : null
  const body = { forfeited_amount: amount ?? '', reason: reason.trim() }
  const problems = [
    !bookingId && 'Choose the cancelled booking.',
    bookingId && payments.loading && 'Loading what the buyer paid…',
    amount === null && 'Enter the amount kept as a number, 0 if none.',
    refund !== null && refund < 0n && 'The amount kept cannot be more than the amount received.',
    reason.trim().length < 3 && 'State the reason.',
  ].filter(Boolean) as string[]
  return (
    <ActionDialog
      title="Record settlement"
      subtitle="What a cancelled booking keeps. No money moves."
      intent="record-cancellation-settlement"
      body={{ bookingId, ...body }}
      run={() => createSettlement(projectId, bookingId, body)}
      canConfirm={problems.length === 0 && received !== null}
      confirmLabel="Record settlement"
      doneMessage="Settlement recorded"
      onClose={onClose}
      onDone={onDone}
    >
      <PickerField
        label="Cancelled booking"
        required
        value={bookingId}
        onChange={(id) => {
          setBookingId(id)
          setKept('')
        }}
        load={cancelledBookingOptions(projectId)}
        placeholder="Search by buyer, booking or unit"
      />
      {received !== null && (
        <div className="grid grid-cols-2 gap-3" aria-label="Settlement figures">
          <StatTile label="Received" value={displayMoney(fromPaise(received))} />
          <StatTile
            label="Refund decided"
            value={refund !== null && refund >= 0n ? displayMoney(fromPaise(refund)) : '—'}
            note="The server confirms the figure"
          />
        </div>
      )}
      <FormField label="Amount kept (₹)" required>
        <Input inputMode="decimal" value={kept} onChange={(e) => setKept(e.target.value)} />
      </FormField>
      <FormField label="Reason (3–300 characters)" required>
        <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
      <p className="text-caption text-foreground-muted">
        Open invoices with nothing received are cancelled with the settlement. A refund is requested
        separately and goes to approval.
      </p>
      {problems.length > 0 && (
        <ul className="list-disc pl-5 text-caption text-foreground-muted">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </ActionDialog>
  )
}
