import type { ReactNode } from 'react'
import { Card, EmptyState } from '@shared/components'
import { cn } from '@shared/utils/cn'

export type Option = { id: string; label: string }

type OptionSelectProps = {
  label: string
  value: string
  options: readonly Option[]
  onChange: (id: string) => void
  className?: string
  disabled?: boolean
}

/** A select whose values are ids (the shared `Select` uses the label as the value). */
export function OptionSelect({
  label,
  value,
  options,
  onChange,
  className,
  disabled,
}: OptionSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink outline-none focus:border-brand disabled:opacity-50',
        className,
      )}
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

/** The loading line every Owners panel shows while it waits for the server. */
export function Loading({ children }: { children: ReactNode }) {
  return (
    <Card>
      <p role="status" className="text-body text-foreground-muted">
        {children}
      </p>
    </Card>
  )
}

export function LoadError({ title, message }: { title: string; message: string }) {
  return <EmptyState title={title} description={message} />
}

/** Label and value in a details grid. */
export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="break-words text-subheading">{value === '' || value == null ? '—' : value}</dd>
    </div>
  )
}
