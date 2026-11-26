import { ChartTooltip, useChartHover } from '@shared/components'
import type { TrendInterval, TrendPoint } from '@shared/api/analytics'
import { cn } from '@shared/utils/cn'
import { addDays, fmtDay, fmtDayYear, inrShort, monthLabel } from '@shared/utils/format'

const count = (n: number) => n.toLocaleString('en-IN')
const share = (part: number, whole: number) =>
  whole ? `${Number(((part / whole) * 100).toFixed(1))}%` : '—'

// --- funnel ---------------------------------------------------------------------------------------

export type FunnelStep = { label: string; value: number }

/**
 * One bar per step, as long as its share of the first step. Under each step: what share of the
 * step before it got this far.
 */
export function FunnelBars({ steps }: { steps: readonly FunnelStep[] }) {
  const { ref, hover, bind, clear } = useChartHover<number>()
  const top = steps[0]?.value ?? 0
  const hot = hover?.item ?? null
  const tip = hot !== null ? steps[hot] : null
  return (
    <div ref={ref} className="relative" onMouseLeave={clear}>
      <ol aria-label="Funnel" className="flex flex-col gap-3">
        {steps.map((s, i) => {
          const before = i > 0 ? steps[i - 1] : null
          return (
            <li
              key={s.label}
              className="grid grid-cols-[minmax(104px,150px)_minmax(0,1fr)_minmax(56px,auto)] items-center gap-3"
            >
              <div className="min-w-0">
                <div className="truncate text-body font-medium text-foreground-ink">{s.label}</div>
                <div className="truncate text-caption text-foreground-muted">
                  {before
                    ? `${share(s.value, before.value)} of ${before.label.toLowerCase()}`
                    : 'All leads'}
                </div>
              </div>
              <div className="h-[18px] rounded-[4px] bg-canvas" {...bind(i)}>
                <div
                  role="img"
                  aria-label={`${s.label}: ${count(s.value)}`}
                  className={cn(
                    'chart-mark h-full rounded-r-[4px] bg-brand',
                    hot !== null && hot !== i && 'is-dim',
                  )}
                  style={{ width: top ? `${Math.max(1, (s.value / top) * 100)}%` : '0%' }}
                />
              </div>
              <div className="text-right text-subheading tabular-nums text-foreground-ink">
                {count(s.value)}
              </div>
            </li>
          )
        })}
      </ol>
      {hover && tip && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={tip.label}
          color="var(--color-brand)"
          rows={[
            ['Count', count(tip.value)],
            ...(hover.item > 0
              ? ([
                  [
                    `Of ${steps[hover.item - 1].label.toLowerCase()}`,
                    share(tip.value, steps[hover.item - 1].value),
                  ],
                ] as const)
              : []),
            ['Of all leads', share(tip.value, top)],
          ]}
        />
      )}
    </div>
  )
}

// --- trend ----------------------------------------------------------------------------------------

/** The three lines, in a fixed order with fixed colours (checked for colour-blind separation). */
const SERIES = [
  { id: 'leads', label: 'Leads', color: 'var(--color-brand)' },
  { id: 'qualified', label: 'Qualified', color: 'var(--color-chart-booked)' },
  { id: 'bookings', label: 'Bookings', color: 'var(--color-chart-registered)' },
] as const

const W = 640
const H = 220
const PAD = { top: 12, right: 14, bottom: 26, left: 40 }

/** Round tick steps (1, 2, 5 × 10ⁿ) that give about four lines up to the top value. */
function ticks(max: number): number[] {
  if (max <= 0) return [0, 1]
  const raw = max / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  const out: number[] = []
  for (let v = 0; v < max + step; v += Math.max(1, step)) out.push(v)
  return out
}

/** "3 Nov – 9 Nov" for a week, "Nov 2026" for a month. */
function bucketLabel(p: TrendPoint, interval: TrendInterval): string {
  if (interval === 'month') return `${monthLabel(p.start.slice(0, 7))} ${p.start.slice(0, 4)}`
  return `${fmtDay(p.start)} – ${fmtDayYear(addDays(p.end, -1))}`
}

/** Leads, qualified and bookings per week or month, on one count axis, with a hover read-out. */
export function TrendChart({
  points,
  interval,
}: {
  points: readonly TrendPoint[]
  interval: TrendInterval
}) {
  const { ref, hover, bind, clear } = useChartHover<number>()
  const grid = ticks(Math.max(0, ...points.map((p) => p.leads)))
  const top = grid[grid.length - 1] || 1
  const plotW = W - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const slot = points.length ? plotW / points.length : plotW
  const x = (i: number) => PAD.left + slot * i + slot / 2
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH
  const every = Math.max(1, Math.ceil(points.length / 7))
  const hot = hover?.item ?? null
  const tip = hot !== null ? points[hot] : null
  const total = points.reduce((n, p) => n + p.leads, 0)
  const unit = interval === 'week' ? 'week' : 'month'

  return (
    <div ref={ref} className="relative" onMouseLeave={clear}>
      <ul
        aria-label="Legend"
        className="mb-2 flex flex-wrap gap-4 text-caption text-foreground-body"
      >
        {SERIES.map((s) => (
          <li key={s.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-[3px] w-[16px] rounded-full"
              style={{ background: s.color }}
            />
            {s.label}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Leads, qualified and bookings per ${unit}: ${points.length} ${unit}s, ${count(total)} leads in all.`}
        className="h-auto w-full overflow-visible"
      >
        {grid.map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--color-line)"
              strokeWidth="1"
            />
            <text
              x={PAD.left - 8}
              y={y(v) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--color-foreground-muted)"
            >
              {count(v)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          i % every === 0 ? (
            <text
              key={p.start}
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              fontSize="11"
              fill="var(--color-foreground-muted)"
            >
              {interval === 'week' ? fmtDay(p.start) : monthLabel(p.start.slice(0, 7))}
            </text>
          ) : null,
        )}
        {hot !== null && (
          <line
            x1={x(hot)}
            x2={x(hot)}
            y1={PAD.top}
            y2={PAD.top + plotH}
            stroke="var(--color-line-input)"
            strokeWidth="1"
          />
        )}
        {SERIES.map((s) => (
          <polyline
            key={s.id}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={points.map((p, i) => `${x(i)},${y(p[s.id])}`).join(' ')}
          />
        ))}
        {SERIES.map((s) =>
          points.map((p, i) =>
            i === hot || (hot === null && i === points.length - 1) ? (
              <circle
                key={`${s.id}-${p.start}`}
                cx={x(i)}
                cy={y(p[s.id])}
                r="4"
                fill={s.color}
                stroke="var(--color-surface)"
                strokeWidth="2"
              />
            ) : null,
          ),
        )}
        {points.map((p, i) => (
          <rect
            key={`hit-${p.start}`}
            x={PAD.left + slot * i}
            y={PAD.top}
            width={slot}
            height={plotH}
            fill="transparent"
            {...bind(i)}
          />
        ))}
      </svg>
      {hover && tip && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={bucketLabel(tip, interval)}
          rows={[
            ...SERIES.map((s) => [s.label, count(tip[s.id])] as const),
            ['Site visits', count(tip.siteVisits)],
            ['Spend', inrShort(tip.spend)],
          ]}
        />
      )}
      <table className="sr-only">
        <caption>Leads, qualified, site visits, bookings and spend per {unit}</caption>
        <thead>
          <tr>
            <th scope="col">{interval === 'week' ? 'Week' : 'Month'}</th>
            <th scope="col">Leads</th>
            <th scope="col">Qualified</th>
            <th scope="col">Site visits</th>
            <th scope="col">Bookings</th>
            <th scope="col">Spend</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.start}>
              <th scope="row">{bucketLabel(p, interval)}</th>
              <td>{count(p.leads)}</td>
              <td>{count(p.qualified)}</td>
              <td>{count(p.siteVisits)}</td>
              <td>{count(p.bookings)}</td>
              <td>{inrShort(p.spend)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
