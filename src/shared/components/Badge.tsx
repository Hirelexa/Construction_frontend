import type { HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const tones = {
  neutral: 'bg-neutral-soft text-foreground-body',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  dark: 'bg-sidebar text-white',
  outline: 'border border-line-input bg-surface text-foreground-body',
}

export type BadgeTone = keyof typeof tones

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }

/** Small pill used for statuses, labels, ratings and counts. */
export default function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-[8px] py-[2px] text-tag',
        tones[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
