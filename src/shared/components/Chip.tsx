import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../utils/cn'

type ChipProps = ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }

/** Rounded filter chip (All / Open / Overdue, KYC pending, Tower A...). */
export default function Chip({ active, className, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-[30px] cursor-pointer items-center rounded-full border px-[12px] text-caption font-medium whitespace-nowrap transition-colors duration-150',
        active
          ? 'border-brand bg-pale text-brand'
          : 'border-line-input bg-surface text-foreground-body hover:border-brand-light hover:bg-hover',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
