import { cn } from '@shared/utils/cn'

/** A grey placeholder shape that pulses while the real content loads. */
export default function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('block animate-pulse rounded-control bg-neutral-soft', className)}
    />
  )
}
