import { cn } from '../utils/cn'

type ProgressBarProps = {
  value: number
  tone?: 'brand' | 'mint' | 'navy'
  className?: string
  label?: string
}

const tones = { brand: 'bg-brand', mint: 'bg-mint', navy: 'bg-brand-dark' }

/** Thin rounded progress bar; `value` is a percentage (0-100). */
export default function ProgressBar({ value, tone = 'brand', className, label }: ProgressBarProps) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('h-[8px] w-full overflow-hidden rounded-full bg-neutral-soft', className)}
    >
      <div className={cn('h-full rounded-full', tones[tone])} style={{ width: `${v}%` }} />
    </div>
  )
}
