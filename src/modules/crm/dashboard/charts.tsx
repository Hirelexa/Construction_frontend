import { useEffect, useRef, useState } from 'react'
import type { SkyUnit, UnitStatus } from './dashboardApi'
import { cn } from '@shared/utils/cn'
import { inr, towerLabel } from '@shared/utils/format'
import { ChartTooltip, useChartHover } from '@shared/components'
import { STATUS_FILL, STATUS_ORDER, UNIT_STATUS_LABEL } from './chartColors'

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

type SkyHover = { unit: SkyUnit; x: number; y: number }

/** Hovered-tower transform; keep in sync with `.sky-tower.is-up` in theme.css. */
const TOWER_LIFT = { scale: 1.04, y: -3 }

/**
 * The project's towers drawn floor by floor in 3D (front facade, side wall, roof); every flat
 * is one cell coloured by status. Hovering a flat raises a label with its details; clicking the
 * label (or the flat) calls `onOpen` with the flat's id.
 */
export function Skyline({
  units,
  onOpen,
  highlightTower,
}: {
  units: readonly SkyUnit[]
  /** called with the flat's number, e.g. to open it in Inventory */
  onOpen?: (unitNumber: string) => void
  /** raise this tower as if hovered (e.g. while its row elsewhere is hovered) */
  highlightTower?: string | null
}) {
  // the project's own towers, in name order
  const towers = [...new Set(units.map((u) => u.tower))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }),
  )
  // Wide, short window cells keep the tower facades low; landscaped gaps stay moderate.
  const cell = { w: 14, h: 7, gap: 2.5 }
  const towerGap = 48
  const depth = { dx: 7, dy: 4.5 } // side wall / roof receding up and to the right
  const pad = { top: 20, bottom: 22 }
  const [hover, setHover] = useState<SkyHover | null>(null)
  const [upTower, setUpTower] = useState<string | null>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const keep = () => window.clearTimeout(hideTimer.current)
  const hideSoon = () => {
    keep()
    hideTimer.current = window.setTimeout(() => setHover(null), 160)
  }
  useEffect(() => () => window.clearTimeout(hideTimer.current), [])

  const shape = towers.map((t) => {
    const mine = units.filter((u) => u.tower === t)
    const floors = mine.length ? Math.max(...mine.map((u) => u.floor)) : 0
    const cols = mine.length ? Math.max(...mine.map((u) => u.col)) : 0
    return { t, mine, floors, cols }
  })
  const maxFloors = Math.max(1, ...shape.map((s) => s.floors))
  const widthOf = (cols: number) => cols * (cell.w + cell.gap) - cell.gap + 8
  const totalW =
    shape.reduce((s, x) => s + widthOf(x.cols), 0) + towerGap * (shape.length - 1) + depth.dx
  // Keep small projects at the same drawing scale; otherwise a narrow SVG viewBox makes one
  // tower expand to fill the whole panel.
  const sceneW = Math.max(totalW, 420)
  const xOffset = (sceneW - totalW) / 2
  const H = pad.top + maxFloors * (cell.h + cell.gap) + pad.bottom
  const ground = pad.top + maxFloors * (cell.h + cell.gap)
  const vb = { x: -8, w: sceneW + 16 }

  const layout = shape.map((s, i) => {
    const x0 = xOffset + shape.slice(0, i).reduce((sum, p) => sum + widthOf(p.cols) + towerGap, 0)
    const w = widthOf(s.cols)
    const top = ground - s.floors * (cell.h + cell.gap) - 5
    // bounds of the lifting group; must match the transparent rect drawn inside it
    const box = { x0: x0 - 3, x1: x0 + w + depth.dx + 2, y0: top - depth.dy - 2, y1: ground + 2 }
    return { ...s, x0, w, top, box }
  })
  const raised = (t: string) => upTower === t || hover?.unit.tower === t || highlightTower === t
  // where a point of a raised tower ends up: scaled about the box's bottom centre, then lifted
  // (mirrors `.sky-tower.is-up` in theme.css)
  const card = hover
    ? (() => {
        const L = layout.find((l) => l.t === hover.unit.tower)
        const ox = L ? (L.box.x0 + L.box.x1) / 2 : 0
        const oy = L ? L.box.y1 : 0
        const s = L ? TOWER_LIFT.scale : 1
        const lift = L ? TOWER_LIFT.y : 0
        const at = (px: number, py: number) => ({
          x: ox + s * (px - ox),
          y: oy + s * (py - oy) + lift,
        })
        const topEdge = at(hover.x, hover.y)
        // flats in the upper part of the skyline open the card below them, so it is never
        // clipped by the top of the panel
        const below = topEdge.y < H * 0.45
        return below ? { ...at(hover.x, hover.y + cell.h), below } : { ...topEdge, below }
      })()
    : null

  return (
    <div className="relative w-full" onMouseLeave={hideSoon}>
      <svg
        viewBox={`${vb.x} 0 ${vb.w} ${H}`}
        role="img"
        aria-label="Towers floor by floor, each flat coloured by status"
        className="h-auto w-full"
      >
        <defs>
          {/* glass facade: slightly lighter at the top, as if lit from above */}
          <linearGradient id="sky-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--sky-front-a)' }} />
            <stop offset="1" style={{ stopColor: 'var(--sky-front-b)' }} />
          </linearGradient>
          <linearGradient id="sky-side" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--sky-side-a)' }} />
            <stop offset="1" style={{ stopColor: 'var(--sky-side-b)' }} />
          </linearGradient>
          {/* subtle sheen on each window pane */}
          <linearGradient id="sky-pane" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="sky-shadow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#000" stopOpacity="0.4" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </radialGradient>
        </defs>
        <line
          x1={xOffset - 8}
          x2={xOffset + totalW + 4}
          y1={ground + 2.5}
          y2={ground + 2.5}
          stroke="var(--color-navy-ink)"
          strokeOpacity="0.18"
        />
        {/* landscaping between the towers: a low hedge and a pair of trees in each gap */}
        {layout.slice(0, -1).map((L, i) => {
          const gx0 = L.x0 + L.w + depth.dx + 3
          const gx1 = layout[i + 1].x0 - 3
          const gw = gx1 - gx0
          const trees = [
            { x: gx0 + gw * 0.32, s: 1 },
            { x: gx0 + gw * 0.7, s: 0.78 },
          ]
          return (
            <g key={`gap-${L.t}`} aria-hidden="true">
              <rect
                x={gx0}
                y={ground - 2.5}
                width={gw}
                height="4"
                rx="2"
                style={{ fill: 'var(--color-chart-open)' }}
                fillOpacity="0.45"
              />
              {trees.map((tr) => (
                <g key={tr.x}>
                  <rect
                    x={tr.x - 0.8}
                    y={ground - 9 * tr.s}
                    width="1.6"
                    height={8 * tr.s}
                    rx="0.6"
                    fill="#6b4f3a"
                  />
                  <ellipse
                    cx={tr.x}
                    cy={ground - 15 * tr.s}
                    rx={6.5 * tr.s}
                    ry={8.5 * tr.s}
                    style={{ fill: 'var(--color-chart-open)' }}
                    fillOpacity="0.9"
                  />
                  <ellipse
                    cx={tr.x - 2 * tr.s}
                    cy={ground - 18 * tr.s}
                    rx={3 * tr.s}
                    ry={4 * tr.s}
                    fill="#ffffff"
                    fillOpacity="0.18"
                  />
                </g>
              ))}
            </g>
          )
        })}
        {layout.map(({ t, mine, floors, x0, w, top, box }) => {
          const { dx, dy } = depth
          const open = mine.filter((u) => u.status === 'open').length
          const up = raised(t)
          return (
            <g key={t}>
              {/* soft ground shadow; spreads when the tower lifts */}
              <ellipse
                cx={x0 + w / 2 + dx / 2}
                cy={ground + 2}
                rx={w / 2 + dx + (up ? 12 : 6)}
                ry={up ? 5.5 : 4}
                fill="url(#sky-shadow)"
                className="transition-all duration-300"
              />
              {/* the tower itself: lifts and scales up while hovered */}
              <g
                className={cn('sky-tower', up && 'is-up')}
                onMouseEnter={() => setUpTower(t)}
                onMouseLeave={() => setUpTower(null)}
                // clicks on a tower belong to its flats, not to the panel behind it
                onClick={(e) => e.stopPropagation()}
              >
                {/* invisible box: fixes the tower's bounds (transform origin) and catches hover */}
                <rect
                  x={box.x0}
                  y={box.y0}
                  width={box.x1 - box.x0}
                  height={box.y1 - box.y0}
                  fill="transparent"
                />
                {/* side wall */}
                <polygon
                  points={`${x0 + w},${top} ${x0 + w + dx},${top - dy} ${x0 + w + dx},${ground - dy} ${x0 + w},${ground}`}
                  fill="url(#sky-side)"
                />
                {/* roof slab */}
                <polygon
                  points={`${x0},${top} ${x0 + dx},${top - dy} ${x0 + w + dx},${top - dy} ${x0 + w},${top}`}
                  fill="var(--sky-roof)"
                />
                {/* front facade */}
                <rect x={x0} y={top} width={w} height={ground - top} fill="url(#sky-front)" />
                {/* roof crown band */}
                <rect
                  x={x0}
                  y={top}
                  width={w}
                  height="2.4"
                  fill="var(--sky-crown)"
                  fillOpacity="0.55"
                />
                {/* floor slabs */}
                {Array.from({ length: floors - 1 }, (_, i) => {
                  const fy = ground - (i + 1) * (cell.h + cell.gap) + cell.h + cell.gap / 2
                  return (
                    <line
                      key={i}
                      x1={x0}
                      x2={x0 + w}
                      y1={fy}
                      y2={fy}
                      stroke="#ffffff"
                      strokeOpacity="0.06"
                      strokeWidth="0.6"
                    />
                  )
                })}
                {/* podium */}
                <rect
                  x={x0 - 2}
                  y={ground - 1.5}
                  width={w + 4}
                  height="3"
                  rx="0.8"
                  fill="var(--sky-podium)"
                />
                {mine.map((u) => {
                  const cx = x0 + 4 + (u.col - 1) * (cell.w + cell.gap)
                  const cy = ground - u.floor * (cell.h + cell.gap)
                  const on = hover?.unit.id === u.id
                  return (
                    <g
                      key={u.id}
                      className="cursor-pointer"
                      onMouseEnter={() => {
                        keep()
                        setHover({ unit: u, x: cx + cell.w / 2, y: cy })
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpen?.(u.number)
                      }}
                    >
                      <rect
                        x={cx}
                        y={cy}
                        width={cell.w}
                        height={cell.h}
                        rx="1.2"
                        fill={STATUS_FILL[u.status]}
                        stroke={on ? '#ffffff' : 'rgb(0 0 0 / 0.18)'}
                        strokeWidth={on ? 1.2 : 0.5}
                      />
                      <rect
                        x={cx}
                        y={cy}
                        width={cell.w}
                        height={cell.h}
                        rx="1.2"
                        fill="url(#sky-pane)"
                        pointerEvents="none"
                      />
                    </g>
                  )
                })}
              </g>
              <text
                x={x0 + w / 2}
                y={ground + 15}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--color-navy-ink)"
                fillOpacity={up ? 1 : 0.85}
              >
                {towerLabel(t)}
                <tspan fontWeight="400" fillOpacity="0.65">
                  {' '}
                  · {open} open
                </tspan>
              </text>
            </g>
          )
        })}
      </svg>

      {hover && card && (
        <div
          className="absolute z-10"
          style={{
            left: `${((card.x - vb.x) / vb.w) * 100}%`,
            top: `${(card.y / H) * 100}%`,
            // the card overlaps the flat's edge, so the pointer can move straight onto it
            // without crossing another flat
            transform: card.below ? 'translate(-50%, -3px)' : 'translate(-50%, calc(-100% + 3px))',
          }}
          onMouseEnter={keep}
          onMouseLeave={hideSoon}
        >
          <UnitLabel unit={hover.unit} onOpen={onOpen} below={card.below} />
        </div>
      )}
    </div>
  )
}

/** Floating card for a hovered flat; pressing it opens the flat in Inventory. */
function UnitLabel({
  unit,
  onOpen,
  below,
}: {
  unit: SkyUnit
  onOpen?: (id: string) => void
  /** card sits below the flat, so its pointer notch goes on top */
  below?: boolean
}) {
  const total = unit.price
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onOpen?.(unit.number)
      }}
      aria-label={`Open ${unit.number} in Inventory`}
      className={cn(
        'unit-card anim-pop block w-[220px] cursor-pointer rounded-[12px] text-left',
        below && 'unit-card-below',
      )}
    >
      <span className="block px-[14px] pt-3 pb-[10px]">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[16px] leading-[20px] font-bold tracking-[-0.01em] text-[#12201c]">
            Flat {unit.number}
          </span>
          <span className="inline-flex items-center gap-[5px] text-[11.5px] font-semibold text-[#3b4945]">
            <span
              className="h-[8px] w-[8px] rounded-full"
              style={{ background: STATUS_FILL[unit.status] }}
            />
            {UNIT_STATUS_LABEL[unit.status]}
          </span>
        </span>
        <span className="mt-[6px] block text-[12.5px] leading-[18px] font-semibold text-[#3b4945]">
          {unit.type} · Floor {unit.floor} · {unit.facing} facing
        </span>
        <span className="mt-[6px] flex items-baseline justify-between gap-2">
          <span className="text-[15px] leading-[20px] font-bold tabular-nums text-[#12201c]">
            {inr(total)}
          </span>
          <span className="text-[11.5px] font-medium text-[#66746f]">
            {unit.saleable.toLocaleString('en-IN')} sq ft
          </span>
        </span>
      </span>
      <span className="unit-card-cta flex items-center justify-between rounded-b-[12px] border-t border-[#e3e9e6] px-[14px] py-[8px] text-[12px] font-semibold text-brand">
        View in Inventory
        <span aria-hidden="true" className="unit-card-arrow">
          →
        </span>
      </span>
    </button>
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
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          stroke="var(--color-neutral-soft)"
          strokeWidth="7"
        />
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
        <div className="text-figure tabular-nums text-navy-ink">{value}%</div>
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
  const { ref, hover, bind, clear } = useChartHover<number>()
  const top = Math.max(1, stages[0]?.value ?? 1)
  const widths = stages.map((s) => Math.max(10, (s.value / top) * 100))
  const shades = [
    'var(--color-brand-light)',
    'color-mix(in srgb, var(--color-brand) 60%, var(--color-brand-light))',
    'var(--color-brand)',
  ]
  const hot = hover?.item ?? null
  const tipStage = hot !== null ? stages[hot] : null
  return (
    <div ref={ref} className="relative flex h-full flex-col" onMouseLeave={clear}>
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
                <div className="flex justify-center" {...bind(i)}>
                  <div
                    className={cn(
                      'chart-mark h-[38px] cursor-default',
                      hot === i && 'is-hot',
                      hot !== null && hot !== i && 'is-dim',
                    )}
                    style={{
                      width: `${w}%`,
                      background: shades[i] ?? 'var(--color-brand)',
                      clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)`,
                      borderRadius: 4,
                      transform: hot === i ? 'translateY(-2px) scale(1.08)' : undefined,
                    }}
                  />
                </div>
                <div className="text-right text-figure tabular-nums text-foreground-ink">
                  {s.value}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {hover && tipStage && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={tipStage.label}
          color={shades[hover.item] ?? 'var(--color-brand)'}
          rows={[
            ['Count', tipStage.value.toLocaleString('en-IN')],
            ...(hover.item > 0 && stages[hover.item - 1].value
              ? ([
                  [
                    `From ${stages[hover.item - 1].label.toLowerCase()}`,
                    `${((tipStage.value / stages[hover.item - 1].value) * 100).toFixed(1)}%`,
                  ],
                ] as const)
              : []),
            ...(hover.item === 0 ? ([['Channels', tipStage.note]] as const) : []),
          ]}
        />
      )}
    </div>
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
  const { ref, hover, bind, clear } = useChartHover<number>()
  const W = 320
  const H = 150
  const base = 118
  const top = 22
  // The scale runs from the lowest point reached (below zero when more went out than came in)
  // to the highest, so a negative amount hangs below the zero line instead of off the chart.
  const high = Math.max(invested + inflow, cash, 1)
  const low = Math.min(0, cash, invested + inflow - outflow)
  const y = (v: number) => top + ((high - v) / (high - low)) * (base - top)
  const zero = y(0)
  const bars = [
    {
      label: 'Invested',
      from: 0,
      to: invested,
      fill: 'var(--color-brand-dark)',
      sign: '',
      note: 'Equity and loans',
    },
    {
      label: 'Inflow',
      from: invested,
      to: invested + inflow,
      fill: 'var(--color-chart-open)',
      sign: '+',
      note: 'Collections from buyers',
    },
    {
      label: 'Outflow',
      from: invested + inflow - outflow,
      to: invested + inflow,
      fill: 'var(--color-chart-hold)',
      sign: '−',
      note: 'Construction, land and overheads',
    },
    {
      label: 'Cash',
      from: 0,
      to: cash,
      fill: 'var(--color-brand)',
      sign: '',
      note: 'In hand today',
    },
  ]
  const slot = W / bars.length
  const bw = 40
  const amounts = [invested, inflow, outflow, cash]
  const hot = hover?.item ?? null
  return (
    <div ref={ref} className="relative w-full" onMouseLeave={clear}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Invested ${fmt(invested)}, plus inflow ${fmt(inflow)}, minus outflow ${fmt(outflow)}, equals cash ${fmt(cash)}`}
        className="h-auto w-full overflow-visible"
      >
        <line x1="0" x2={W} y1={zero} y2={zero} stroke="var(--color-line-input)" />
        {bars.map((b, i) => {
          const cx = slot * i + slot / 2
          // A bar spans from one value to the other, whichever is higher on the chart.
          const y1 = Math.min(y(b.to), y(b.from))
          const y0 = Math.max(y(b.to), y(b.from))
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
                className={cn(
                  'chart-mark cursor-default',
                  hot === i && 'is-hot',
                  hot !== null && hot !== i && 'is-dim',
                )}
                style={{
                  transformBox: 'fill-box',
                  transformOrigin: '50% 100%',
                  transform: hot === i ? 'translateY(-3px) scale(1.1)' : undefined,
                }}
                {...bind(i)}
              />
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
      {hover && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={bars[hover.item].label}
          color={bars[hover.item].fill}
          rows={[
            ['Amount', `${bars[hover.item].sign}${fmt(amounts[hover.item])}`],
            ['What it is', bars[hover.item].note],
          ]}
        />
      )}
    </div>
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
  const { ref, hover, bind, clear } = useChartHover<UnitStatus>()
  const r = 46
  const c = 2 * Math.PI * r
  const gap = 2
  const arcs = STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => ({
    s,
    len: (counts[s] / Math.max(1, total)) * c,
  }))
  const starts = arcs.map((_, i) => arcs.slice(0, i).reduce((sum, a) => sum + a.len, 0))
  const hot = hover?.item ?? null
  return (
    <div ref={ref} className="relative shrink-0" onMouseLeave={clear}>
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label="Flats by status"
        className="h-[150px] w-[150px] overflow-visible"
      >
        <g transform="rotate(-90 60 60)">
          {arcs.map(({ s, len }, i) => {
            const dash = Math.max(0, len - gap)
            // the hovered slice slides out along the middle of its arc
            const mid = (starts[i] + len / 2) / r
            const out = hot === s ? 6 : 0
            return (
              <circle
                key={s}
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke={STATUS_FILL[s]}
                strokeWidth={hot === s ? 18 : 14}
                strokeDasharray={`${dash} ${c - dash}`}
                strokeDashoffset={-starts[i]}
                className={cn(
                  'chart-mark cursor-default',
                  hot === s && 'is-hot',
                  hot !== null && hot !== s && 'is-dim',
                )}
                style={{
                  transform: `translate(${Math.cos(mid) * out}px, ${Math.sin(mid) * out}px)`,
                  transition:
                    'transform 220ms cubic-bezier(0.2, 0.9, 0.3, 1.3), stroke-width 220ms ease-out, filter 220ms ease-out, opacity 200ms ease-out',
                }}
                {...bind(s)}
              />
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
      {hover && (
        <ChartTooltip
          x={hover.x}
          y={hover.y}
          title={UNIT_STATUS_LABEL[hover.item]}
          color={STATUS_FILL[hover.item]}
          rows={[
            ['Flats', String(counts[hover.item])],
            ['Share', `${Math.round((counts[hover.item] / Math.max(1, total)) * 100)}%`],
          ]}
        />
      )}
    </div>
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
