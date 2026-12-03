import type { SelectHTMLAttributes } from 'react'
import { cn } from '@shared/utils/cn'

export type SelectOption = { value: string; label: string }

type OptionFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  options: readonly SelectOption[]
  placeholder?: string
}

/** Label-value select matching shared Field input styling. */
export default function OptionField({
  options,
  placeholder,
  className,
  ...props
}: OptionFieldProps) {
  return (
    <select
      className={cn(
        'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-60',
        className,
      )}
      {...props}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  )
}
