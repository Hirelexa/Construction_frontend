import type { Unit, UnitStatus } from '@shared/data/types'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import { STATUS_FILL, STATUS_ORDER } from './chartColors'

/** Small colour key; text stays in ink, the swatch carries identity. */
export function StatusLegend({
  counts,
  total,
  className,
}: {
  counts?: Record<UnitStatus, number>
  total?: number
  className?: string
}) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-caption', className)}>
      {STATUS_ORDER.map((s) => (
        <li key={s} className="flex items-center gap-[6px] text-foreground-body">
          <span
            aria-hidden="true"
            className="h-[10px] w-[10px] rounded-[3px] ring-1 ring-black/5"
            style={{ background: STATUS_FILL[s] }}
          />
          {UNIT_STATUS_LABEL[s]}
          {counts && (
            <span className="tabular-nums text-foreground-muted">
              {counts[s]}
              {total ? ` · ${Math.round((counts[s] / total) * 100)}%` : ''}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

/* ------------------------------------------------------------------ Skyline */

/**
 * The project's towers drawn floor by floor; every flat is one cell coloured by status.
 * Hover a cell for the flat number and status.
 */
export function Skyline({ units }: { units: readonly Unit[] }) {
  const towers = ['A', 'B', 'C'] as const
  const cell = { w: 11, h: 8, gap: 2 }
  const towerGap = 28
  const pad = { top: 18, bottom: 22 }
  const shape = towers.map((t) => {
    const mine = units.filter((u) => u.tower === t)
    const floors = mine.length ? Math.max(...mine.map((u) => u.floor)) : 0
    const cols = mine.length ? Math.max(...mine.map((u) => u.col)) : 0
    return { t, mine, floors, cols }
  })
  const maxFloors = Math.max(1, ...shape.map((s) => s.floors))
  const widthOf = (cols: number) => cols * (cell.w + cell.gap) - cell.gap + 8
  const totalW = shape.reduce((s, x) => s + widthOf(x.cols), 0) + towerGap * (shape.length - 1)
  const H = pad.top + maxFloors * (cell.h + cell.gap) + pad.bottom
  const ground = pad.top + maxFloors * (cell.h + cell.gap)

  let x = 0
  return (
    <svg
      viewBox={`-6 0 ${totalW + 12} ${H}`}
      role="img"
      aria-label="Towers floor by floor, each flat coloured by status"
      className="h-auto w-full max-w-[420px]"
    >
      <line
        x1={-6}
        x2={totalW + 6}
        y1={ground + 1}
        y2={ground + 1}
        stroke="var(--color-navy-ink)"
        strokeOpacity="0.25"
        strokeWidth="1.5"
      />
      {shape.map(({ t, mine, floors, cols }) => {
        const w = widthOf(cols)
        const x0 = x
        x += w + towerGap
        const top = ground - floors * (cell.h + cell.gap)
        const open = mine.filter((u) => u.status === 'open').length
        return (
          <g key={t}>
            {/* building shell */}
            <rect
              x={x0}
              y={top - 6}
              width={w}
              height={ground - top + 6}
              rx="3"
              fill="#ffffff"
              fillOpacity="0.75"
              stroke="var(--color-navy-ink)"
              strokeOpacity="0.12"
            />
            {/* roof parapet */}
            <rect
              x={x0 + w / 2 - 8}
              y={top - 11}
              width="16"
              height="5"
              rx="1.5"
              fill="var(--color-navy-ink)"
              fillOpacity="0.18"
            />
            {mine.map((u) => (
              <rect
                key={u.id}
                x={x0 + 4 + (u.col - 1) * (cell.w + cell.gap)}
                y={ground - u.floor * (cell.h + cell.gap)}
                width={cell.w}
                height={cell.h}
                rx="1.5"
                fill={STATUS_FILL[u.status]}
              >
                <title>{`${u.id} · ${UNIT_STATUS_LABEL[u.status]}`}</title>
              </rect>
            ))}
            <text
              x={x0 + w / 2}
              y={ground + 15}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="var(--color-navy-ink)"
            >
              Tower {t}
              <tspan fontWeight="400" fillOpacity="0.65">
                {' '}
                · {open} open
              </tspan>
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* -------------------------------------------------------------------- Ring */

/** Radial gauge for a single percentage, number in the centre. */
export function Ring({
  value,
  label,
  note,
  color = 'var(--color-brand)',
  scaleMax = 100,
}: {
  value: number
  label: string
  note: string
  color?: string
  /** value that fills the ring (e.g. 25 for a lead-to-booking rate) */
  scaleMax?: number
}) {
  const r = 26
  const c = 2 * Math.PI * r
  const frac = Math.max(0, Math.min(1, value / scaleMax))
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 64 64" className="h-[60px] w-[60px] shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" stroke="#ffffff" strokeWidth="7" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
        />
      </svg>
      <div className="min-w-0">
        <div className="text-[20px] leading-[24px] font-semibold tabular-nums text-navy-ink">
          {value}%
        </div>
        <div className="text-caption font-medium text-navy-ink/80">{label}</div>
        <div className="truncate text-tag font-normal text-navy-ink/60">{note}</div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Funnel */

export type FunnelStage = { label: string; value: number; note: string }

/** Tapered funnel: band width is proportional to the first stage; conversion shown between. */
export function Funnel({ stages }: { stages: readonly FunnelStage[] }) {
  const top = Math.max(1, stages[0]?.value ?? 1)
  const widths = stages.map((s) => Math.max(10, (s.value / top) * 100))
  const shades = [
    'var(--color-brand-light)',
    'color-mix(in srgb, var(--color-brand) 60%, var(--color-brand-light))',
    'var(--color-brand)',
  ]
  return (
    <ol className="flex h-full flex-col justify-around gap-1">
      {stages.map((s, i) => {
        const w = widths[i]
        const next = widths[i + 1] ?? w * 0.8
        const inset = Math.max(0, (w - next) / 2 / w) * 100
        const conv = i > 0 && stages[i - 1].value ? (s.value / stages[i - 1].value) * 100 : null
        return (
          <li key={s.label}>
            {conv !== null && (
              <div className="mb-2 flex items-center justify-center gap-1 text-tag font-medium text-foreground-muted">
                <span className="h-px w-6 bg-line-input" aria-hidden="true" />
                <span aria-hidden="true">↓</span>
                <span className="tabular-nums">{conv.toFixed(1)}% converted</span>
                <span className="h-px w-6 bg-line-input" aria-hidden="true" />
              </div>
            )}
            <div className="grid grid-cols-[84px_minmax(0,1fr)_44px] items-center gap-3">
              <div>
                <div className="text-body text-foreground-ink">{s.label}</div>
                <div className="text-tag font-normal text-foreground-muted">{s.note}</div>
              </div>
              <div className="flex justify-center" title={`${s.label}: ${s.value}`}>
                <div
                  className="h-[38px] transition-[width] duration-500"
                  style={{
                    width: `${w}%`,
                    background: shades[i] ?? 'var(--color-brand)',
                    clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)`,
                    borderRadius: 4,
                  }}
                />
              </div>
              <div className="text-right text-[18px] leading-[22px] font-semibold tabular-nums text-foreground-ink">
                {s.value}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/* -------------------------------------------------------------- Cash bridge */

/** Waterfall: Invested + Inflow − Outflow = Cash in hand (values in Cr). */
export function CashBridge({
  invested,
  inflow,
  outflow,
  cash,
  fmt,
}: {
  invested: number
  inflow: number
  outflow: number
  cash: number
  fmt: (n: number) => string
}) {
  const W = 320
  const H = 150
  const base = 118
  const top = 22
  const max = Math.max(invested + inflow, cash, 1)
  const y = (v: number) => base - (v / max) * (base - top)
  const bars = [
    { label: 'Invested', from: 0, to: invested, fill: 'var(--color-brand-dark)', sign: '' },
    {
      label: 'Inflow',
      from: invested,
      to: invested + inflow,
      fill: 'var(--color-chart-open)',
      sign: '+',
    },
    {
      label: 'Outflow',
      from: invested + inflow - outflow,
      to: invested + inflow,
      fill: 'var(--color-chart-hold)',
      sign: '−',
    },
    { label: 'Cash', from: 0, to: cash, fill: 'var(--color-brand)', sign: '' },
  ]
  const slot = W / bars.length
  const bw = 40
  const amounts = [invested, inflow, outflow, cash]
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Invested ${fmt(invested)}, plus inflow ${fmt(inflow)}, minus outflow ${fmt(outflow)}, equals cash ${fmt(cash)}`}
      className="h-auto w-full"
    >
      <line x1="0" x2={W} y1={base} y2={base} stroke="var(--color-line-input)" />
      {bars.map((b, i) => {
        const cx = slot * i + slot / 2
        const y1 = y(b.to)
        const y0 = y(b.from)
        return (
          <g key={b.label}>
            {i < bars.length - 1 && (
              <line
                x1={cx + bw / 2}
                x2={cx + slot - bw / 2}
                y1={i === 2 ? y(b.from) : y(b.to)}
                y2={i === 2 ? y(b.from) : y(b.to)}
                stroke="var(--color-foreground-off)"
                strokeDasharray="3 3"
              />
            )}
            <rect
              x={cx - bw / 2}
              y={y1}
              width={bw}
              height={Math.max(2, y0 - y1)}
              rx="4"
              fill={b.fill}
            >
              <title>{`${b.label}: ${b.sign}${fmt(amounts[i])}`}</title>
            </rect>
            <text
              x={cx}
              y={y1 - 6}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="var(--color-foreground-ink)"
            >
              {b.sign}
              {fmt(amounts[i])}
            </text>
            <text
              x={cx}
              y={base + 16}
              textAnchor="middle"
              fontSize="10.5"
              fill="var(--color-foreground-muted)"
            >
              {b.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* ------------------------------------------------------------------- Donut */

/** Part-to-whole of all flats by status, total in the centre. 2px surface gaps between arcs. */
export function StatusDonut({
  counts,
  total,
}: {
  counts: Record<UnitStatus, number>
  total: number
}) {
  const r = 46
  const c = 2 * Math.PI * r
  const gap = 2
  const arcs = STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => ({
    s,
    len: (counts[s] / Math.max(1, total)) * c,
  }))
  const starts = arcs.map((_, i) => arcs.slice(0, i).reduce((sum, a) => sum + a.len, 0))
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label="Flats by status"
      className="h-[132px] w-[132px] shrink-0"
    >
      <g transform="rotate(-90 60 60)">
        {arcs.map(({ s, len }, i) => {
          const dash = Math.max(0, len - gap)
          return (
            <circle
              key={s}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={STATUS_FILL[s]}
              strokeWidth="14"
              strokeDasharray={`${dash} ${c - dash}`}
              strokeDashoffset={-starts[i]}
            >
              <title>{`${UNIT_STATUS_LABEL[s]}: ${counts[s]} flats`}</title>
            </circle>
          )
        })}
      </g>
      <text
        x="60"
        y="58"
        textAnchor="middle"
        fontSize="22"
        fontWeight="650"
        fill="var(--color-foreground-ink)"
      >
        {total}
      </text>
      <text x="60" y="74" textAnchor="middle" fontSize="10" fill="var(--color-foreground-muted)">
        flats
      </text>
    </svg>
  )
}

/* -------------------------------------------------------------- Aging bar */

/** How overdue an invoice is, on a 0–180 day scale. */
export function AgingBar({ days }: { days: number }) {
  const w = Math.min(100, (days / 180) * 100)
  const tone =
    days > 120
      ? 'var(--color-danger)'
      : days > 60
        ? 'var(--color-chart-hold)'
        : 'var(--color-brand-light)'
  return (
    <div
      className="h-[4px] w-full overflow-hidden rounded-full bg-neutral-soft"
      title={`${days} days overdue`}
    >
      <div className="h-full rounded-full" style={{ width: `${w}%`, background: tone }} />
    </div>
  )
}
