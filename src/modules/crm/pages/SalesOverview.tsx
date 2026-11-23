import { useMemo } from 'react'
import { Card } from '@shared/components'
import type { Db } from '../seed'
import type { LeadStatus } from '../types'
import { salesFigures } from './salesFigures'

type Stage = { label: string; value: number; share: number; note: string; color: string }

/** Ring gauge: share of the ring filled, the stage count in the middle. */
function StageRing({ s }: { s: Stage }) {
  const r = 40
  const c = 2 * Math.PI * r
  const frac = Math.max(0.015, Math.min(1, s.share / 100))
  return (
    <div className="flex flex-col items-center text-center">
      <svg
        viewBox="0 0 100 100"
        className="h-[104px] w-[104px]"
        role="img"
        aria-label={`${s.label}: ${s.value}`}
      >
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="8"
          style={{ stroke: 'var(--color-neutral-soft)' }}
        />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${c * frac} ${c}`}
          transform="rotate(-90 50 50)"
          style={{ stroke: s.color }}
        />
        <text
          x="50"
          y="54"
          textAnchor="middle"
          fontSize="17"
          fontWeight="800"
          style={{ fill: 'var(--color-foreground-ink)' }}
        >
          {s.value.toLocaleString('en-IN')}
        </text>
      </svg>
      <div className="mt-1 text-subheading text-foreground-ink">{s.label}</div>
      <div className="text-caption text-foreground-muted">{s.note}</div>
    </div>
  )
}

/** Funnel ribbon: band height shrinks with each stage (square-root scale so small stages stay visible). */
function DropRibbon({ stages }: { stages: Stage[] }) {
  const W = 700
  const H = 150
  const pad = 26
  const mx = Math.sqrt(Math.max(1, stages[0].value))
  const hOf = (v: number) => 14 + (Math.sqrt(v) / mx) * (H - pad * 2 - 14)
  const step = (W - 120) / (stages.length - 1)
  const X = (i: number) => 60 + i * step
  const cy = H / 2
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full"
      role="img"
      aria-label="Drop-off from leads to won bookings"
    >
      <defs>
        <linearGradient id="sales-flow" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: 'var(--color-brand)' }} />
          <stop offset="1" style={{ stopColor: 'var(--color-chart-booked)' }} />
        </linearGradient>
      </defs>
      {stages.slice(0, -1).map((st, i) => {
        const h0 = hOf(st.value) / 2
        const h1 = hOf(stages[i + 1].value) / 2
        const x0 = X(i)
        const x1 = X(i + 1)
        const m = (x0 + x1) / 2
        const conv = st.value ? (stages[i + 1].value / st.value) * 100 : 0
        return (
          <g key={st.label}>
            <path
              d={`M${x0} ${cy - h0} C${m} ${cy - h0} ${m} ${cy - h1} ${x1} ${cy - h1} L${x1} ${cy + h1} C${m} ${cy + h1} ${m} ${cy + h0} ${x0} ${cy + h0} Z`}
              fill="url(#sales-flow)"
              fillOpacity={0.45 - i * 0.08}
            />
            <text
              x={m}
              y={cy + 4}
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              style={{ fill: conv < 15 ? 'var(--color-danger)' : 'var(--color-foreground-ink)' }}
            >
              {conv > 100
                ? `+${stages[i + 1].value - st.value} raised directly`
                : `${conv < 10 ? conv.toFixed(1) : Math.round(conv)}%`}
            </text>
          </g>
        )
      })}
      {stages.map((st, i) => {
        const h = hOf(st.value) / 2
        return (
          <g key={`n-${st.label}`}>
            <rect
              x={X(i) - 6}
              y={cy - h}
              width="12"
              height={h * 2}
              rx="6"
              style={{ fill: 'var(--color-foreground-ink)' }}
              fillOpacity="0.9"
            />
            <text
              x={X(i)}
              y={cy - h - 10}
              textAnchor="middle"
              fontSize="14"
              fontWeight="800"
              style={{ fill: 'var(--color-foreground-ink)' }}
            >
              {st.value.toLocaleString('en-IN')}
            </text>
            <text
              x={X(i)}
              y={cy + h + 18}
              textAnchor="middle"
              fontSize="11"
              style={{ fill: 'var(--color-foreground-muted)' }}
            >
              {st.label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const STATUS_COLOR: Record<LeadStatus, string> = {
  Lost: 'var(--color-danger)',
  'Converted to Opportunity': 'var(--color-chart-open)',
  Interested: 'var(--color-chart-booked)',
  Active: 'var(--color-chart-hold)',
  'Requested Callback': 'var(--color-brand)',
  'Junk/Invalid': 'var(--color-foreground-off)',
  'Not Contacted': 'var(--color-chart-registered)',
}

/** "Conversion engine" and "Where the leads sit", shown above the Leads list. */
export default function SalesOverview({ db }: { db: Db }) {
  const f = useMemo(() => salesFigures(db), [db])
  const pctOf = (a: number, b: number) => (b ? (a / b) * 100 : 0)
  const fmt = (n: number) => (n < 10 ? n.toFixed(1) : String(Math.round(n)))
  const stages: Stage[] = [
    {
      label: 'Leads',
      value: f.leads,
      share: 100,
      note: 'All enquiries',
      color: 'var(--color-brand)',
    },
    {
      label: 'Qualified',
      value: f.qualified,
      share: pctOf(f.qualified, f.leads),
      note: `${fmt(pctOf(f.qualified, f.leads))}% of leads`,
      color: 'var(--color-brand-light)',
    },
    {
      label: 'Opportunities',
      value: f.opps,
      share: pctOf(f.opps, f.leads),
      note: `${fmt(pctOf(f.opps, f.leads))}% of leads`,
      color: 'var(--color-chart-booked)',
    },
    {
      label: 'Won',
      value: f.won,
      share: pctOf(f.won, f.opps),
      note: `${fmt(pctOf(f.won, f.opps))}% of opportunities`,
      color: 'var(--color-chart-open)',
    },
  ]
  const statuses = useMemo(() => {
    const m = new Map<LeadStatus, number>()
    db.leads.forEach((l) => m.set(l.status, (m.get(l.status) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [db.leads])

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)]">
      <Card className="bg-[linear-gradient(150deg,color-mix(in_srgb,var(--color-brand)_10%,transparent),transparent_60%)]">
        <h2 className="text-heading">Conversion engine</h2>
        <div className="mt-[3px] text-caption text-foreground-muted">
          Each ring is a stage; the figure under it says what it is a share of
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {stages.map((s) => (
            <StageRing key={s.label} s={s} />
          ))}
        </div>
        <div className="mt-4 border-t border-line pt-2">
          <DropRibbon stages={stages} />
        </div>
        <p className="mt-1 text-caption text-foreground-muted">
          Most leads never reach an opportunity, and of those that do, {fmt(pctOf(f.won, f.opps))}%
          close. Opportunities can exceed qualified leads because some are raised directly.
        </p>
      </Card>

      <Card>
        <h2 className="text-heading">Where the {f.leads.toLocaleString('en-IN')} leads sit</h2>
        <div className="mt-[3px] text-caption text-foreground-muted">Every lead by status</div>
        <div
          className="mt-4 flex h-[12px] gap-px overflow-hidden rounded-full"
          role="img"
          aria-label={statuses.map(([s, n]) => `${s}: ${n}`).join(', ')}
        >
          {statuses.map(([s, n]) => (
            <span
              key={s}
              style={{ flexGrow: n, background: STATUS_COLOR[s] }}
              title={`${s}: ${n}`}
            />
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {statuses.map(([s, n]) => (
            <div
              key={s}
              className="rounded-[12px] border border-line px-3 py-2"
              style={{ borderLeft: `3px solid ${STATUS_COLOR[s]}` }}
            >
              <div className="truncate text-caption text-foreground-muted">{s}</div>
              <div className="text-figure tabular-nums text-foreground-ink">
                {n.toLocaleString('en-IN')}
              </div>
              <div className="text-tag font-normal text-foreground-muted">
                {fmt(pctOf(n, f.leads))}%
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
