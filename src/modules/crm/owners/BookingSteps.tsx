import type { ReactNode } from 'react'
import { Plus, Search, Trash2 } from 'lucide-react'
import { Badge, Button, FormField, Input, Textarea } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { inr, towerLabel } from '@shared/utils/format'
import type { BookableUnit, BookingTerms, LeadPick, PossibleMatch, ProjectPick } from './api'
import {
  ageOf,
  aosDue,
  costSheet,
  leadName,
  PARKING_LEVELS,
  PARKING_BAYS,
  PARKING_PACKAGE,
  PARKING_TYPES,
  PAYMENT_MODES,
  RELATIONS,
  SALUTATIONS,
  SIGNATORIES,
  type Applicant,
  type BookingForm,
  type Errors,
} from './bookingForm'
import { OptionSelect, type Option } from './controls'
import BayPicker from './BayPicker'
import ParkingPicker from './ParkingPicker'
import { KYC_LABEL, KYC_TONE } from './labels'

type Patch = (change: Partial<BookingForm>) => void

const opts = (values: readonly string[], blank?: string): Option[] => [
  ...(blank !== undefined ? [{ id: '', label: blank }] : []),
  ...values.map((v) => ({ id: v, label: v })),
]

/** A labelled select, so the label also names the control for screen readers. */
function SelectField({
  label,
  value,
  options,
  onChange,
  disabled,
  error,
}: {
  label: string
  value: string
  options: readonly Option[]
  onChange: (id: string) => void
  disabled?: boolean
  error?: string
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-label text-foreground-ink">{label}</span>
      <OptionSelect
        label={label}
        value={value}
        options={options}
        onChange={onChange}
        disabled={disabled}
      />
      {error && <span className="text-caption text-danger">{error}</span>}
    </div>
  )
}

const FIELD = 'text-foreground-ink'

// --- 1. lead & unit ----------------------------------------------------------------------------

type LeadStepProps = {
  form: BookingForm
  errors: Errors
  projects: readonly ProjectPick[]
  leads: { loading: boolean; error: string | null; rows: readonly LeadPick[] }
  units: { loading: boolean; error: string | null; rows: readonly BookableUnit[] }
  leadSearch: string
  lockedLead?: LeadPick | null
  onUnlockLead?: () => void
  onLeadSearch: (text: string) => void
  onPickLead: (lead: LeadPick) => void
  onPickProject: (id: string) => void
  onPickUnit: (id: string) => void
  patch: Patch
}

export function LeadStep(p: LeadStepProps) {
  const { form, errors } = p
  const unitOptions: Option[] = [
    {
      id: '',
      label: !form.projectId
        ? 'Pick a project first'
        : p.units.loading
          ? 'Loading units…'
          : p.units.rows.length === 0
            ? 'No units open for booking'
            : 'Select a unit',
    },
    ...p.units.rows.map((u) => ({
      id: u.id,
      label: `${u.number} · ${u.unit_type_name} · ${towerLabel(u.tower_name)} · ${inr(Number(u.price))}`,
    })),
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className={cn('text-label', FIELD)}>Lead</span>
        {p.lockedLead ? (
          <div className="flex items-center justify-between gap-3 rounded-card border border-line-input bg-pale px-4 py-3 text-body">
            <div className="min-w-0">
              <div className="truncate font-semibold text-foreground-ink">
                {leadName(p.lockedLead)}
              </div>
              <div className="truncate text-caption text-foreground-muted">
                {[p.lockedLead.lead_number, p.lockedLead.phone, p.lockedLead.email]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            {p.onUnlockLead && (
              <button
                type="button"
                onClick={p.onUnlockLead}
                className="shrink-0 text-caption font-medium text-brand hover:underline"
              >
                Change
              </button>
            )}
          </div>
        ) : (
          <>
            <label className="relative">
              <Search size={15} className="absolute top-[12px] left-3 text-foreground-muted" />
              <Input
                aria-label="Search leads"
                placeholder="Search leads by name, phone or email"
                value={p.leadSearch}
                onChange={(e) => p.onLeadSearch(e.target.value)}
                className="h-[44px] rounded-card pl-9"
              />
            </label>
            <div
              role="listbox"
              aria-label="Leads"
              className="thin-scroll h-[220px] overflow-y-auto rounded-card border border-line-input"
            >
              {p.leads.loading && (
                <p role="status" className="p-3 text-body text-foreground-muted">
                  Loading leads…
                </p>
              )}
              {p.leads.error && (
                <p role="alert" className="p-3 text-body text-danger">
                  {p.leads.error}
                </p>
              )}
              {!p.leads.loading && !p.leads.error && p.leads.rows.length === 0 && (
                <p className="p-3 text-body text-foreground-muted">No leads match</p>
              )}
              {p.leads.rows.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  role="option"
                  aria-selected={form.leadId === l.id}
                  onClick={() => p.onPickLead(l)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-4 py-[10px] text-left text-body hover:bg-hover',
                    form.leadId === l.id && 'bg-pale font-medium',
                  )}
                >
                  <span className="min-w-0 truncate text-foreground-ink">{leadName(l)}</span>
                  <span className="shrink-0 text-foreground-muted">{l.phone ?? '—'}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {errors.leadId && <span className="text-caption text-danger">{errors.leadId}</span>}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectField
          label="Project"
          value={form.projectId}
          options={[
            { id: '', label: 'Select a project' },
            ...p.projects.map((pr) => ({ id: pr.id, label: pr.name })),
          ]}
          onChange={p.onPickProject}
          error={errors.projectId}
        />
        <SelectField
          label="Unit (available only)"
          value={form.unitId}
          options={unitOptions}
          onChange={p.onPickUnit}
          disabled={!form.projectId}
          error={errors.unitId ?? p.units.error ?? undefined}
        />
      </div>

      <div className="w-[200px]">
        <FormField label="Date of booking">
          <Input
            type="date"
            value={form.bookedOn}
            onChange={(e) => p.patch({ bookedOn: e.target.value })}
          />
        </FormField>
      </div>
    </div>
  )
}

// --- 2. applicants -----------------------------------------------------------------------------

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (on: boolean) => void
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-3 text-subheading text-foreground-ink"
    >
      <span
        aria-hidden
        className={cn(
          'relative h-[22px] w-[40px] rounded-full border transition-colors',
          checked ? 'border-brand bg-brand' : 'border-line-input bg-hover',
        )}
      >
        <span
          className={cn(
            'absolute top-[2px] h-[16px] w-[16px] rounded-full bg-surface shadow transition-all',
            checked ? 'left-[20px]' : 'left-[2px]',
          )}
        />
      </span>
      {label}
    </button>
  )
}

type ApplicantFieldsProps = {
  title: string
  applicant: Applicant
  /** Prefix of this applicant's keys in the errors, for example `a0.`. */
  prefix: string
  errors: Errors
  onChange: (change: Partial<Applicant>) => void
}

function ApplicantFields({ title, applicant: a, prefix, errors, onChange }: ApplicantFieldsProps) {
  const err = (key: string) => errors[`${prefix}${key}`]
  return (
    <section aria-label={title} className="flex flex-col gap-4">
      <h3 className="text-subheading font-semibold text-foreground-ink">{title}</h3>
      {a.customerId && (
        <p
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-pale px-3 py-2 text-body text-foreground-ink"
        >
          <span>
            This applicant is an existing customer. Their saved details are used and not changed.
          </span>
          <Button className="h-[28px] px-3" onClick={() => onChange({ customerId: undefined })}>
            Use a new customer instead
          </Button>
        </p>
      )}
      <div className="grid grid-cols-[140px_1fr] gap-4">
        <SelectField
          label="Salutation"
          value={a.salutation}
          options={opts(SALUTATIONS, '—')}
          onChange={(salutation) => onChange({ salutation })}
        />
        <FormField label="Full name" error={err('fullName')}>
          <Input
            value={a.fullName}
            maxLength={100}
            onChange={(e) => onChange({ fullName: e.target.value })}
          />
        </FormField>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[1.3fr_0.6fr_0.8fr_1.3fr]">
        <FormField label="Date of birth" error={err('dob')}>
          <Input type="date" value={a.dob} onChange={(e) => onChange({ dob: e.target.value })} />
        </FormField>
        <FormField label="Age">
          {/* Worked out from the date of birth, which is what is saved; it is not typed in. */}
          <Input
            value={ageOf(a.dob)}
            readOnly
            tabIndex={-1}
            aria-readonly
            placeholder="From date of birth"
            title="Filled in from the date of birth"
            className="cursor-default bg-canvas hover:border-line-input focus:border-line-input focus:ring-0"
          />
        </FormField>
        <SelectField
          label="Relation"
          value={a.relation}
          options={opts(RELATIONS, '—')}
          onChange={(relation) => onChange({ relation })}
        />
        <FormField label="Son/Daughter/Wife of (name)">
          <Input
            value={a.relativeName}
            maxLength={100}
            onChange={(e) => onChange({ relativeName: e.target.value })}
          />
        </FormField>
      </div>
      <FormField label="Occupation">
        <Input
          value={a.occupation}
          maxLength={100}
          onChange={(e) => onChange({ occupation: e.target.value })}
        />
      </FormField>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <FormField label="PAN" required={!a.customerId} error={err('pan')}>
          <Input
            placeholder="ABCDE1234F"
            value={a.pan}
            maxLength={10}
            onChange={(e) => onChange({ pan: e.target.value.toUpperCase() })}
          />
        </FormField>
        <FormField label="Aadhaar no." error={err('aadhaar')}>
          <Input
            inputMode="numeric"
            placeholder="12 digits"
            value={a.aadhaar}
            maxLength={12}
            onChange={(e) => onChange({ aadhaar: e.target.value.replace(/\D/g, '') })}
          />
        </FormField>
        <FormField label="Mobile" error={err('mobile')}>
          <Input
            inputMode="tel"
            value={a.mobile}
            maxLength={20}
            onChange={(e) => onChange({ mobile: e.target.value })}
          />
        </FormField>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label="Email" error={err('email')}>
          <Input
            type="email"
            value={a.email}
            maxLength={254}
            onChange={(e) => onChange({ email: e.target.value })}
          />
        </FormField>
        <FormField label="Landmark">
          <Input
            value={a.landmark}
            maxLength={100}
            onChange={(e) => onChange({ landmark: e.target.value })}
          />
        </FormField>
      </div>
      <PhotoField photo={a.photo ?? null} onChange={(photo) => onChange({ photo })} />
      <FormField label="Correspondence address">
        <Textarea
          value={a.address}
          maxLength={250}
          onChange={(e) => onChange({ address: e.target.value })}
        />
      </FormField>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <FormField label="City">
          <Input
            value={a.city}
            maxLength={100}
            onChange={(e) => onChange({ city: e.target.value })}
          />
        </FormField>
        <FormField label="State">
          <Input
            value={a.state}
            maxLength={100}
            onChange={(e) => onChange({ state: e.target.value })}
          />
        </FormField>
        <FormField label="Postal code">
          <Input
            value={a.postalCode}
            maxLength={20}
            onChange={(e) => onChange({ postalCode: e.target.value })}
          />
        </FormField>
      </div>
    </section>
  )
}

const PHOTO_TYPES = 'image/png,image/jpeg'
const PHOTO_MAX = 10 * 1024 * 1024

/** The applicant's passport-size photograph (the box on the printed form). It is uploaded as the
 * customer's KYC photo once the booking is made, so it is not kept in the draft. */
function PhotoField({
  photo,
  onChange,
}: {
  photo: File | null
  onChange: (photo: File | null) => void
}) {
  const tooBig = photo !== null && photo.size > PHOTO_MAX
  return (
    <div className="flex flex-col gap-1">
      <span className="text-label text-foreground-ink">Photo</span>
      {photo ? (
        <div className="flex flex-wrap items-center gap-3 text-body text-foreground-ink">
          <span className="truncate">{photo.name}</span>
          <Button className="h-[28px] px-3" onClick={() => onChange(null)}>
            Remove
          </Button>
        </div>
      ) : (
        <input
          type="file"
          aria-label="Applicant photo"
          accept={PHOTO_TYPES}
          className="text-body text-foreground-body"
          onChange={(e) => onChange(e.target.files?.[0] ?? null)}
        />
      )}
      <span className={cn('text-caption', tooBig ? 'text-danger' : 'text-foreground-muted')}>
        {tooBig
          ? 'The photo must be 10 MB or smaller'
          : 'PNG or JPEG. Saved as the customer’s KYC photo after booking.'}
      </span>
    </div>
  )
}

/** Customers the server found with the same phone or email as a new applicant. */
function MatchesPanel({
  matches,
  onUse,
  onDismiss,
}: {
  matches: readonly PossibleMatch[]
  onUse: (match: PossibleMatch) => void
  onDismiss: () => void
}) {
  return (
    <section
      aria-label="Matching customers"
      role="alert"
      className="flex flex-col gap-3 rounded-card border border-line bg-warning-soft p-4"
    >
      <p className="text-body font-semibold text-foreground-ink">
        A customer with the same phone or email already exists
      </p>
      <p className="text-caption text-foreground-muted">
        Nothing was saved. Use the existing customer, or change the phone or email if this is a
        different person.
      </p>
      <ul className="flex flex-col gap-2" aria-label="Matching customers list">
        {matches.map((m) => (
          <li
            key={m.customer_id}
            className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold text-foreground-ink">{m.full_name}</div>
              <div className="text-caption text-foreground-muted">
                {[m.phone, m.email].filter(Boolean).join(' · ') || 'No phone or email'}
                {m.matched_on.length > 0 && ` · same ${m.matched_on.join(' and ')}`}
              </div>
            </div>
            <Badge tone={KYC_TONE[m.kyc_status]}>{KYC_LABEL[m.kyc_status]}</Badge>
            <Button className="h-[30px] px-3" onClick={() => onUse(m)}>
              Use this customer
            </Button>
          </li>
        ))}
      </ul>
      <div>
        <Button className="h-[28px] px-3" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </section>
  )
}

export function ApplicantsStep({
  form,
  errors,
  canEdit,
  matches,
  onApplicant,
  onSecond,
  onUseMatch,
  onDismissMatches,
}: {
  form: BookingForm
  errors: Errors
  /** `owners:edit`: without it the applicants are not saved, so there is nothing to fill in. */
  canEdit: boolean
  matches: readonly PossibleMatch[]
  onApplicant: (index: 0 | 1, change: Partial<Applicant>) => void
  onSecond: (on: boolean) => void
  onUseMatch: (match: PossibleMatch) => void
  onDismissMatches: () => void
}) {
  if (!canEdit) {
    return (
      <p
        role="status"
        className="rounded-control border border-dashed border-line-input p-3 text-body text-foreground-muted"
      >
        Saving applicants needs permission to edit owners. The booking is made for{' '}
        <strong className="text-foreground-ink">{form.applicants[0].fullName || 'the lead'}</strong>{' '}
        from the lead; the applicants can be added from the booking afterwards.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-5">
      {matches.length > 0 && (
        <MatchesPanel matches={matches} onUse={onUseMatch} onDismiss={onDismissMatches} />
      )}
      <ApplicantFields
        title="Applicant 01"
        applicant={form.applicants[0]}
        prefix="a0."
        errors={errors}
        onChange={(c) => onApplicant(0, c)}
      />
      <div className="border-t border-line pt-4">
        <Switch checked={form.second} onChange={onSecond} label="Applicant 02 (optional)" />
      </div>
      {form.second && (
        <ApplicantFields
          title="Applicant 02"
          applicant={form.applicants[1]}
          prefix="a1."
          errors={errors}
          onChange={(c) => onApplicant(1, c)}
        />
      )}
    </div>
  )
}

// --- 3. cost sheet -----------------------------------------------------------------------------

function SummaryRow({
  label,
  value,
  strong,
  muted,
}: {
  label: string
  value: string
  strong?: boolean
  muted?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 py-[6px] text-body',
        strong
          ? 'font-semibold text-foreground-ink'
          : muted
            ? 'text-foreground-muted'
            : 'text-foreground-body',
      )}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

function Money({
  label,
  value,
  onChange,
  error,
  disabled,
  placeholder,
}: {
  label: string
  value: string
  onChange: (text: string) => void
  error?: string
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <FormField label={label} error={error}>
      <Input
        inputMode="decimal"
        value={value}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/,/g, '').trim())}
      />
    </FormField>
  )
}

export function CostStep({
  form,
  errors,
  canDeposit,
  patch,
}: {
  form: BookingForm
  errors: Errors
  /** `owners:edit`: the corpus fund and caution deposit are saved with the booking's details. */
  canDeposit: boolean
  patch: Patch
}) {
  const c = costSheet(form)
  const noParking = form.parking === PARKING_TYPES[0]
  const byPackage = form.parking === PARKING_PACKAGE
  const byBays = form.parking === PARKING_BAYS
  const extras = form.extraCharges ?? []
  const addExtra = () => patch({ extraCharges: [...extras, { reason: '', amount: '' }] })
  const editExtra = (index: number, patchRow: Partial<{ reason: string; amount: string }>) =>
    patch({
      extraCharges: extras.map((row, i) => (i === index ? { ...row, ...patchRow } : row)),
    })
  const removeExtra = (index: number) =>
    patch({ extraCharges: extras.filter((_, i) => i !== index) })
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="Super built-up area (sq ft)">
            <Input value={form.superBuiltUp} readOnly />
          </FormField>
          <FormField label="Built-up area (sq ft)">
            <Input value={form.builtUp} readOnly />
          </FormField>
          <FormField label="Carpet area (sq ft)">
            <Input value={form.carpet} readOnly />
          </FormField>
        </div>
        <p className="-mt-2 text-caption text-foreground-muted">
          Areas come from the unit in Inventory.
          {form.listPrice &&
            ` Listed price ${inr(Number(form.listPrice))}; the unit cost can be lowered, not raised.`}
        </p>
        <Money
          label="Unit cost (₹)"
          value={form.unitCost}
          onChange={(unitCost) => patch({ unitCost })}
          error={errors.unitCost}
        />
        <div className="flex flex-col gap-2 rounded-control border border-line bg-canvas/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-label text-foreground-ink">
                Price additions (interiors, upgrades, extras)
              </div>
              <div className="text-caption text-foreground-muted">
                Add any extra charges above the listed price with a clear reason for the buyer.
              </div>
            </div>
            <Button type="button" size="sm" onClick={addExtra}>
              <Plus size={13} className="mr-1" /> Add charge
            </Button>
          </div>
          {extras.map((row, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_160px_auto]"
            >
              <FormField label={idx === 0 ? 'Reason / description' : ''}>
                <Input
                  placeholder="e.g. Interior package, Modular kitchen"
                  value={row.reason}
                  onChange={(e) => editExtra(idx, { reason: e.target.value })}
                />
              </FormField>
              <Money
                label={idx === 0 ? 'Amount (₹)' : ''}
                value={row.amount}
                onChange={(amount) => editExtra(idx, { amount })}
              />
              <Button
                type="button"
                size="sm"
                aria-label="Remove charge"
                onClick={() => removeExtra(idx)}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
          {errors.extraCharges && (
            <p role="alert" className="text-caption text-danger">
              {errors.extraCharges}
            </p>
          )}
        </div>
        <ParkingPicker
          projectId={form.projectId}
          unitId={form.unitId}
          value={byPackage ? form.parkingOptionId : ''}
          error={errors.parkingAmount}
          onPick={(chosen) =>
            patch(
              chosen
                ? {
                    parking: PARKING_PACKAGE,
                    parkingOptionId: chosen.id,
                    parkingBayIds: [],
                    parkingAmount: chosen.price,
                    slots: String(chosen.code.split('+').length),
                  }
                : {
                    parking: PARKING_TYPES[0],
                    parkingOptionId: '',
                    parkingBayIds: [],
                    parkingAmount: '',
                  },
            )
          }
        />
        <BayPicker
          projectId={form.projectId}
          unitId={form.unitId}
          value={byBays ? form.parkingBayIds : []}
          onChange={(ids, total) =>
            patch(
              ids.length > 0
                ? {
                    parking: PARKING_BAYS,
                    parkingBayIds: ids,
                    parkingOptionId: '',
                    parkingAmount: total,
                    slots: String(ids.length),
                  }
                : { parking: PARKING_TYPES[0], parkingBayIds: [], parkingAmount: '' },
            )
          }
        />
        <div
          className={cn(
            'grid grid-cols-1 gap-4 sm:grid-cols-4',
            (noParking || byPackage || byBays) && 'hidden',
          )}
        >
          <SelectField
            label="Car parking"
            value={form.parking}
            options={opts(PARKING_TYPES)}
            onChange={(parking) => patch({ parking })}
          />
          <SelectField
            label="Basement"
            value={noParking ? '' : form.parkingLevel}
            options={noParking ? opts([], '—') : opts(PARKING_LEVELS)}
            disabled={noParking}
            onChange={(parkingLevel) => patch({ parkingLevel })}
            error={errors.parkingLevel}
          />
          <FormField label="Slots" error={errors.slots}>
            <Input
              inputMode="numeric"
              value={noParking ? '1' : form.slots}
              disabled={noParking}
              onChange={(e) => patch({ slots: e.target.value.replace(/\D/g, '') })}
            />
          </FormField>
          <Money
            label="Parking amount (₹)"
            value={noParking ? '' : form.parkingAmount}
            disabled={noParking}
            onChange={(parkingAmount) => patch({ parkingAmount })}
            error={errors.parkingAmount}
          />
        </div>
        {!noParking && !byPackage && !byBays && (
          <FormField label="Bay size (for the AOS, e.g. 9 x 18 ft)">
            <Input
              value={form.parkingSize}
              maxLength={40}
              onChange={(e) => patch({ parkingSize: e.target.value })}
            />
          </FormField>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormField label="GST rate (%)" error={errors.gstRate}>
            <Input
              inputMode="decimal"
              value={form.gstRate}
              onChange={(e) => patch({ gstRate: e.target.value.trim() })}
            />
          </FormField>
          {canDeposit && (
            <>
              <Money
                label="Corpus fund (₹)"
                value={form.corpusFund}
                onChange={(corpusFund) => patch({ corpusFund })}
                error={errors.corpusFund}
              />
              <Money
                label="Caution deposit (₹)"
                value={form.cautionDeposit}
                onChange={(cautionDeposit) => patch({ cautionDeposit })}
                error={errors.cautionDeposit}
              />
            </>
          )}
        </div>
      </div>
      <aside
        aria-label="Cost summary"
        className="h-fit rounded-card border border-line bg-hover/40 p-4"
      >
        <SummaryRow label="Unit cost" value={inr(c.unitCost)} muted />
        {extras
          .filter((ch) => ch.reason.trim() && Number(ch.amount) > 0)
          .map((ch, idx) => (
            <SummaryRow
              key={`${ch.reason}-${idx}`}
              label={ch.reason.trim()}
              value={inr(Number(ch.amount))}
              muted
            />
          ))}
        <SummaryRow label="Car parking" value={inr(c.parking)} muted />
        <div className="border-t border-line">
          <SummaryRow label="Subtotal" value={inr(c.subtotal)} strong />
        </div>
        <div className="border-t border-line">
          <SummaryRow label={`GST (${form.gstRate || 0}%)`} value={inr(c.gst)} muted />
        </div>
        <div className="border-t border-line">
          <SummaryRow label="Grand total" value={inr(c.grandTotal)} strong />
        </div>
        <div className="mt-3 border-t border-dashed border-line pt-3">
          {canDeposit && (
            <>
              <p className="text-caption text-foreground-muted">
                Payable separately (not in grand total)
              </p>
              <SummaryRow label="Corpus fund" value={inr(c.corpusFund)} muted />
              <SummaryRow label="Caution deposit" value={inr(c.cautionDeposit)} muted />
            </>
          )}
          <p className="mt-1 text-caption text-foreground-muted">AOS needs 20% = {inr(c.aos)}</p>
        </div>
      </aside>
    </div>
  )
}

// --- 4. booking payment ------------------------------------------------------------------------

export function PaymentStep({
  form,
  errors,
  canPay,
  patch,
}: {
  form: BookingForm
  errors: Errors
  /** `finance:payments`: the booking amount is recorded as a receipt with its mode and details. */
  canPay: boolean
  patch: Patch
}) {
  const c = costSheet(form)
  const reference =
    form.mode === 'CHEQUE'
      ? 'Cheque no.'
      : form.mode === 'DEMAND DRAFT'
        ? 'DD no.'
        : 'Reference no.'
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Money
          label="Booking amount (₹)"
          value={form.amount}
          onChange={(amount) => patch({ amount })}
          error={errors.amount}
        />
        {canPay && (
          <>
            <SelectField
              label="Mode"
              value={form.mode}
              options={opts(PAYMENT_MODES)}
              onChange={(mode) => patch({ mode })}
            />
            <FormField label={reference} error={errors.chequeNo}>
              <Input
                value={form.chequeNo}
                maxLength={100}
                onChange={(e) => patch({ chequeNo: e.target.value })}
              />
            </FormField>
            <FormField label="Bank">
              <Input
                value={form.bank}
                maxLength={100}
                onChange={(e) => patch({ bank: e.target.value })}
              />
            </FormField>
            <FormField label="Payment date" error={errors.paymentDate}>
              <Input
                type="date"
                value={form.paymentDate}
                onChange={(e) => patch({ paymentDate: e.target.value })}
              />
            </FormField>
          </>
        )}
      </div>
      {!canPay && (
        <p role="status" className="text-caption text-foreground-muted">
          Recording the payment needs permission to record payments; the amount is saved as the
          token.
        </p>
      )}
      <div className="rounded-card border border-line bg-hover/40 p-4">
        <SummaryRow label="20% of grand total (for AOS)" value={inr(c.aos)} muted />
        <div className="border-t border-line">
          <SummaryRow label="Balance to be paid for AOS" value={inr(c.aosBalance)} strong />
        </div>
        <p className="mt-1 text-caption text-foreground-muted">
          Due within 15 days of the booking date. Confirmation is subject to realisation of the
          booking cheque.
        </p>
      </div>
    </div>
  )
}

// --- 5. review & terms -------------------------------------------------------------------------

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="break-words text-subheading font-semibold text-foreground-ink">
        {value === '' ? '—' : value}
      </dd>
    </div>
  )
}

export function ReviewStep({
  form,
  errors,
  unit,
  canPay,
  terms,
  patch,
}: {
  form: BookingForm
  errors: Errors
  unit: BookableUnit | null
  canPay: boolean
  /** The project's terms; null while loading, or when they could not be loaded. */
  terms: BookingTerms | null
  patch: Patch
}) {
  const boxes = SIGNATORIES.filter((s) => s.id !== 'applicant_2' || form.second)
  const toggle = (id: (typeof SIGNATORIES)[number]['id'], on: boolean) =>
    patch({
      signatures: on ? [...form.signatures, id] : form.signatures.filter((s) => s !== id),
    })
  const c = costSheet(form)
  const a = form.applicants[0]
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-card border border-line p-4 sm:grid-cols-3">
        <Fact label="Applicant" value={a.fullName} />
        <Fact label="Unit" value={unit?.number ?? ''} />
        <Fact label="Grand total" value={inr(c.grandTotal)} />
        <Fact label="Booking amount" value={form.amount ? inr(Number(form.amount)) : '—'} />
        {canPay && <Fact label="Mode" value={form.mode} />}
        <Fact label="AOS due" value={aosDue(form.bookedOn)} />
      </dl>
      <div
        aria-label="Terms and conditions"
        role="region"
        tabIndex={0}
        className="thin-scroll h-[220px] overflow-y-auto rounded-card border border-line p-4"
      >
        <h3 className="mb-2 text-subheading font-semibold text-foreground-ink">
          Terms &amp; conditions
        </h3>
        {terms ? (
          <ol className="list-decimal space-y-2 pl-5 text-body text-foreground-body">
            {terms.terms.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ol>
        ) : (
          <p className="text-body text-foreground-muted">Loading the terms…</p>
        )}
      </div>
      <label className="flex items-center gap-3 text-body text-foreground-ink">
        <input
          type="checkbox"
          className="h-4 w-4 accent-brand"
          checked={form.accepted}
          onChange={(e) => patch({ accepted: e.target.checked })}
        />
        The customer has read and accepted the terms &amp; conditions.
      </label>
      {errors.accepted && <p className="-mt-2 text-caption text-danger">{errors.accepted}</p>}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-label text-foreground-ink">
          Signatures on the form (the rest can be ticked later on the booking)
        </legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {boxes.map((s) => (
            <label key={s.id} className="flex items-center gap-3 text-body text-foreground-ink">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand"
                checked={form.signatures.includes(s.id)}
                onChange={(e) => toggle(s.id, e.target.checked)}
              />
              {s.label}
            </label>
          ))}
        </div>
      </fieldset>
      <FormField label="Internal notes">
        <Textarea value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
      </FormField>
    </div>
  )
}
