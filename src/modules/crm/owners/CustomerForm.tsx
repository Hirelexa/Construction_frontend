import { useState } from 'react'
import { Badge, Button, Checkbox, FormField, Input, useToast } from '@shared/components'
import { ApiError } from '@shared/api/client'
import {
  createCustomer,
  errorMessage,
  newIdempotencyKey,
  panOwner,
  possibleMatches,
  updateCustomer,
  type Customer,
  type CustomerInput,
  type PanOwner,
  type PossibleMatch,
} from './api'
import { OptionSelect } from './controls'
import { KYC_LABEL, KYC_TONE, RELATION_LABEL } from './labels'

type Mode = { kind: 'create' } | { kind: 'edit'; customer: Customer }

type Props = {
  mode: Mode
  onCancel: () => void
  onSaved: (customer: Customer) => void
  /** Open an existing customer instead (a possible duplicate, or the owner of the same PAN). */
  onPick?: (customerId: string) => void
}

const FIELDS = [
  ['salutation', 'Salutation', 'text'],
  ['full_name', 'Full name', 'text'],
  ['relation_type', 'Relation', 'relation'],
  ['relative_name', 'Relative’s name', 'text'],
  ['occupation', 'Occupation', 'text'],
  ['phone', 'Phone', 'tel'],
  ['email', 'Email', 'email'],
  ['alternate_phone', 'Alternate phone', 'tel'],
  ['date_of_birth', 'Date of birth', 'date'],
  ['pan', 'PAN', 'text'],
  ['aadhaar_last4', 'Aadhaar (last 4 digits)', 'text'],
  ['address_line', 'Address', 'text'],
  ['landmark', 'Landmark', 'text'],
  ['city', 'City', 'text'],
  ['state', 'State', 'text'],
  ['postal_code', 'Postal code', 'text'],
] as const

type Key = (typeof FIELDS)[number][0]
type Values = Record<Key, string>

const initial = (c?: Customer): Values => ({
  salutation: c?.salutation ?? '',
  full_name: c?.full_name ?? '',
  relation_type: c?.relation_type ?? '',
  relative_name: c?.relative_name ?? '',
  occupation: c?.occupation ?? '',
  phone: c?.phone ?? '',
  email: c?.email ?? '',
  alternate_phone: c?.alternate_phone ?? '',
  date_of_birth: c?.date_of_birth ?? '',
  // The full PAN is never sent to the browser: leave it empty to keep the one on file.
  pan: '',
  aadhaar_last4: c?.aadhaar_last4 ?? '',
  address_line: c?.address_line ?? '',
  landmark: c?.landmark ?? '',
  city: c?.city ?? '',
  state: c?.state ?? '',
  postal_code: c?.postal_code ?? '',
})

/** Add an owner, or edit one. The server checks every rule; this form shows what it says. */
export default function CustomerForm({ mode, onCancel, onSaved, onPick }: Props) {
  const toast = useToast()
  const existing = mode.kind === 'edit' ? mode.customer : undefined
  const [values, setValues] = useState<Values>(() => initial(existing))
  const [nri, setNri] = useState(existing?.is_nri ?? false)
  // One key per version of the form: a retry of the same request returns the first result.
  const [key, setKey] = useState(newIdempotencyKey)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string[]>([])
  const [matches, setMatches] = useState<PossibleMatch[]>([])
  const [samePan, setSamePan] = useState<PanOwner | null>(null)

  const set = (k: Key, v: string) => {
    setValues((prev) => ({ ...prev, [k]: v }))
    setKey(newIdempotencyKey())
    setMatches([])
    setSamePan(null)
  }

  const input = (): CustomerInput => {
    const before = initial(existing)
    const out: Record<string, string | boolean | null> = {}
    for (const [k] of FIELDS) {
      const value = k === 'pan' ? values.pan.trim().toUpperCase() : values[k].trim()
      if (k === 'pan' && !value) continue // keep the PAN on file
      if (existing && value === before[k]) continue
      if (!existing && !value) continue
      out[k] = value === '' ? null : value
    }
    if (!existing || nri !== existing.is_nri) out.is_nri = nri
    return out as CustomerInput
  }

  const fail = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'possible_duplicates') {
      setMatches(possibleMatches(e))
      setError([e.message])
    } else if (e instanceof ApiError && e.code === 'duplicate_pan') {
      setSamePan(panOwner(e))
      setError([e.message])
    } else if (e instanceof ApiError) {
      setError([e.message, ...e.details])
    } else {
      setError([errorMessage(e)])
    }
  }

  const save = async (allowDuplicates = false) => {
    if (!values.full_name.trim()) return setError(['Enter the full name.'])
    setBusy(true)
    setError([])
    setMatches([])
    setSamePan(null)
    try {
      const body = input()
      const saved = existing
        ? await updateCustomer(existing.id, body, existing.version)
        : await createCustomer(
            { ...body, full_name: values.full_name.trim() },
            key,
            allowDuplicates,
          )
      toast(existing ? 'Owner saved' : `${saved.full_name} added`)
      onSaved(saved)
    } catch (e) {
      fail(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label, type]) => (
          <div key={k} className={k === 'address_line' ? 'sm:col-span-2' : undefined}>
            <FormField label={label} required={k === 'full_name'}>
              {type === 'relation' ? (
                <OptionSelect
                  label={label}
                  value={values[k]}
                  onChange={(v) => set(k, v)}
                  options={[
                    { id: '', label: '—' },
                    ...Object.entries(RELATION_LABEL).map(([id, text]) => ({ id, label: text })),
                  ]}
                />
              ) : (
                <Input
                  type={type}
                  value={values[k]}
                  maxLength={
                    k === 'pan'
                      ? 10
                      : k === 'aadhaar_last4'
                        ? 4
                        : k === 'salutation'
                          ? 10
                          : undefined
                  }
                  placeholder={
                    k === 'pan' && existing?.pan_last4
                      ? `••••••${existing.pan_last4} · type a new PAN to change it`
                      : undefined
                  }
                  onChange={(e) => set(k, e.target.value)}
                />
              )}
            </FormField>
          </div>
        ))}
      </div>
      <Checkbox
        label="Non-resident Indian (NRI)"
        checked={nri}
        onChange={(e) => {
          setNri(e.target.checked)
          setKey(newIdempotencyKey())
        }}
      />
      <p className="text-caption text-foreground-muted">
        Give a phone number or an email. The PAN is stored encrypted and shown masked.
        {existing?.kyc_status === 'verified' &&
          ' Changing the name, PAN or date of birth sends a verified owner back to KYC review.'}
      </p>

      {error.length > 0 && (
        <div
          role="alert"
          className="rounded-control border border-danger-soft bg-danger-soft/40 p-3"
        >
          {error.map((line) => (
            <p key={line} className="text-caption text-danger">
              {line}
            </p>
          ))}
          {matches.length > 0 && (
            <ul className="mt-2 flex flex-col gap-2" aria-label="Possible duplicates">
              {matches.map((m) => (
                <li
                  key={m.customer_id}
                  className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-body font-semibold">{m.full_name}</div>
                    <div className="text-caption text-foreground-muted">
                      {[m.phone, m.email].filter(Boolean).join(' · ')} · same{' '}
                      {m.matched_on.join(' and ')}
                    </div>
                  </div>
                  <Badge tone={KYC_TONE[m.kyc_status]}>{KYC_LABEL[m.kyc_status]}</Badge>
                  {onPick && (
                    <Button className="h-[30px] px-3" onClick={() => onPick(m.customer_id)}>
                      Use this owner
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {matches.length > 0 && (
            <Button className="mt-2" disabled={busy} onClick={() => void save(true)}>
              Add as a new owner anyway
            </Button>
          )}
          {samePan && onPick && (
            <Button className="mt-2" onClick={() => onPick(samePan.customer_id)}>
              Open {samePan.full_name}
              {samePan.pan_last4 ? ` (PAN ••••${samePan.pan_last4})` : ''}
            </Button>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {existing ? 'Save owner' : 'Add owner'}
        </Button>
      </div>
    </div>
  )
}
