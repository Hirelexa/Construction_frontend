import { errorMessage } from '@shared/api/client'
import type { ScoreFactor } from '@shared/api/scoring'
import { cn } from '@shared/utils/cn'
import type { ScoreState } from './useLeadScore'

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

/** Each factor that applied, with its points; they add up to the score. */
export function BreakdownList({
  breakdown,
  className,
}: {
  breakdown: readonly ScoreFactor[]
  className?: string
}) {
  if (breakdown.length === 0)
    return <p className="text-caption text-foreground-muted">No factor applies yet.</p>
  return (
    <ul aria-label="Why this score" className={cn('flex flex-col gap-1', className)}>
      {breakdown.map((f) => (
        <li key={f.factor} className="flex items-baseline justify-between gap-3 text-body">
          <span className="text-foreground-body">{f.label}</span>
          <span
            className={cn(
              'tabular-nums font-medium',
              f.points > 0
                ? 'text-success'
                : f.points < 0
                  ? 'text-danger'
                  : 'text-foreground-muted',
            )}
          >
            {signed(f.points)}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** The breakdown, or why it is not shown. */
export function ScoreReasons({ state }: { state: ScoreState }) {
  if (state.loading)
    return (
      <p role="status" className="text-caption text-foreground-muted">
        Loading…
      </p>
    )
  if (state.error) return <p className="text-caption text-danger">{errorMessage(state.error)}</p>
  if (!state.data)
    return <p className="text-caption text-foreground-muted">No breakdown for this lead.</p>
  return <BreakdownList breakdown={state.data.breakdown} />
}
