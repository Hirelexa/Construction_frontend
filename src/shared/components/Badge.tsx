import type { HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const tones = {
  neutral: 'bg-neutral-soft text-foreground-body',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  dark: 'bg-brand-dark text-white',
  onDark: 'bg-white text-foreground-ink',
  outline: 'border border-line-input bg-surface text-foreground-body',
  // Exact reference chips (spec section 0A)
  notContacted: 'bg-[#FEF9C3] text-[#854D0E]',
  purple: 'bg-[#F3E8FF] text-[#6B21A8]',
  teal: 'bg-[#CCFBF1] text-[#115E59]',
  lost: 'bg-[#FEF2F2] text-[#DC2626]',
  junk: 'bg-[#FEE2E2] text-[#991B1B]',
  amber: 'bg-[#FEF3C7] text-[#92400E]',
  won: 'bg-[#DCFCE7] text-[#166534]',
  cold: 'border border-[#A5F3FC] bg-[#ECFEFF] text-[#0E7490]',
  warm: 'border border-[#FED7AA] bg-[#FFF7ED] text-[#C2410C]',
  hot: 'border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
  hold: 'border border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]',
  bookedOutline: 'border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]',
  approved: 'bg-[#4B5563] text-white',
  cancelled: 'bg-[#FEE2E2] text-[#B91C1C]',
}

export type BadgeTone = keyof typeof tones

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }

/** Small pill used for statuses, labels, ratings and counts. */
export default function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-[6px] px-[8px] h-[20px] text-tag',
        tones[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
