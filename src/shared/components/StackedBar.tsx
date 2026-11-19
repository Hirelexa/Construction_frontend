import { cn } from '../utils/cn'

export type StackSegment = { value: number; className: string; label?: string }

/** Horizontal stacked bar; segment widths are proportional to `value`. */
export default function StackedBar({
  segments,
  total,
  className,
}: {
  segments: readonly StackSegment[]
  total?: number
  className?: string
}) {
  const sum = total ?? segments.reduce((s, x) => s + x.value, 0)
  return (
    <div
      className={cn(
        'flex h-[14px] w-full overflow-hidden rounded-[4px] bg-neutral-soft',
        className,
      )}
    >
      {segments.map((s, i) => (
        <div
          key={`${s.label ?? ''}${i}`}
          title={s.label}
          className={s.className}
          style={{ width: `${sum ? (s.value / sum) * 100 : 0}%` }}
        />
      ))}
    </div>
  )
}
