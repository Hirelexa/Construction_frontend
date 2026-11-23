import { useState } from 'react'
import type { ChannelStat } from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import { inr, pct } from '@shared/utils/format'

const RETURNED = 'var(--color-chart-booked)'
const NOTHING = 'var(--color-danger)'

/** Curved band from (x0, y0..y0+h0) to (x1, y1..y1+h1). */
function ribbon(x0: number, y0: number, h0: number, x1: number, y1: number, h1: number) {
  const mx = (x0 + x1) / 2
  return `M${x0} ${y0} C${mx} ${y0} ${mx} ${y1} ${x1} ${y1} L${x1} ${y1 + h1} C${mx} ${y1 + h1} ${mx} ${y0 + h0} ${x0} ${y0 + h0} Z`
}

/**
 * "Where the money goes": every rupee of the period's spend, from the total on the left,
 * through each paid channel, into "returned bookings" or "nothing back yet" on the right.
 * Band thickness is spend. Channels without spend (walk-ins, referrals) are left out.
 */
export default function SpendFlow({ stats }: { stats: readonly ChannelStat[] }) {
  // channel under the pointer: lifted, its ribbons highlighted, details shown in a card
  const [hot, setHot] = useState<string | null>(null)
  const W = 790
  const pad = 20
  const minBand = 13 // keeps every channel label readable
  const paid = stats.filter((s) => s.spend > 0)
  const total = paid.reduce((a, s) => a + s.spend, 0)
  if (total === 0) {
    return (
      <p className="py-10 text-center text-body text-foreground-muted">
        No spend recorded in this period.
      </p>
    )
  }
  const withBk = paid.filter((s) => s.bookings > 0).sort((a, b) => b.spend - a.spend)
  const noBk = paid.filter((s) => s.bookings === 0).sort((a, b) => b.spend - a.spend)
  const order = [...withBk, ...noBk]
  const gap = 5
  const usable = 300
  const hOf = (v: number) => Math.max(minBand, (v / total) * usable)
  const xL = 92
  const wN = 14
  const xC = 330
  const xR = 590

  // channel bars, paying channels grouped at the top
  const lay = order.map((s, i) => {
    const y =
      pad +
      order.slice(0, i).reduce((a, p) => a + hOf(p.spend) + gap, 0) +
      (s.bookings === 0 && withBk.length ? 26 : 0)
    return { s, y, h: hOf(s.spend) }
  })
  const sumBk = withBk.reduce((a, s) => a + s.spend, 0)
  const sumNo = total - sumBk
  const hBk = withBk.reduce((a, s) => a + hOf(s.spend), 0) + gap * Math.max(0, withBk.length - 1)
  const hNo = noBk.reduce((a, s) => a + hOf(s.spend), 0) + gap * Math.max(0, noBk.length - 1)
  const yBk = pad
  const yNo = withBk.length ? pad + hBk + gap + 26 : pad

  // source column stacks channels in the same order, without the outcome gap
  const sourceY = order.map((_, i) =>
    order.slice(0, i).reduce((a, p) => a + hOf(p.spend) + gap, pad),
  )
  const outY = lay.map((o) => {
    const group = o.s.bookings > 0 ? withBk : noBk
    const start = o.s.bookings > 0 ? yBk : yNo
    return group.slice(0, group.indexOf(o.s)).reduce((a, p) => a + hOf(p.spend) + gap, start)
  })
  const sourceH = sourceY.length ? sourceY[sourceY.length - 1] + lay[lay.length - 1].h - pad : 0
  const H = Math.max(yNo + hNo, yBk + hBk, pad + sourceH) + pad
  const color = (s: ChannelStat) => (s.bookings > 0 ? RETURNED : NOTHING)
  const xT = xR + wN + 12

  const hotLay = lay.find((o) => o.s.channel.id === hot)
  const ribbonOpacity = (id: string, base: number) =>
    hot === null ? base : hot === id ? Math.min(0.6, base * 2.4) : base * 0.35

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Marketing spend of ${inr(total)}: ${inr(sumBk)} through channels that produced bookings, ${inr(sumNo)} with nothing back yet`}
        className="h-auto w-full"
      >
        <defs>
          <linearGradient id="spend-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--color-brand)' }} />
            <stop offset="1" style={{ stopColor: RETURNED }} />
          </linearGradient>
        </defs>

        {/* total spend -> channel */}
        {lay.map((o, i) => (
          <path
            key={`in-${o.s.channel.id}`}
            d={ribbon(xL + wN, sourceY[i], o.h, xC, o.y, o.h)}
            style={{ fill: color(o.s) }}
            fillOpacity={ribbonOpacity(o.s.channel.id, 0.18)}
            className="transition-[fill-opacity] duration-200"
            onMouseEnter={() => setHot(o.s.channel.id)}
            onMouseLeave={() => setHot(null)}
          />
        ))}
        {/* channel -> outcome */}
        {lay.map((o, i) => (
          <path
            key={`out-${o.s.channel.id}`}
            d={ribbon(xC + wN, o.y, o.h, xR, outY[i], o.h)}
            style={{ fill: color(o.s) }}
            fillOpacity={ribbonOpacity(o.s.channel.id, 0.26)}
            className="transition-[fill-opacity] duration-200"
            onMouseEnter={() => setHot(o.s.channel.id)}
            onMouseLeave={() => setHot(null)}
          />
        ))}

        {/* source node */}
        <rect x={xL} y={pad} width={wN} height={sourceH} rx="4" fill="url(#spend-grad)" />
        <text
          x={xL - 10}
          y={pad + sourceH / 2 - 6}
          textAnchor="end"
          fontSize="12"
          fontWeight="700"
          style={{ fill: 'var(--color-foreground-ink)' }}
        >
          Spend
        </text>
        <text
          x={xL - 10}
          y={pad + sourceH / 2 + 11}
          textAnchor="end"
          fontSize="13"
          fontWeight="800"
          style={{ fill: 'var(--color-brand)' }}
        >
          {inr(total)}
        </text>

        {/* channel nodes */}
        {lay.map((o) => (
          <g
            key={`node-${o.s.channel.id}`}
            className={cn('flow-node cursor-default', hot === o.s.channel.id && 'is-up')}
            onMouseEnter={() => setHot(o.s.channel.id)}
            onMouseLeave={() => setHot(null)}
          >
            {/* invisible hit area covering the bar and its label */}
            <rect x={xC - 4} y={o.y - 2} width={190} height={o.h + 4} fill="transparent" />
            <rect
              x={xC}
              y={o.y}
              width={wN}
              height={o.h}
              rx="3"
              style={{ fill: color(o.s) }}
              fillOpacity="0.9"
            ></rect>
            <text
              x={xC + wN + 8}
              y={o.y + o.h / 2 + 4}
              fontSize="11"
              fontWeight={hot === o.s.channel.id ? 700 : 400}
              style={{
                fill:
                  hot === o.s.channel.id
                    ? 'var(--color-foreground-ink)'
                    : 'var(--color-foreground-body)',
              }}
            >
              {o.s.channel.name}
            </text>
          </g>
        ))}

        {/* outcome nodes */}
        {withBk.length > 0 && (
          <g>
            <rect x={xR} y={yBk} width={wN} height={hBk} rx="4" style={{ fill: RETURNED }} />
            <text
              x={xT}
              y={yBk + hBk / 2 - 5}
              fontSize="11.5"
              fontWeight="700"
              style={{ fill: RETURNED }}
            >
              Returned bookings
            </text>
            <text
              x={xT}
              y={yBk + hBk / 2 + 12}
              fontSize="13"
              fontWeight="800"
              style={{ fill: 'var(--color-foreground-ink)' }}
            >
              {inr(sumBk)}
            </text>
          </g>
        )}
        {noBk.length > 0 && (
          <g>
            <rect x={xR} y={yNo} width={wN} height={hNo} rx="4" style={{ fill: NOTHING }} />
            <text
              x={xT}
              y={yNo + hNo / 2 - 5}
              fontSize="11.5"
              fontWeight="700"
              style={{ fill: NOTHING }}
            >
              Nothing back yet
            </text>
            <text
              x={xT}
              y={yNo + hNo / 2 + 12}
              fontSize="13"
              fontWeight="800"
              style={{ fill: 'var(--color-foreground-ink)' }}
            >
              {inr(sumNo)}
            </text>
          </g>
        )}
      </svg>
      {hotLay && (
        <div
          className="pointer-events-none absolute z-10"
          style={{
            left: `${((xC - 14) / W) * 100}%`,
            top: `${Math.min(0.8, Math.max(0.2, (hotLay.y + hotLay.h / 2) / H)) * 100}%`,
            transform: 'translate(-100%, -50%)',
          }}
        >
          <ChannelCard s={hotLay.s} />
        </div>
      )}
    </div>
  )
}

/** Floating details for the hovered channel: spend, enquiries, site visits, bookings. */
function ChannelCard({ s }: { s: ChannelStat }) {
  const returned = s.bookings > 0
  const rows: [string, string, string][] = [
    ['Money spent', inr(s.spend), s.perLead ? `${inr(s.perLead)} per enquiry` : ''],
    ['Enquiries', String(s.leads), 'people who responded'],
    ['Site visits', String(s.visits), `${pct(s.visits, s.leads)}% of enquiries`],
    [
      'Bookings',
      String(s.bookings),
      s.bookings ? `${inr(Math.round(s.spend / s.bookings))} per booking` : 'none yet',
    ],
  ]
  return (
    <div className="flow-card anim-pop w-[230px] rounded-[12px] px-[14px] py-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] leading-[20px] font-bold text-[#12201c]">
          {s.channel.name}
        </span>
        <span
          className="rounded-full px-2 py-[1px] text-[11px] font-semibold"
          style={{
            color: returned ? '#1f7a58' : '#b3261e',
            background: returned ? '#e2f3eb' : '#fcebe8',
          }}
        >
          {returned ? 'Returned' : 'No booking yet'}
        </span>
      </div>
      <dl className="mt-2 flex flex-col gap-[6px]">
        {rows.map(([k, v, note]) => (
          <div key={k} className="flex items-baseline justify-between gap-3">
            <dt className="text-[12px] text-[#66746f]">{k}</dt>
            <dd className="text-right">
              <span className="text-[13.5px] font-bold tabular-nums text-[#12201c]">{v}</span>
              {note && <span className="block text-[10.5px] text-[#8a958f]">{note}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
