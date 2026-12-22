import { toPaise } from '@shared/api/planning'
import { compactInr } from './money'

export type Series = { name: string; color: string; values: (string | null)[] }

/**
 * A grouped bar chart over periods. A missing value (null) is drawn as nothing and listed as
 * unavailable, never as zero. It is decorative: every figure is also in the table next to it, and
 * the chart carries a text summary for screen readers.
 */
export function GroupedBars({
  periods,
  series,
  summary,
}: {
  periods: readonly string[]
  series: readonly Series[]
  summary: string
}) {
  const all = series
    .flatMap((s) => s.values)
    .filter((v): v is string => v !== null)
    .map((v) => toPaise(v))
  const max = all.reduce((a, b) => (b > a ? b : a), 1n)
  const min = all.reduce((a, b) => (b < a ? b : a), 0n)
  const span = max - (min < 0n ? min : 0n) || 1n
  const W = 720
  const H = 200
  const pad = 28
  const groupW = (W - pad * 2) / Math.max(periods.length, 1)
  const barW = Math.max(3, (groupW - 6) / Math.max(series.length, 1))
  const y = (v: bigint): number => pad + Number(((max - v) * BigInt(H - pad * 2)) / span)
  const zero = y(0n)
  return (
    <figure className="flex flex-col gap-2">
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full max-w-full"
      >
        <line
          x1={pad}
          x2={W - pad}
          y1={zero}
          y2={zero}
          stroke="currentColor"
          strokeOpacity="0.25"
        />
        {periods.map((p, i) => (
          <g key={p}>
            {series.map((s, k) => {
              const v = s.values[i]
              if (v === null || v === undefined) return null
              const big = toPaise(v)
              const top = y(big > 0n ? big : 0n)
              const bottom = y(big < 0n ? big : 0n)
              return (
                <rect
                  key={s.name}
                  x={pad + i * groupW + 3 + k * barW}
                  y={Math.min(top, bottom)}
                  width={barW - 1}
                  height={Math.max(1, Math.abs(bottom - top))}
                  fill={s.color}
                >
                  <title>{`${p} · ${s.name}: ${compactInr(v)}`}</title>
                </rect>
              )
            })}
            <text
              x={pad + i * groupW + groupW / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize="9"
              fill="currentColor"
              fillOpacity="0.7"
            >
              {p.slice(2, 7)}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-3 text-caption text-foreground-muted">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-2 w-2 rounded-sm"
              style={{ background: s.color }}
            />
            {s.name}
            {s.values.every((v) => v === null) ? ' (unavailable)' : ''}
          </span>
        ))}
      </figcaption>
    </figure>
  )
}
