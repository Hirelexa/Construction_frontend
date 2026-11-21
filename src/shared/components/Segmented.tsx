import { cn } from '../utils/cn'

type SegmentedProps<T extends string> = {
  options: readonly { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  label?: string
  className?: string
}

/** Small pill toggle such as "Elevation | List" or "This month | Quarter". */
export default function Segmented<T extends string>({
  options,
  value,
  onChange,
  label = 'View',
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex rounded-full bg-neutral-soft p-[3px]', className)}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            'cursor-pointer rounded-full px-[13px] py-[5px] text-caption font-medium whitespace-nowrap transition-colors duration-150',
            o.id === value
              ? 'bg-surface text-foreground-ink shadow-[0_1px_3px_rgb(16_40_34/0.12)]'
              : 'text-foreground-muted hover:text-foreground-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
