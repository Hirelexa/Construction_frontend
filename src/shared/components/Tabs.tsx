import { cn } from '../utils/cn'
import Badge from './Badge'

export type TabItem = { id: string; label: string; count?: number }

type TabsProps = {
  items: readonly TabItem[]
  active: string
  onChange: (id: string) => void
  variant?: 'pill' | 'line'
  label?: string
}

/** Pill tabs (list pages) or underlined tabs (detail pages), with optional counts. */
export default function Tabs({
  items,
  active,
  onChange,
  variant = 'pill',
  label = 'Tabs',
}: TabsProps) {
  const pill = variant === 'pill'
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'flex gap-2',
        pill
          ? 'no-scroll -mx-4 overflow-x-auto px-4 pb-[2px] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0'
          : 'no-scroll overflow-x-auto overflow-y-hidden border-b border-line',
      )}
    >
      {items.map((t) => {
        const on = t.id === active
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={on}
            title={t.label}
            onClick={() => onChange(t.id)}
            className={cn(
              'inline-flex max-w-[200px] shrink-0 cursor-pointer items-center gap-2 text-button whitespace-nowrap transition-colors duration-150',
              pill
                ? cn(
                    'h-[34px] rounded-full border px-[14px]',
                    on
                      ? 'border-foreground-ink bg-foreground-ink font-medium text-white'
                      : 'border-line-button bg-surface text-foreground-body hover:border-foreground-off hover:text-foreground-ink',
                  )
                : cn(
                    'h-[40px] border-b-2 px-[12px]',
                    on
                      ? 'border-brand font-semibold text-brand'
                      : 'border-transparent text-foreground-muted hover:text-foreground-ink',
                  ),
            )}
          >
            <span className="truncate">{t.label}</span>
            {t.count !== undefined &&
              (pill ? (
                <span
                  className={cn(
                    'rounded-full px-[7px] py-[1px] text-tag tabular-nums',
                    on ? 'bg-white/15 text-white' : 'bg-neutral-soft text-foreground-muted',
                  )}
                >
                  {t.count}
                </span>
              ) : (
                <Badge tone={on ? 'dark' : 'neutral'}>{t.count}</Badge>
              ))}
          </button>
        )
      })}
    </div>
  )
}
