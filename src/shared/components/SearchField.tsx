import type { InputHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

type SearchFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'readOnly'>

export default function SearchField({ placeholder, className, ...props }: SearchFieldProps) {
  return (
    <input
      readOnly
      placeholder={placeholder}
      className={cn(
        'w-[260px] h-[42px] bg-surface border border-line-input rounded-control px-[16px]',
        'text-input text-foreground-ink placeholder:text-foreground-muted outline-none',
        className,
      )}
      {...props}
    />
  )
}
