import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { cn } from '../utils/cn'

const control =
  'w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink outline-none placeholder:text-foreground-off focus:border-brand-dark focus:ring-2 focus:ring-brand-dark disabled:opacity-50'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, 'h-[32px]', className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(control, 'min-h-[88px] py-[8px]', className)} {...props} />
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  options: readonly string[]
  placeholder?: string
}

export function Select({ options, placeholder, className, ...props }: SelectProps) {
  return (
    <select className={cn(control, 'h-[32px]', className)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  )
}

type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label?: ReactNode }

export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label
      className={cn('inline-flex items-center gap-2 text-body text-foreground-body', className)}
    >
      <input type="checkbox" className="h-4 w-4 accent-brand" {...props} />
      {label}
    </label>
  )
}

type FormFieldProps = { label: string; required?: boolean; error?: string; children: ReactNode }

/** Label + control + inline error. */
export function FormField({ label, required, error, children }: FormFieldProps) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-label text-foreground-muted">
        {label}
        {required && <span className="text-danger"> *</span>}
      </span>
      {children}
      {error && <span className="text-caption text-danger">{error}</span>}
    </label>
  )
}
