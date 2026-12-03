import { Card, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { ActivityBar } from '../data'

export default function MessagesChart({
  bars,
  hasData,
}: {
  bars: readonly ActivityBar[]
  hasData: boolean
}) {
  const total = bars.reduce((sum, bar) => sum + bar.count, 0)
  return (
    <Card>
      <div className="flex items-baseline justify-between gap-2">
        <Text as="h3" variant="subheading" className="leading-[21px]">
          Audit activity, last 7 days
        </Text>
        <Text variant="caption" tone="muted">
          {hasData ? `${total} events` : 'Audit access required'}
        </Text>
      </div>
      <div className="flex items-end gap-[11px] h-[112px] mt-[14px]">
        {bars.map((bar, i) => (
          <div key={bar.dateKey} className="flex flex-1 flex-col items-center gap-1">
            <div
              title={`${bar.dateKey}: ${bar.count} events`}
              style={{ height: bar.height }}
              className={cn(
                'w-full rounded-[3px]',
                bar.count === 0
                  ? 'bg-line'
                  : i === bars.length - 1
                    ? 'bg-brand-dark'
                    : 'bg-brand-light',
              )}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-[11px]">
        {bars.map((bar) => (
          <span
            key={bar.dateKey}
            className="flex-1 text-center text-tag font-normal text-foreground-muted"
          >
            {bar.label}
          </span>
        ))}
      </div>
    </Card>
  )
}
