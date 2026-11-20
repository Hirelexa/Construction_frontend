import type { HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

const tones = {
  neutral: 'bg-neutral-soft text-foreground-body ring-1 ring-inset ring-foreground-muted/10',
  success: 'bg-success-soft text-success ring-1 ring-inset ring-success/15',
  warning: 'bg-warning-soft text-warning ring-1 ring-inset ring-warning/15',
  danger: 'bg-danger-soft text-danger ring-1 ring-inset ring-danger/15',
  info: 'bg-info-soft text-info ring-1 ring-inset ring-info/15',
  dark: 'bg-brand text-white',
  outline: 'bg-surface text-foreground-body ring-1 ring-inset ring-line-input',
}

export type BadgeTone = keyof typeof tones

type BadgeProps = HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }

/** Small pill used for statuses, labels, ratings and counts. */
export default function Badge({ tone = 'neutral', className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-[8px] py-[2px] text-tag leading-[16px] tabular-nums',
        tones[tone],
        className,
      )}
      {...props}
    >
      {children}
    </span>
  )
}
