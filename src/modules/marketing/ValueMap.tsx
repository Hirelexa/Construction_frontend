import type { ChannelStat } from '@shared/data/selectors'

/** Bubble chart: x = cost per lead, y = share of leads that visit, bubble size = number of leads. */
export default function ValueMap({ stats }: { stats: readonly ChannelStat[] }) {
  const pts = stats.filter((s) => s.perLead && s.leads > 0)
  const W = 640
  const H = 300
  const pad = { l: 36, r: 24, t: 20, b: 34 }
  const maxX = Math.max(1000, ...pts.map((p) => p.perLead as number)) * 1.15
  const maxY = Math.max(20, ...pts.map((p) => p.visitRate)) * 1.2
  const maxLeads = Math.max(1, ...pts.map((p) => p.leads))
  const x = (v: number) => pad.l + (v / maxX) * (W - pad.l - pad.r)
  const y = (v: number) => H - pad.b - (v / maxY) * (H - pad.t - pad.b)
  const avgCost = pts.reduce((s, p) => s + (p.perLead as number), 0) / (pts.length || 1)
  const avgVisit = pts.reduce((s, p) => s + p.visitRate, 0) / (pts.length || 1)

  return (
    <div className="mt-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Value map of channels by cost per lead and visit rate"
        className="w-full"
      >
        <rect
          x={pad.l}
          y={pad.t}
          width={W - pad.l - pad.r}
          height={H - pad.t - pad.b}
          fill="var(--color-canvas)"
          rx="8"
        />
        <line
          x1={x(avgCost)}
          x2={x(avgCost)}
          y1={pad.t}
          y2={H - pad.b}
          stroke="var(--color-line-input)"
          strokeDasharray="4 4"
        />
        <line
          x1={pad.l}
          x2={W - pad.r}
          y1={y(avgVisit)}
          y2={y(avgVisit)}
          stroke="var(--color-line-input)"
          strokeDasharray="4 4"
        />
        <text x={pad.l + 8} y={pad.t + 16} fontSize="10" fill="var(--color-success)">
          Cheap and converting · scale up
        </text>
        <text
          x={W - pad.r - 8}
          y={H - pad.b - 8}
          fontSize="10"
          textAnchor="end"
          fill="var(--color-danger)"
        >
          Costly and weak · fix or cut
        </text>
        <text x={pad.l} y={H - 8} fontSize="10" fill="var(--color-foreground-muted)">
          ₹0
        </text>
        <text
          x={W - pad.r}
          y={H - 8}
          fontSize="10"
          textAnchor="end"
          fill="var(--color-foreground-muted)"
        >
          ₹{Math.round(maxX).toLocaleString('en-IN')} per lead →
        </text>
        <text x={6} y={pad.t + 4} fontSize="10" fill="var(--color-foreground-muted)">
          {Math.round(maxY)}%
        </text>
        <text x={6} y={H - pad.b} fontSize="10" fill="var(--color-foreground-muted)">
          0%
        </text>
        {pts.map((p) => {
          const r = 8 + (p.leads / maxLeads) * 14
          const cx = x(p.perLead as number)
          const cy = y(p.visitRate)
          return (
            <g key={p.channel.id}>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="var(--color-info-soft)"
                stroke="var(--color-brand)"
                strokeWidth="1.2"
              >
                <title>{`${p.channel.name}: ₹${p.perLead} per lead, ${p.visitRate}% visit, ${p.leads} leads`}</title>
              </circle>
              <text
                x={cx}
                y={cy - r - 4}
                fontSize="10"
                fontWeight="600"
                textAnchor="middle"
                fill="var(--color-foreground-ink)"
              >
                {p.channel.name} · ₹{(p.perLead as number).toLocaleString('en-IN')},{' '}
                {Math.round(p.visitRate)}%
              </text>
            </g>
          )
        })}
      </svg>
      <p className="text-caption text-foreground-muted">
        Across: cost per lead. Up: share of leads that visit the site. Bubble size: number of leads.
        Dashed lines are the averages. Channels with no spend are left out.
      </p>
    </div>
  )
}
