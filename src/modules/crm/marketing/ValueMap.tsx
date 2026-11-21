/** One channel on the map. `visitRate` is a percentage (0 to 100). */
export type Point = {
  id: string
  name: string
  leads: number
  perLead: number | null
  visitRate: number
}

type Box = { x: number; y: number; w: number; h: number }

const overlaps = (a: Box, b: Box, gap = 2) =>
  a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y

const FONT = 11
const CHAR_W = 6.3 // rough width of one semibold character at FONT size
const LABEL_H = 13

/** Bubble chart: x = cost per lead, y = share of leads that visit, bubble size = number of leads. */
export default function ValueMap({ stats }: { stats: readonly Point[] }) {
  const pts = stats.filter((s) => s.perLead && s.leads > 0)
  const W = 900
  const H = 340
  const pad = { l: 44, r: 24, t: 20, b: 40 }
  const maxX = Math.max(1000, ...pts.map((p) => p.perLead as number)) * 1.15
  const maxY = Math.max(20, ...pts.map((p) => p.visitRate)) * 1.2
  const maxLeads = Math.max(1, ...pts.map((p) => p.leads))
  const x = (v: number) => pad.l + (v / maxX) * (W - pad.l - pad.r)
  const y = (v: number) => H - pad.b - (v / maxY) * (H - pad.t - pad.b)
  const avgCost = pts.reduce((s, p) => s + (p.perLead as number), 0) / (pts.length || 1)
  const avgVisit = pts.reduce((s, p) => s + p.visitRate, 0) / (pts.length || 1)

  const bubbles = pts.map((p) => ({
    p,
    r: 6 + (p.leads / maxLeads) * 10,
    cx: x(p.perLead as number),
    cy: y(p.visitRate),
  }))

  // Place each label where it does not cover another label, another bubble, or the caption.
  const plot: Box = {
    x: pad.l + 2,
    y: pad.t + 2,
    w: W - pad.l - pad.r - 4,
    h: H - pad.t - pad.b - 4,
  }
  const caption: Box = { x: pad.l + 8, y: pad.t + 4, w: 31 * 6, h: 16 }
  const circles: Box[] = bubbles.map((b) => ({
    x: b.cx - b.r,
    y: b.cy - b.r,
    w: b.r * 2,
    h: b.r * 2,
  }))
  const placed: Box[] = [caption]
  const labels = [...bubbles]
    .sort((a, b) => b.r - a.r)
    .map((b) => {
      const text = b.p.name
      const w = text.length * CHAR_W
      const h = LABEL_H
      const g = 4
      const candidates: { box: Box; far: boolean }[] = []
      for (let k = 0; k <= 6; k++) {
        const s = k * 15
        const spots: [number, number][] = [
          [b.cx - w / 2, b.cy - b.r - g - h - s],
          [b.cx - w / 2, b.cy + b.r + g + s],
          [b.cx + b.r + g + s, b.cy - h / 2],
          [b.cx - b.r - g - s - w, b.cy - h / 2],
          [b.cx + b.r + g + s, b.cy - b.r - h - s],
          [b.cx - b.r - g - s - w, b.cy + b.r + s],
        ]
        for (const [px, py] of spots) {
          const box = {
            x: Math.min(Math.max(px, plot.x), plot.x + plot.w - w),
            y: Math.min(Math.max(py, plot.y), plot.y + plot.h - h),
            w,
            h,
          }
          candidates.push({ box, far: k > 0 })
        }
      }
      const free = candidates.find(
        ({ box }) =>
          !placed.some((o) => overlaps(box, o)) && !circles.some((c) => overlaps(box, c, 0)),
      )
      const pick = free ?? candidates[0]
      placed.push(pick.box)
      return { b, text, box: pick.box, far: pick.far }
    })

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
        <text x={pad.l + 10} y={pad.t + 16} fontSize={FONT} fill="var(--color-success)">
          Cheap and converting · scale up
        </text>
        <text x={W / 2} y={H - 10} fontSize={FONT} textAnchor="middle" fill="var(--color-danger)">
          Right side: costly and weak · fix or cut
        </text>
        <text x={pad.l} y={H - 10} fontSize={FONT} fill="var(--color-foreground-muted)">
          ₹0
        </text>
        <text
          x={W - pad.r}
          y={H - 10}
          fontSize={FONT}
          textAnchor="end"
          fill="var(--color-foreground-muted)"
        >
          ₹{Math.round(maxX).toLocaleString('en-IN')} per lead →
        </text>
        <text
          x={pad.l - 6}
          y={pad.t + 4}
          fontSize={FONT}
          textAnchor="end"
          fill="var(--color-foreground-muted)"
        >
          {Math.round(maxY)}%
        </text>
        <text
          x={pad.l - 6}
          y={H - pad.b}
          fontSize={FONT}
          textAnchor="end"
          fill="var(--color-foreground-muted)"
        >
          0%
        </text>
        {labels
          .filter((l) => l.far)
          .map((l) => (
            <line
              key={`lead-${l.b.p.id}`}
              x1={l.b.cx}
              y1={l.b.cy}
              x2={Math.min(Math.max(l.b.cx, l.box.x), l.box.x + l.box.w)}
              y2={Math.min(Math.max(l.b.cy, l.box.y), l.box.y + l.box.h)}
              stroke="var(--color-foreground-muted)"
              strokeOpacity="0.7"
            />
          ))}
        {bubbles.map(({ p, r, cx, cy }) => (
          <circle
            key={p.id}
            cx={cx}
            cy={cy}
            r={r}
            fill="var(--color-info-soft)"
            fillOpacity="0.8"
            stroke="var(--color-brand)"
            strokeWidth="1.2"
          >
            <title>{`${p.name}: ₹${(p.perLead as number).toLocaleString('en-IN')} per lead, ${Math.round(p.visitRate)}% visit, ${p.leads} leads`}</title>
          </circle>
        ))}
        {labels.map(({ b, text, box }) => (
          <text
            key={`label-${b.p.id}`}
            x={box.x}
            y={box.y + box.h - 3}
            fontSize={FONT}
            fontWeight="600"
            fill="var(--color-foreground-ink)"
          >
            {text}
          </text>
        ))}
      </svg>
      <p className="text-caption text-foreground-muted">
        Across: cost per lead. Up: share of leads that visit the site. Bubble size: number of leads.
        Dashed lines are the averages. Hover a bubble for its numbers. Channels with no spend are
        left out.
      </p>
    </div>
  )
}
