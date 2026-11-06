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
        'flex gap-[6px]',
        pill ? 'flex-wrap' : 'thin-scroll overflow-x-auto border-b border-line',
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
              'inline-flex max-w-[180px] shrink-0 items-center gap-2 text-button',
              pill
                ? cn(
                    'h-[26px] rounded-full border px-[10px] !text-[12px]',
                    on
                      ? 'border-brand-dark bg-brand-dark text-white'
                      : 'border-line-button bg-surface text-foreground-ink',
                  )
                : cn(
                    'h-[40px] border-b-2 px-[12px]',
                    on
                      ? 'border-brand-dark text-foreground-ink'
                      : 'border-transparent text-foreground-muted',
                  ),
            )}
          >
            <span className="truncate">{t.label}</span>
            {t.count !== undefined && (
              <Badge tone={on && !pill ? 'dark' : on ? 'onDark' : 'neutral'}>{t.count}</Badge>
            )}
          </button>
        )
      })}
    </div>
  )
}
