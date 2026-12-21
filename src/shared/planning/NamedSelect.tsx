import { cn } from '../utils/cn'

export type NamedOption = { id: string; label: string }

const control =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60'

/** A select that shows names and submits IDs (the shared Select lists plain strings). */
export default function NamedSelect({
  options,
  value,
  onChange,
  placeholder,
  label,
  disabled,
  className,
}: {
  options: readonly NamedOption[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
  label?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <select
      aria-label={label}
      className={cn(control, className)}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
