import { Badge, Card, EmptyState, ProgressBar, Text } from '@shared/components'
import type { CoverageLine } from './manpowerApi'

type TradeTotals = {
  trade: string
  planned: number
  deployed: number
  present: number
  shortage: number
}

/** Sums the plan lines of each trade, in the order trades first appear. */
function byTrade(lines: readonly CoverageLine[]): TradeTotals[] {
  const totals = new Map<string, TradeTotals>()
  for (const line of lines) {
    const row = totals.get(line.trade_id) ?? {
      trade: line.trade_name,
      planned: 0,
      deployed: 0,
      present: 0,
      shortage: 0,
    }
    row.planned += line.required_count
    row.deployed += line.deployed
    row.present += line.present
    row.shortage += line.shortage
    totals.set(line.trade_id, row)
  }
  return [...totals.values()]
}

/**
 * Planned against deployed headcount, one meter per trade. The bar fills with the workers deployed
 * out of those planned; a shortage is written out next to it, never shown by colour alone.
 */
export default function ManpowerCoverage({
  lines,
  emptyText,
}: {
  lines: readonly CoverageLine[]
  emptyText: string
}) {
  const trades = byTrade(lines)
  if (trades.length === 0) {
    return <EmptyState title="No manpower plan for today" description={emptyText} />
  }
  return (
    <Card>
      <ul className="flex flex-col gap-4" aria-label="Planned, deployed and shortage by trade">
        {trades.map((t) => {
          const share = t.planned ? (t.deployed / t.planned) * 100 : 0
          return (
            <li key={t.trade} title={`${t.trade}: ${t.deployed} of ${t.planned} deployed`}>
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                <Text variant="body" className="font-medium">
                  {t.trade}
                </Text>
                <div className="flex items-center gap-3 text-caption text-foreground-body">
                  <span>Planned {t.planned}</span>
                  <span>Deployed {t.deployed}</span>
                  <span>Present {t.present}</span>
                  {t.shortage > 0 ? (
                    <Badge tone="danger">Short by {t.shortage}</Badge>
                  ) : (
                    <Badge tone="success">Fully deployed</Badge>
                  )}
                </div>
              </div>
              <ProgressBar value={share} label={`${t.trade} deployed against planned`} />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
