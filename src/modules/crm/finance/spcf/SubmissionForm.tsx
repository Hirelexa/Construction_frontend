import { useRef, useState } from 'react'
import { Button, FormField, Input, Select, Textarea, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { PickerField, bookingOptions } from '@shared/planning'
import {
  IntentKeys,
  PAYMENT_MODES,
  isPending,
  moneyInput,
  modeFields,
  planning,
  submissions,
  type PaymentMode,
} from '@shared/api/planning'

/**
 * Submit payment evidence. This records proof for verification: it does NOT post a receipt, and
 * says so. Fields appear by instrument (reference for non-cash, instrument date and drawee bank for
 * cheque or demand draft).
 */
export default function SubmissionForm({
  projectId,
  bookingId,
  onDone,
}: {
  projectId: string
  bookingId?: string
  onDone: () => void
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    booking_id: bookingId ?? '',
    amount: '',
    mode: 'bank_transfer' as PaymentMode,
    received_on: '',
    reference: '',
    instrument_date: '',
    drawee_bank: '',
    payer_name: '',
    note: '',
  })
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fields = modeFields(f.mode)
  const amount = moneyInput(f.amount)
  const problems = [
    !f.booking_id && 'Choose the booking.',
    (!amount || amount === '0.00') && 'Enter an amount above zero (up to two decimals).',
    !f.received_on && 'Enter the date received.',
    fields.reference && !f.reference.trim() && 'Enter the reference (UTR, cheque number…).',
    fields.instrumentDate && !f.instrument_date && 'Enter the instrument date.',
    !file && 'Attach the proof document (PDF, PNG or JPEG).',
  ].filter(Boolean) as string[]
  const set = (k: keyof typeof f, v: string) => setF((c) => ({ ...c, [k]: v }))

  const submit = async () => {
    if (problems.length || !file || !amount) return
    setBusy(true)
    setError(null)
    try {
      const doc = await planning.upload(
        projectId,
        keys.current.keyFor(`upload:${file.name}:${file.size}`, { n: file.name, s: file.size }),
        'payment_proof',
        file,
      )
      const body = {
        booking_id: f.booking_id,
        amount,
        mode: f.mode,
        received_on: f.received_on,
        proof_id: doc.document_id,
        ...(f.reference.trim() ? { reference: f.reference.trim() } : {}),
        ...(fields.instrumentDate ? { instrument_date: f.instrument_date } : {}),
        ...(fields.draweeBank && f.drawee_bank.trim() ? { drawee_bank: f.drawee_bank.trim() } : {}),
        ...(f.payer_name.trim() ? { payer_name: f.payer_name.trim() } : {}),
        ...(f.note.trim() ? { note: f.note.trim() } : {}),
      }
      await submissions.create(projectId, keys.current.keyFor('submit', body), body)
      keys.current.clear()
      toast('Proof submitted for verification')
      onDone()
    } catch (e) {
      setError(
        isPending(e)
          ? 'The server has not confirmed payment evidence yet. Nothing was sent.'
          : errorMessage(e),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <p className="rounded-control bg-info-soft px-3 py-2 text-caption">
        This sends proof for checking. It does not record a receipt or change what the customer owes
        until the money is verified and cleared.
      </p>
      {!bookingId && (
        <PickerField
          label="Booking"
          required
          value={f.booking_id}
          onChange={(id) => set('booking_id', id)}
          load={bookingOptions(projectId)}
          placeholder="Search by buyer, booking or unit"
        />
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Amount (₹)" required>
          <Input
            inputMode="decimal"
            value={f.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </FormField>
        <FormField label="Mode" required>
          <Select
            options={PAYMENT_MODES}
            value={f.mode}
            onChange={(e) => set('mode', e.target.value)}
          />
        </FormField>
        <FormField label="Received on" required>
          <Input
            type="date"
            value={f.received_on}
            onChange={(e) => set('received_on', e.target.value)}
          />
        </FormField>
        {fields.reference && (
          <FormField label="Reference" required>
            <Input
              maxLength={100}
              value={f.reference}
              onChange={(e) => set('reference', e.target.value)}
            />
          </FormField>
        )}
        {fields.instrumentDate && (
          <FormField label="Instrument date" required>
            <Input
              type="date"
              value={f.instrument_date}
              onChange={(e) => set('instrument_date', e.target.value)}
            />
          </FormField>
        )}
        {fields.draweeBank && (
          <FormField label="Drawee bank">
            <Input
              maxLength={100}
              value={f.drawee_bank}
              onChange={(e) => set('drawee_bank', e.target.value)}
            />
          </FormField>
        )}
        <FormField label="Payer name (if not the buyer)">
          <Input
            maxLength={200}
            value={f.payer_name}
            onChange={(e) => set('payer_name', e.target.value)}
          />
        </FormField>
      </div>
      <FormField label="Proof document" required>
        <input
          type="file"
          accept="application/pdf,image/png,image/jpeg"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </FormField>
      <FormField label="Note">
        <Textarea maxLength={300} value={f.note} onChange={(e) => set('note', e.target.value)} />
      </FormField>
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={busy || problems.length > 0}>
          Submit proof
        </Button>
        {problems.length > 0 && (
          <span className="text-caption text-foreground-muted">{problems[0]}</span>
        )}
      </div>
    </form>
  )
}
