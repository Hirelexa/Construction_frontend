import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { cn } from '../utils/cn'

const control =
  'w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-foreground-off hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15 disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-60'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, 'h-[38px]', className)} {...props} />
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
    <select className={cn(control, 'h-[38px]', className)} {...props}>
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
      <input
        type="checkbox"
        className="h-4 w-4 cursor-pointer rounded accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand/40"
        {...props}
      />
      {label}
    </label>
  )
}

type FormFieldProps = { label: string; required?: boolean; error?: string; children: ReactNode }

/** Label + control + inline error. */
export function FormField({ label, required, error, children }: FormFieldProps) {
  return (
    <label className="flex flex-col gap-[6px]">
      <span className="text-label font-medium text-foreground-body">
        {label}
        {required && <span className="text-danger"> *</span>}
      </span>
      {children}
      {error && (
        <span role="alert" className="flex items-center gap-1 text-caption text-danger">
          <span
            aria-hidden="true"
            className="inline-block h-[5px] w-[5px] rounded-full bg-danger"
          />
          {error}
        </span>
      )}
    </label>
  )
}
