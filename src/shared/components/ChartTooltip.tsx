import type { ReactNode } from 'react'

/**
 * Hover card for charts: medium-size text on a floating white card, placed just above the
 * pointer. Position is in px relative to the chart's (position: relative) container.
 */
export default function ChartTooltip({
  x,
  y,
  title,
  color,
  rows,
}: {
  x: number
  y: number
  title: string
  /** swatch colour shown beside the title */
  color?: string
  /** label / value pairs */
  rows: readonly (readonly [string, ReactNode])[]
}) {
  return (
    <div
      className="chart-tip anim-fade pointer-events-none absolute z-20 min-w-[180px] rounded-[12px] px-[14px] py-[10px]"
      style={{ left: x, top: y, transform: 'translate(-50%, calc(-100% - 14px))' }}
      role="status"
    >
      <div className="flex items-center gap-2 text-[15px] leading-[20px] font-bold text-[#12201c]">
        {color && (
          <span
            className="h-[10px] w-[10px] shrink-0 rounded-[3px]"
            style={{ background: color }}
          />
        )}
        {title}
      </div>
      <dl className="mt-[6px] flex flex-col gap-[3px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4">
            <dt className="text-[13px] text-[#5f6d68]">{k}</dt>
            <dd className="text-[14px] font-semibold tabular-nums text-[#12201c]">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
