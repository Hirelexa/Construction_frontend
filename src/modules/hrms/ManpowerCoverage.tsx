import { Card, EmptyState, Text } from '@shared/components'
import type { TradeCoverage } from './manpowerApi'

const BARS = [
  { key: 'planned', label: 'Planned', fill: 'bg-brand-dark' },
  { key: 'deployed', label: 'Deployed', fill: 'bg-brand' },
  { key: 'shortage', label: 'Shortage', fill: 'bg-danger' },
] as const

/**
 * HR-WFM-001: three bars per trade, Planned, Deployed and Shortage, on one scale shared by every
 * trade so the bars compare across rows. Each bar carries its label and number; the shortage is
 * never told by colour alone. The totals come from the server, which counts each worker once even
 * when plan lines overlap.
 */
export default function ManpowerCoverage({
  trades,
  emptyText,
}: {
  trades: readonly TradeCoverage[]
  emptyText: string
}) {
  if (trades.length === 0) {
    return <EmptyState title="No manpower plan for today" description={emptyText} />
  }
  const scale = Math.max(1, ...trades.flatMap((t) => [t.planned, t.deployed]))
  return (
    <Card>
      <ul className="flex flex-col gap-5" aria-label="Planned, deployed and shortage by trade">
        {trades.map((t) => (
          <li key={t.trade_id}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <Text variant="body" className="font-medium">
                {t.trade_name}
              </Text>
              <Text variant="caption" tone="muted">
                Present today {t.present}
              </Text>
            </div>
            <div className="flex flex-col gap-1.5">
              {BARS.map((bar) => {
                const value = t[bar.key]
                return (
                  <div
                    key={bar.key}
                    className="grid grid-cols-[72px_1fr_40px] items-center gap-3"
                    title={`${t.trade_name} · ${bar.label}: ${value}`}
                  >
                    <span className="text-caption text-foreground-body">{bar.label}</span>
                    <div
                      role="progressbar"
                      aria-label={`${t.trade_name} ${bar.label.toLowerCase()}`}
                      aria-valuenow={value}
                      aria-valuemin={0}
                      aria-valuemax={scale}
                      className="h-[8px] w-full overflow-hidden rounded-full bg-neutral-soft"
                    >
                      <div
                        className={`h-full rounded-full ${bar.fill}`}
                        style={{ width: `${(value / scale) * 100}%` }}
                      />
                    </div>
                    <span className="text-right text-caption font-medium text-foreground-ink">
                      {value}
                    </span>
                  </div>
                )
              })}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
