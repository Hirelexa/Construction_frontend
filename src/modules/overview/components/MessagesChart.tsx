import { Card, ChartTooltip, Text, useChartHover } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { ActivityBar } from '../data'

/** "Thursday, 3 Dec" from a local `YYYY-MM-DD` key. */
function dayName(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  })
}

// Half the tooltip's minimum width, so it stays inside the card at the first and last bar.
const TIP_HALF = 96

export default function MessagesChart({
  bars,
  hasData,
}: {
  bars: readonly ActivityBar[]
  hasData: boolean
}) {
  const { ref, hover, bind, clear } = useChartHover<number>(TIP_HALF)
  const total = bars.reduce((sum, bar) => sum + bar.count, 0)
  const tipBar = hover ? bars[hover.item] : undefined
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
      <div ref={ref} className="relative" onMouseLeave={clear}>
        <div className="mt-[14px] flex h-[112px] items-end gap-[11px]">
          {bars.map((bar, i) => (
            // The whole column answers to the pointer, so a one-event or empty day is as easy to
            // read as a tall one.
            <div
              key={bar.dateKey}
              {...bind(i)}
              className="flex h-full flex-1 cursor-default flex-col items-center justify-end"
            >
              <div
                style={{ height: bar.height }}
                className={cn(
                  'w-full rounded-[3px] transition-opacity',
                  bar.count === 0
                    ? 'bg-line'
                    : i === bars.length - 1
                      ? 'bg-brand-dark'
                      : 'bg-brand-light',
                  hover && hover.item !== i && 'opacity-60',
                )}
              />
            </div>
          ))}
        </div>
        {hover && tipBar && (
          <ChartTooltip
            x={hover.x}
            y={hover.y}
            title={dayName(tipBar.dateKey)}
            rows={[['Audit events', tipBar.count.toLocaleString('en-IN')]]}
          />
        )}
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
