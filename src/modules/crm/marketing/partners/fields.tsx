import { useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { Badge } from '@shared/components'
import type { Person } from './api'

const control =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink outline-none focus:border-brand disabled:opacity-50'

/** A person picker whose value is the person's id, so two people with one name stay apart. */
export function PersonSelect({
  people,
  value,
  onChange,
  label,
  emptyLabel,
  disabled,
}: {
  people: readonly Person[]
  /** A person's id, '' for "nothing chosen yet", or 'none' for the empty choice. */
  value: string
  onChange: (value: string) => void
  label: string
  /** When set, offers an explicit "nobody" choice with the value 'none'. */
  emptyLabel?: string
  disabled?: boolean
}) {
  return (
    <select
      aria-label={label}
      className={control}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Choose a person</option>
      {emptyLabel && <option value="none">{emptyLabel}</option>}
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  )
}

/** Labels as removable pills; Enter or a comma adds what was typed. */
export function LabelsInput({
  value,
  onChange,
  suggestions,
}: {
  value: string[]
  onChange: (next: string[]) => void
  suggestions: readonly string[]
}) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const next = draft.replace(/,/g, '').trim().slice(0, 40)
    if (next && !value.includes(next) && value.length < 20) onChange([...value, next])
    setDraft('')
  }
  return (
    <div className="flex min-h-[38px] flex-wrap items-center gap-1 rounded-control border border-line-input bg-surface px-2 py-1 focus-within:border-brand">
      {value.map((l) => (
        <Badge key={l} tone="info">
          {l}
          <button
            type="button"
            aria-label={`Remove label ${l}`}
            onClick={() => onChange(value.filter((x) => x !== l))}
          >
            <X size={11} />
          </button>
        </Badge>
      ))}
      <input
        aria-label="Add a label"
        list="partner-form-labels"
        placeholder={value.length ? '' : 'Type a label and press Enter'}
        className="min-w-[120px] flex-1 bg-transparent text-input outline-none"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault()
            add()
          } else if (e.key === 'Backspace' && !draft && value.length) {
            onChange(value.slice(0, -1))
          }
        }}
      />
      <datalist id="partner-form-labels">
        {suggestions
          .filter((s) => !value.includes(s))
          .map((s) => (
            <option key={s} value={s} />
          ))}
      </datalist>
    </div>
  )
}

/** A read-only label and value, as on the owner profile. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-caption text-foreground-muted">{label}</div>
      <div className="break-words text-subheading">{children || '—'}</div>
    </div>
  )
}

/** A titled group of fields inside a form. */
export function FormSection({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-eyebrow uppercase text-foreground-muted">{title}</h3>
        {hint && <p className="text-caption text-foreground-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}
