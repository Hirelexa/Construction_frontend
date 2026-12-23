import { useState, type ReactNode } from 'react'
import { Lock } from 'lucide-react'
import { Button, FormField, Input, useToast } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  errorText,
  isApiError,
  money,
  PERM,
  updateDetails,
  type Details,
  type DetailsInput,
  type LoanStatus,
} from './api'
import { parkingSummary } from '../inventory/parkingSummary'
import { Fact, OptionSelect } from './controls'
import { LOAN_LABEL, LOAN_STATUSES } from './labels'

/** The bays of the flat (or that none is allotted yet), what was sold, and what it cost. */
function ParkingFact({ details }: { details: Details }) {
  const s = parkingSummary({
    type: details.parking_type,
    level: details.parking_level,
    size: details.parking_size,
    bays: details.parking_bays,
    allotted: details.parking_slots,
  })
  const price = money(details.parking_amount)
  const sold = [s.detail, price ? inr(price) : ''].filter(Boolean).join(' · ')
  return (
    <>
      <span className={s.state === 'pending' ? 'text-warning' : undefined}>{s.headline}</span>
      {sold && <span className="block text-caption font-normal text-foreground-muted">{sold}</span>}
    </>
  )
}

type Props = {
  projectId: string
  bookingId: string
  /** Absent when the person may not see extended fields: the server left them out. */
  details: Details | undefined
  registeredOn: string | null
  onSaved: () => void
  /** Fetch the booking again (after someone else changed the details). */
  onReload: () => void
}

const day = (v: string | null) => (v ? fmtDayYear(v) : '')
const rupees = (v: string | null) => {
  const n = money(v)
  return n === null ? '' : inr(n)
}

/** Agreement, registration and loan details: shown and edited only with the extended permission. */
export default function DetailsSection(props: Props) {
  const { details, registeredOn } = props
  const canEdit = useCan(PERM.edit)
  const [editing, setEditing] = useState(false)

  return (
    <section aria-label="Agreement and loan details">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-subheading">Agreement and loan details</h3>
        {details && canEdit && !editing && (
          <Button className="h-[30px] px-3" onClick={() => setEditing(true)}>
            Edit details
          </Button>
        )}
      </div>
      {!details ? (
        <p className="mt-2 flex items-center gap-2 rounded-control border border-dashed border-line-input p-3 text-body text-foreground-muted">
          <Lock size={14} aria-hidden="true" /> These fields need permission to see extended booking
          fields.
        </p>
      ) : editing ? (
        <DetailsForm {...props} details={details} onDone={() => setEditing(false)} />
      ) : (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 text-body">
          <Fact label="Agreement no." value={details.agreement_no} />
          <Fact label="Agreement date" value={day(details.agreement_date)} />
          <Fact label="Registration no." value={details.registration_no} />
          <Fact label="Registered on" value={day(registeredOn)} />
          <Fact label="Stamp duty" value={rupees(details.stamp_duty)} />
          <Fact label="Loan status" value={LOAN_LABEL[details.loan_status]} />
          <Fact label="Home loan bank" value={details.loan_bank} />
          <Fact label="Loan sanctioned" value={rupees(details.loan_sanctioned_amount)} />
          <Fact label="Corpus fund" value={rupees(details.corpus_fund)} />
          <Fact label="Maintenance deposit" value={rupees(details.maintenance_deposit)} />
          <Fact label="Caution deposit" value={rupees(details.caution_deposit)} />
          <Fact label="Relationship manager" value={details.relationship_manager} />
          <Fact label="Possession (est.)" value={day(details.possession_date)} />
          <Fact label="Parking" value={<ParkingFact details={details} />} />
          <Fact label="Lead source" value={details.lead_source} />
        </dl>
      )}
    </section>
  )
}

const TEXT_FIELDS = [
  ['agreement_no', 'Agreement no.', 'text'],
  ['agreement_date', 'Agreement date', 'date'],
  ['registration_no', 'Registration no.', 'text'],
  ['stamp_duty', 'Stamp duty (₹)', 'money'],
  ['loan_bank', 'Home loan bank', 'text'],
  ['loan_sanctioned_amount', 'Loan sanctioned (₹)', 'money'],
  ['corpus_fund', 'Corpus fund (₹)', 'money'],
  ['maintenance_deposit', 'Maintenance deposit (₹)', 'money'],
  ['caution_deposit', 'Caution deposit (₹)', 'money'],
  ['possession_date', 'Possession (est.)', 'date'],
] as const

type TextField = (typeof TEXT_FIELDS)[number][0]
type Form = Record<TextField, string> & { loan_status: LoanStatus }

const fromDetails = (d: Details): Form => {
  const form = { loan_status: d.loan_status } as Form
  for (const [key] of TEXT_FIELDS) form[key] = d[key] ?? ''
  return form
}

function DetailsForm({
  projectId,
  bookingId,
  details,
  onSaved,
  onReload,
  onDone,
}: Props & { details: Details; onDone: () => void }) {
  const toast = useToast()
  const [form, setForm] = useState<Form>(() => fromDetails(details))
  const [error, setError] = useState<ReactNode>(null)
  const [saving, setSaving] = useState(false)
  const set = (key: keyof Form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  const save = async () => {
    // Send only what changed; an emptied field is sent as null so the server clears it.
    const before = fromDetails(details)
    const changes: DetailsInput = {}
    const isMoney = new Set<string>(TEXT_FIELDS.filter((f) => f[2] === 'money').map((f) => f[0]))
    for (const key of Object.keys(form) as (keyof Form)[]) {
      if (form[key] === before[key]) continue
      // Amounts go as plain decimal strings: "4,05,000" is sent as "405000".
      const value = isMoney.has(key) ? form[key].replace(/[,\s₹]/g, '') : form[key].trim()
      Object.assign(changes, { [key]: value === '' ? null : value })
    }
    if (Object.keys(changes).length === 0) return onDone()
    setSaving(true)
    setError(null)
    try {
      await updateDetails(projectId, bookingId, changes, details.version)
      toast('Details saved')
      onDone()
      onSaved()
    } catch (e) {
      if (isApiError(e, 'stale_version')) {
        setError(
          <>
            {e.message}{' '}
            <button type="button" className="font-medium underline" onClick={onReload}>
              Reload
            </button>
          </>,
        )
      } else {
        setError(errorText(e))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {TEXT_FIELDS.slice(0, 4).map(([key, label, kind]) => (
          <FormField key={key} label={label}>
            <Input
              type={kind === 'date' ? 'date' : 'text'}
              inputMode={kind === 'money' ? 'decimal' : undefined}
              value={form[key]}
              onChange={(e) => set(key, e.target.value)}
            />
          </FormField>
        ))}
        <FormField label="Loan status">
          <OptionSelect
            label="Loan status"
            value={form.loan_status}
            onChange={(v) => set('loan_status', v)}
            options={LOAN_STATUSES.map((s) => ({ id: s, label: LOAN_LABEL[s] }))}
          />
        </FormField>
        {TEXT_FIELDS.slice(4).map(([key, label, kind]) => (
          <FormField key={key} label={label}>
            <Input
              type={kind === 'date' ? 'date' : 'text'}
              inputMode={kind === 'money' ? 'decimal' : undefined}
              value={form[key]}
              onChange={(e) => set(key, e.target.value)}
            />
          </FormField>
        ))}
      </div>
      <p className="text-caption text-foreground-muted">
        An agreement number needs its date. A sanctioned or disbursed loan needs the bank and the
        amount. The registration number is accepted once the booking is registered.
      </p>
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" disabled={saving} onClick={() => void save()}>
          Save details
        </Button>
      </div>
    </div>
  )
}
