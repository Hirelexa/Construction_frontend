import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Card, Checkbox, Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  editPermission,
  lookups,
  useAccess,
  useP5Query,
  useRecord,
  Workspace,
  type DocKind,
  type LookupKind,
  type ScreenId,
} from '../core'

/**
 * Specialist A's local form kit (P02–P09): decimal and fraction inputs that keep the typed text, read-only fact grids, option
 * checklists and the record route frame. Nothing here computes a financial total.
 */

/** Statuses in which a preparer may still revise a record. */
export const EDITABLE = new Set(['draft', 'returned'])

/** The person holds the family's prepare grant (x-permission of create). */
export function useCanPrepare(kind: DocKind): boolean {
  const { can } = useAccess()
  return can(editPermission(kind))
}

/**
 * Pad a typed decimal to exactly `places` fraction digits ("12" → "12.000"), only when it is a plain nonnegative decimal that
 * fits; anything else is kept as typed so the server's message names it. Never passes through a float.
 */
export function padDecimal(s: string, places: number): string {
  const t = s.trim()
  if (!/^\d+(\.\d*)?$/.test(t)) return s
  const [w, f = ''] = t.split('.')
  if (f.length > places) return t
  return places ? `${w}.${f.padEnd(places, '0')}` : w
}

/** Exact sum of quantities (three places) for guidance; null when any entry is not a plain decimal. */
export function sumQty(values: readonly string[]): string | null {
  let total = 0n
  for (const v of values) {
    const t = v.trim()
    if (!/^\d+(\.\d{0,3})?$/.test(t)) return null
    const [w, f = ''] = t.split('.')
    total += BigInt(w) * 1000n + BigInt(f.padEnd(3, '0') || '0')
  }
  return `${total / 1000n}.${String(total % 1000n).padStart(3, '0')}`
}

/** A fraction such as "0.10" as "10%", exactly; null when it is not a fraction the contract accepts. */
export function asPercent(fraction: string): string | null {
  const t = fraction.trim()
  if (!/^(0|1)(\.\d{1,8})?$/.test(t)) return null
  const [w, f = ''] = t.split('.')
  const ff = f.padEnd(2, '0')
  const whole = BigInt(`${w}${ff.slice(0, 2)}`)
  const rest = ff.slice(2).replace(/0+$/, '')
  return `${whole}${rest ? `.${rest}` : ''}%`
}

/** A decimal text field: the text is kept as typed and padded to the contract's places when the field is left. */
export function DecimalInput({
  value,
  onChange,
  places,
  label,
  invalid,
  disabled,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  places: number
  label?: string
  invalid?: boolean
  disabled?: boolean
  placeholder?: string
}) {
  return (
    <Input
      inputMode="decimal"
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      placeholder={placeholder ?? (places ? `0.${'0'.repeat(places)}` : '0')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => {
        const p = padDecimal(e.target.value, places)
        if (p !== e.target.value) onChange(p)
      }}
    />
  )
}

/** A fraction field (0 to 1), with the equivalent percentage beside it. */
export function FractionInput({
  value,
  onChange,
  label,
  invalid,
  disabled,
}: {
  value: string
  onChange: (v: string) => void
  label?: string
  invalid?: boolean
  disabled?: boolean
}) {
  const pct = asPercent(value)
  return (
    <div className="flex items-center gap-2">
      <Input
        inputMode="decimal"
        aria-label={label}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        placeholder="0.10"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="w-[72px] shrink-0 text-caption text-foreground-muted" aria-live="polite">
        {pct ?? (value ? 'Not a fraction' : '')}
      </span>
    </div>
  )
}

/** A whole-number field; an empty or invalid entry is sent as such and named by the server. */
export function IntInput({
  value,
  onChange,
  min = 0,
  label,
  invalid,
  disabled,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  label?: string
  invalid?: boolean
  disabled?: boolean
}) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      step={1}
      min={min}
      aria-label={label}
      aria-invalid={invalid || undefined}
      disabled={disabled}
      value={Number.isFinite(value) ? String(value) : ''}
      onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Math.trunc(Number(e.target.value)))}
    />
  )
}

/** Read-only label/value pairs. */
export function Facts({ items }: { items: readonly (readonly [string, ReactNode] | false | null | undefined)[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {items.filter(Boolean).map((it) => {
        const [k, v] = it as readonly [string, ReactNode]
        return (
          <div key={k} className="min-w-0">
            <dt className="text-caption text-foreground-muted">{k}</dt>
            <dd className="break-words text-body text-foreground-ink">{v ?? '—'}</dd>
          </div>
        )
      })}
    </dl>
  )
}

export function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </Card>
  )
}

/** A unit price (four places) in INR with Indian grouping, exactly as sent; money helpers round to paise, so they are not used. */
export function unitRate(v: string | null | undefined): string {
  if (v === null || v === undefined || v === '') return '—'
  if (!/^-?\d+(\.\d+)?$/.test(v)) return v
  const neg = v.startsWith('-')
  const [w, f] = (neg ? v.slice(1) : v).split('.')
  return `${neg ? '−' : ''}₹${new Intl.NumberFormat('en-IN').format(BigInt(w))}${f ? `.${f}` : ''}`
}

export const yesNo =(b: boolean | undefined) => (b === undefined ? '—' : b ? 'Yes' : 'No')

/** Several ids from one lookup kind as checkboxes, searchable on the server. Only active options can be newly picked. */
export function OptionChecklist({
  kind,
  values,
  onChange,
  legend,
  error,
  disabled,
}: {
  kind: LookupKind
  values: readonly string[]
  onChange: (ids: string[]) => void
  legend: string
  error?: string
  disabled?: boolean
}) {
  const { projectId } = useAccess()
  const [search, setSearch] = useState('')
  const q = useP5Query(`opt:${projectId}:${kind}::${search}`, (signal) =>
    lookups.list(projectId, { kind, search: search || undefined, limit: 100 }, { signal }),
  )
  const items = q.data?.items ?? []
  const shown = items.filter((o) => o.active || values.includes(o.id))
  const known = new Set(items.map((o) => o.id))
  const toggle = (id: string, on: boolean) => onChange(on ? [...values, id] : values.filter((v) => v !== id))
  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <legend className="mb-1 text-label font-medium text-foreground-body">
        {legend} <span className="text-caption text-foreground-muted">({values.length} chosen)</span>
      </legend>
      <Input aria-label={`Search ${legend.toLowerCase()}`} placeholder="Type to search" value={search} onChange={(e) => setSearch(e.target.value)} />
      {q.status === 'unavailable' || q.status === 'denied' || q.status === 'error' ? (
        <p className="text-caption text-foreground-muted">Options are not available.</p>
      ) : (
        <ul className="thin-scroll flex max-h-[220px] flex-col gap-1 overflow-y-auto rounded-control border border-line px-3 py-2">
          {shown.length === 0 && <li className="text-caption text-foreground-muted">{q.status === 'loading' ? 'Loading…' : 'No options'}</li>}
          {shown.map((o) => (
            <li key={o.id}>
              <Checkbox
                checked={values.includes(o.id)}
                onChange={(e) => toggle(o.id, e.target.checked)}
                label={`${o.label}${o.code && o.code !== o.label ? ` (${o.code})` : ''}${o.active ? '' : ' — inactive'}`}
              />
            </li>
          ))}
          {values
            .filter((v) => !known.has(v) && !search)
            .map((v) => (
              <li key={v}>
                <Checkbox checked onChange={() => toggle(v, false)} label="A chosen option not listed for your role" />
              </li>
            ))}
        </ul>
      )}
      {error && (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      )}
    </fieldset>
  )
}

/** A selector over one lookup kind that keeps the option's code (for contract fields that carry a code, such as unit or tax code). */
export function CodeSelect({
  kind,
  value,
  onChange,
  placeholder = 'Choose…',
  label,
  disabled,
}: {
  kind: LookupKind
  value: string
  onChange: (code: string) => void
  placeholder?: string
  label?: string
  disabled?: boolean
}) {
  const { projectId } = useAccess()
  const q = useP5Query(`opt:${projectId}:${kind}::`, (signal) => lookups.list(projectId, { kind, limit: 100 }, { signal }))
  const items = q.data?.items ?? []
  const options = items
    .filter((o) => o.active || o.code === value)
    .map((o) => ({ id: o.code, label: `${o.label}${o.code !== o.label ? ` (${o.code})` : ''}${o.active ? '' : ' — inactive'}` }))
  if (value && !options.some((o) => o.id === value)) options.unshift({ id: value, label: value })
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error'
  return (
    <NamedSelect
      label={label}
      options={options}
      value={value}
      onChange={onChange}
      disabled={disabled || unavailable}
      placeholder={unavailable ? 'Options are not available' : placeholder}
    />
  )
}

/** The frame of a record route (`:id`): the workspace with the record's reference in the breadcrumb and title. */
export function RecordRoute<K extends DocKind>({
  screenId,
  kind,
  render,
}: {
  screenId: ScreenId
  kind: K
  render: (id: string) => ReactNode
}) {
  const { id } = useParams()
  const q = useRecord(kind, id)
  return (
    <Workspace id={screenId} record={q.data?.reference ?? 'Record'} chips={q.data ? [`Version ${q.data.version}`] : undefined}>
      {id ? render(id) : null}
    </Workspace>
  )
}

/** A local datetime-local value ("YYYY-MM-DDTHH:mm") for an ISO timestamp, in the browser's zone. */
export function toLocalInput(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (v: string): string => {
  if (!v) return ''
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString()
}
