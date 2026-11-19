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
        'rounded-full border px-[12px] py-[5px] text-caption font-medium',
        active
          ? 'border-brand bg-pale text-brand'
          : 'border-line-input bg-surface text-foreground-body hover:bg-hover',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
