import type { InputHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'readOnly'>

export default function SearchField({ placeholder, className, ...props }: SearchFieldProps) {
  return (
    <input
      readOnly
      placeholder={placeholder}
      className={cn(
        'h-[42px] w-full rounded-control border border-line-input bg-surface px-[16px] sm:w-[260px]',
        'text-input text-foreground-ink placeholder:text-foreground-muted outline-none',
        className,
      )}
      {...props}
    />
  )
}
