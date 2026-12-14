import { useMemo, useState } from 'react'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { Button, Drawer, FormField, Input } from '@shared/components'
import {
  createPartner,
  listPeople,
  loadFacets,
  updatePartner,
  type Partner,
  type PartnerPayload,
} from './api'
import { FormSection, LabelsInput, PersonSelect } from './fields'
import { PATTERNS, percentError, toE164 } from './format'
import {
  FIELD_MAX,
  countryCodeError,
  phoneError,
  sanitizeCountryCodeInput,
  sanitizePhoneInput,
} from '@shared/utils/validators'

function splitPhone(raw: string | null | undefined): { code: string; num: string } {
  const s = (raw ?? '').trim()
  if (!s) return { code: '+91', num: '' }
  const digits = s.replace(/\D/g, '')
  if (s.startsWith('+') && digits.length > 10) {
    return { code: `+${digits.slice(0, digits.length - 10)}`, num: digits.slice(-10) }
  }
  return { code: '+91', num: digits.slice(-10) }
}

type Form = {
  name: string
  company: string
  countryCode: string
  phone: string
  email: string
  altEmails: string[]
  altPhones: string[]
  labels: string[]
  manager: string
  commission: string
  aadhaar: string
  cpCode: string
  dob: string
  address: string
  locality: string
  city: string
  state: string
  pincode: string
  rera: string
  gst: string
  pan: string
  tds: string
  holder: string
  account: string
  ifsc: string
  bankName: string
}

const fromPartner = (p: Partner | null): Form => {
  const split = splitPhone(p?.phone)
  return {
    name: p?.name ?? '',
    company: p?.company ?? '',
    countryCode: split.code,
    phone: split.num,
  email: p?.email ?? '',
  altEmails: p?.alternateEmails ?? [],
  altPhones: p?.alternatePhones ?? [],
  labels: p?.labels ?? [],
  manager: p?.manager?.id ?? 'none',
  commission: p?.commissionPercent ?? '',
  aadhaar: '',
  cpCode: p?.existingCpCode ?? '',
  dob: p?.dateOfBirth ?? '',
  address: p?.address ?? '',
  locality: p?.locality ?? '',
  city: p?.city ?? '',
  state: p?.state ?? '',
  pincode: p?.pincode ?? '',
  rera: p?.rera ?? '',
  gst: p?.gst ?? '',
  pan: '',
  tds: p ? String(Number(p.tdsPercent)) : '0',
  holder: p?.bank?.holder ?? '',
  account: '',
  ifsc: p?.bank?.ifsc ?? '',
    bankName: p?.bank?.bankName ?? '',
  }
}

type Errors = Partial<Record<keyof Form | 'contact', string>>

function check(f: Form, original: Partner | null): Errors {
  const e: Errors = {}
  if (!f.name.trim()) e.name = 'Enter the partner’s name'
  if (f.name.length > FIELD_MAX.name) e.name = `Name must be at most ${FIELD_MAX.name} characters`
  const codeErr = f.phone.trim() ? countryCodeError(f.countryCode, { required: true, tried: true }) : undefined
  if (codeErr) e.countryCode = codeErr
  const pErr = f.phone.trim() ? phoneError(f.phone, { required: true, tried: true }) : undefined
  if (pErr) e.phone = pErr
  const phone = f.phone.trim() && !codeErr && !pErr ? toE164(`${f.countryCode}${f.phone}`) : ''
  if (!f.phone.trim() && !f.email.trim()) e.contact = 'Enter a mobile number or an email'
  if (phone && !PATTERNS.phone.test(phone))
    e.phone = 'Enter a valid 10-digit mobile number'
  if (f.email.trim() && !PATTERNS.email.test(f.email.trim())) e.email = 'Enter a valid email'
  if (f.pincode.trim() && !PATTERNS.pincode.test(f.pincode.trim())) e.pincode = 'Six digits'
  if (f.gst.trim() && !PATTERNS.gst.test(f.gst.trim())) e.gst = 'A 15-character GSTIN'
  if (f.pan.trim() && !PATTERNS.pan.test(f.pan.trim())) e.pan = 'Like ABCDE1234F'
  if (f.aadhaar.trim() && !/^[2-9][0-9]{11}$/.test(f.aadhaar.trim()))
    e.aadhaar = '12 digits, not starting with 0 or 1'
  if (f.commission.trim()) {
    const commission = percentError(f.commission)
    if (commission) e.commission = commission
  }
  if (f.altEmails.some((v) => v.trim() && !PATTERNS.email.test(v.trim())))
    e.altEmails = 'Enter valid emails'
  if (f.altPhones.some((v) => v.trim() && !PATTERNS.phone.test(toE164(v.trim()))))
    e.altPhones = 'A 10-digit mobile, or +country code and number'
  if (f.dob && f.dob > new Date().toISOString().slice(0, 10))
    e.dob = 'The date of birth cannot be in the future'
  const tds = percentError(f.tds)
  if (tds) e.tds = tds
  if (bankTouched(f, original)) {
    if (!f.holder.trim()) e.holder = 'Enter the account holder'
    if (!PATTERNS.account.test(f.account.trim())) e.account = '6 to 18 digits'
    if (!PATTERNS.ifsc.test(f.ifsc.trim())) e.ifsc = 'Like HDFC0001234'
  }
  return e
}

/** Bank details are set as a whole: any change needs the full account number again. */
function bankTouched(f: Form, original: Partner | null): boolean {
  const before = fromPartner(original)
  return (
    f.account.trim() !== '' ||
    (original?.bank
      ? f.holder.trim() !== before.holder ||
        f.ifsc.trim().toUpperCase() !== before.ifsc ||
        f.bankName.trim() !== before.bankName
      : f.holder.trim() !== '' || f.ifsc.trim() !== '' || f.bankName.trim() !== '')
  )
}

const orNull = (v: string) => v.trim() || null

/** The body to send: everything on create, only what changed on edit. */
function payload(f: Form, original: Partner | null, canSetTds: boolean): PartnerPayload {
  const before = fromPartner(original)
  const out: PartnerPayload = {}
  const text = [
    ['company', 'company_name'],
    ['address', 'address_line'],
    ['locality', 'locality'],
    ['city', 'city'],
    ['state', 'state'],
    ['pincode', 'postal_code'],
  ] as const
  if (!original || f.name.trim() !== before.name) out.name = f.name.trim()
  for (const [key, api] of text) {
    if (!original || f[key].trim() !== before[key]) out[api] = orNull(f[key])
  }
  const upper = [
    ['rera', 'rera_number'],
    ['gst', 'gst_number'],
  ] as const
  for (const [key, api] of upper) {
    const v = f[key].trim().toUpperCase()
    if (!original || v !== before[key]) out[api] = v || null
  }
  const phone = f.phone.trim() ? toE164(`${f.countryCode.trim()}${f.phone.trim()}`) : ''
  const beforePhone = before.phone.trim() ? toE164(`${before.countryCode}${before.phone}`) : ''
  if (!original || phone !== beforePhone) out.phone_e164 = phone || null
  if (!original || f.email.trim() !== before.email) out.email = orNull(f.email)
  if (!original || f.labels.join('\n') !== before.labels.join('\n')) out.labels = f.labels
  const altEmails = f.altEmails.map((v) => v.trim()).filter(Boolean)
  if (!original || altEmails.join('\n') !== before.altEmails.join('\n'))
    out.alternate_emails = altEmails
  const altPhones = f.altPhones
    .map((v) => v.trim())
    .filter(Boolean)
    .map(toE164)
  if (!original || altPhones.join('\n') !== before.altPhones.join('\n'))
    out.alternate_phones = altPhones
  if (!original || f.commission.trim() !== before.commission)
    out.commission_percent = orNull(f.commission)
  if (!original || f.cpCode.trim() !== before.cpCode) out.existing_cp_code = orNull(f.cpCode)
  if (!original || f.dob !== before.dob) out.date_of_birth = f.dob || null
  if (f.aadhaar.trim()) out.aadhaar = f.aadhaar.trim()
  const manager = f.manager === 'none' || f.manager === '' ? null : f.manager
  if (!original || (manager ?? 'none') !== before.manager) out.source_manager_id = manager
  if (f.pan.trim()) out.pan = f.pan.trim().toUpperCase()
  if (canSetTds && Number(f.tds) !== Number(before.tds)) out.tds_percent = f.tds.trim()
  if (bankTouched(f, original)) {
    out.bank = {
      account_holder: f.holder.trim(),
      account_number: f.account.trim(),
      ifsc: f.ifsc.trim().toUpperCase(),
      bank_name: orNull(f.bankName),
    }
  }
  if (!original) {
    // Leave out what was never filled in, so the create body stays small and readable.
    for (const k of Object.keys(out) as (keyof PartnerPayload)[]) {
      if (out[k] === null) delete out[k]
    }
    if (out.labels?.length === 0) delete out.labels
    if (out.alternate_emails?.length === 0) delete out.alternate_emails
    if (out.alternate_phones?.length === 0) delete out.alternate_phones
  }
  return out
}

/** A short list of text boxes with "Add another" and a remove button on each. At most three. */
function MoreInputs({
  label,
  values,
  onChange,
  inputProps,
}: {
  label: string
  values: string[]
  onChange: (next: string[]) => void
  inputProps: Partial<Parameters<typeof Input>[0]>
}) {
  return (
    <div className="flex flex-col gap-2">
      {values.map((value, i) => (
        <div key={i} className="flex items-center gap-2">
          <Input
            aria-label={`${label} ${i + 1}`}
            value={value}
            onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
            {...inputProps}
          />
          <Button
            aria-label={`Remove ${label} ${i + 1}`}
            onClick={() => onChange(values.filter((_, j) => j !== i))}
          >
            Remove
          </Button>
        </div>
      ))}
      {values.length < 3 && (
        <button
          type="button"
          className="w-fit text-caption font-medium text-brand"
          onClick={() => onChange([...values, ''])}
        >
          + Add {label}
        </button>
      )}
    </div>
  )
}

/** Add a partner, or edit one (`partner` set). */
export default function PartnerFormDrawer({
  open,
  partner,
  onClose,
  onSaved,
}: {
  open: boolean
  partner: Partner | null
  onClose: () => void
  onSaved: (saved: Partner) => void
}) {
  if (!open) return null
  return <PartnerForm partner={partner} onClose={onClose} onSaved={onSaved} />
}

function PartnerForm({
  partner,
  onClose,
  onSaved,
}: {
  partner: Partner | null
  onClose: () => void
  onSaved: (saved: Partner) => void
}) {
  const me = useSession()
  const canSetTds = useCan('finance:payments')
  const canListUsers = useCan('users:manage')
  const [form, setForm] = useState<Form>(() => fromPartner(partner))
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<{ message: string; details: string[] } | null>(
    null,
  )
  const people = useAsync('people', () =>
    listPeople({ id: me?.id ?? '', name: me?.name ?? 'Me' }, canListUsers),
  )
  const facets = useAsync('facets', loadFacets)
  const errors = useMemo(() => check(form, partner), [form, partner])
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }))
  const err = (key: keyof Errors) => (touched ? errors[key] : undefined)

  const submit = async () => {
    setTouched(true)
    if (Object.keys(errors).length) return
    const body = payload(form, partner, canSetTds)
    if (partner && Object.keys(body).length === 0) return onClose()
    setBusy(true)
    setServerError(null)
    try {
      onSaved(
        partner
          ? await updatePartner(partner.id, partner.version, body)
          : await createPartner(body),
      )
    } catch (e) {
      setServerError({
        message: errorMessage(e),
        details: e instanceof ApiError ? e.details : [],
      })
    } finally {
      setBusy(false)
    }
  }

  const input = (
    key: keyof Form,
    label: string,
    extra: Partial<Parameters<typeof Input>[0]> = {},
  ) => (
    <FormField label={label} error={err(key)}>
      <Input
        aria-label={label}
        value={form[key] as string}
        onChange={(e) => set(key, e.target.value)}
        {...extra}
      />
    </FormField>
  )

  return (
    <Drawer
      open
      title={partner ? `Edit ${partner.name}` : 'Add partner'}
      subtitle={
        partner
          ? partner.code
          : 'Starts as pending until approved. The partner code is given by the system.'
      }
      onClose={onClose}
      className="max-w-[560px]"
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => void submit()}>
            {busy ? 'Saving…' : partner ? 'Save changes' : 'Add partner'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <FormSection title="Partner">
          <FormField label="Name" required error={err('name')}>
            <Input
              aria-label="Name"
              maxLength={FIELD_MAX.name}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </FormField>
          {input('company', 'Company or firm', { maxLength: 120 })}
        </FormSection>

        <FormSection title="Contact" hint="A mobile number or an email is needed.">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid grid-cols-[92px_1fr] gap-2">
              <FormField label="Code" error={err('countryCode')}>
                <Input
                  aria-label="Country code"
                  maxLength={4}
                  placeholder="+91"
                  value={form.countryCode}
                  onChange={(e) => set('countryCode', sanitizeCountryCodeInput(e.target.value))}
                />
              </FormField>
              <FormField label="Mobile" error={err('phone')}>
                <Input
                  aria-label="Mobile"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="9876543210"
                  value={form.phone}
                  onChange={(e) => set('phone', sanitizePhoneInput(e.target.value))}
                />
              </FormField>
            </div>
            {input('email', 'Email', { type: 'email', maxLength: FIELD_MAX.email })}
          </div>
          {err('contact') && <p className="text-caption text-danger">{err('contact')}</p>}
        </FormSection>

        <FormSection title="More contact details">
          <FormField label="Alternate emails" error={err('altEmails')}>
            <MoreInputs
              label="alternate email"
              values={form.altEmails}
              onChange={(v) => set('altEmails', v)}
              inputProps={{ type: 'email', maxLength: 254 }}
            />
          </FormField>
          <FormField label="Alternate mobiles" error={err('altPhones')}>
            <MoreInputs
              label="alternate mobile"
              values={form.altPhones}
              onChange={(v) => set('altPhones', v)}
              inputProps={{ inputMode: 'tel', placeholder: '98765 43210' }}
            />
          </FormField>
        </FormSection>

        <FormSection title="Assignment">
          <FormField label="Source manager">
            <PersonSelect
              label="Source manager"
              emptyLabel="No source manager"
              people={people.data ?? []}
              value={form.manager}
              onChange={(v) => set('manager', v)}
            />
          </FormField>
          <FormField label="Labels">
            <LabelsInput
              value={form.labels}
              onChange={(v) => set('labels', v)}
              suggestions={facets.data?.labels ?? []}
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            {input('commission', 'Commission %', { inputMode: 'decimal' })}
            {input('cpCode', 'Existing CP code', { maxLength: 40 })}
          </div>
        </FormSection>

        <FormSection title="Address">
          {input('address', 'Address', { maxLength: 300 })}
          <div className="grid gap-3 sm:grid-cols-2">
            {input('locality', 'Locality', { maxLength: 100 })}
            {input('city', 'City', { maxLength: 100 })}
            {input('state', 'State', { maxLength: 100 })}
            {input('pincode', 'Pincode', { inputMode: 'numeric', maxLength: 6 })}
          </div>
        </FormSection>

        <FormSection
          title="Tax and compliance"
          hint="A PAN, bank details and usually a RERA number are needed before approval."
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {input('rera', 'RERA number', { maxLength: 60 })}
            {input('gst', 'GSTIN', { maxLength: 15 })}
            {input('aadhaar', 'Aadhaar number', {
              inputMode: 'numeric',
              maxLength: 12,
              autoComplete: 'off',
              placeholder: partner?.aadhaarLast4
                ? `On record ••••${partner.aadhaarLast4}`
                : '12 digits',
            })}
            {input('dob', 'Date of birth', {
              type: 'date',
              max: new Date().toISOString().slice(0, 10),
            })}
            {input('pan', 'PAN', {
              maxLength: 10,
              autoComplete: 'off',
              placeholder: partner?.panLast4 ? `On record ••••${partner.panLast4}` : 'ABCDE1234F',
            })}
            <FormField label="TDS %" error={err('tds')}>
              <Input
                aria-label="TDS %"
                inputMode="decimal"
                disabled={!canSetTds}
                title={canSetTds ? undefined : 'Set by the finance team'}
                value={form.tds}
                onChange={(e) => set('tds', e.target.value)}
              />
            </FormField>
          </div>
          {(partner?.panLast4 || partner?.aadhaarLast4) && (
            <p className="text-caption text-foreground-muted">
              Leave PAN or Aadhaar empty to keep the one on record.
            </p>
          )}
        </FormSection>

        <FormSection
          title="Bank account"
          hint={
            partner?.bank
              ? `On record: account ••••${partner.bank.last4}. To change any bank detail, enter the full account number again.`
              : 'Where commission is paid. Stored encrypted; only the last four digits are shown.'
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {input('holder', 'Account holder', { maxLength: 150 })}
            {input('account', 'Account number', {
              inputMode: 'numeric',
              maxLength: 18,
              autoComplete: 'off',
            })}
            {input('ifsc', 'IFSC', { maxLength: 11 })}
            {input('bankName', 'Bank name', { maxLength: 100 })}
          </div>
        </FormSection>

        {serverError && (
          <div
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
          >
            {serverError.message}
            {serverError.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {serverError.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Drawer>
  )
}
