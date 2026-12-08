/**
 * The generated plan from above, drawn like an architect's presentation plan: solid black walls,
 * glazed windows, doors with their swing, furniture in fine line, rugs stippled, bathrooms tiled,
 * and serif room names. Units are feet.
 */
import { useId, type ReactNode } from 'react'
import { OUTER, type Opening } from './architecture'
import { labelSize, labelSpot, type Item } from './furniture'
import { feet } from './layout'
import { inward, type Scene } from './scene'

const INK = '#1b1b1b'
const LINE = 0.07
const SERIF = 'Georgia, "Times New Roman", serif'
const MARGIN = 4

/** Shared stroke for furniture outlines. */
const ink = { stroke: INK, strokeWidth: LINE, strokeLinejoin: 'round' as const }

function Plant({ x = 0, y = 0, r = 0.7 }: { x?: number; y?: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 51, 103, 154, 206, 257, 309].map((a) => (
        <ellipse
          key={a}
          cx={0}
          cy={-r * 0.55}
          rx={r * 0.22}
          ry={r * 0.5}
          transform={`rotate(${a})`}
          fill="#fff"
          {...ink}
        />
      ))}
      <circle r={r * 0.3} fill="#fff" {...ink} />
      <circle r={r * 0.12} fill={INK} />
    </g>
  )
}

/** One piece of furniture in its own frame: centred on 0,0, its back towards -y. */
function Symbol({
  item,
  ids,
}: {
  item: Item
  ids: { stipple: string; tiles: string; stripes: string }
}) {
  const { w, d } = item
  const L = -w / 2
  const T = -d / 2
  const box = (x: number, y: number, bw: number, bd: number, rx = 0.15, fill = '#fff') => (
    <rect x={x} y={y} width={bw} height={bd} rx={rx} fill={fill} {...ink} />
  )
  switch (item.type) {
    case 'bed': {
      const pw = (w - 1) / 2
      return (
        <>
          {box(L, T, w, d, 0.3)}
          {box(L, T, w, 0.45, 0.1)}
          {box(L + 0.3, T + 0.65, pw, 1.05, 0.35)}
          {box(L + 0.7 + pw, T + 0.65, pw, 1.05, 0.35)}
          {box(-w * 0.18, T + 1.35, w * 0.36, 0.75, 0.3)}
          <path d={`M${L} ${T + d * 0.38} H${-L}`} {...ink} />
          <path d={`M${L + 0.2} ${T + d * 0.42} H${-L - 0.2}`} {...ink} strokeWidth={LINE * 0.6} />
          <rect
            x={L}
            y={d / 2 - d * 0.22}
            width={w}
            height={d * 0.12}
            fill={`url(#${ids.stripes})`}
            {...ink}
          />
        </>
      )
    }
    case 'nightstand':
      return (
        <>
          {box(L, T, w, d, 0.1)}
          <circle r={Math.min(w, d) * 0.32} fill="#fff" {...ink} />
          <circle r={Math.min(w, d) * 0.12} fill="#fff" {...ink} />
          <path
            d={`M${-w * 0.32} 0 H${w * 0.32} M0 ${-d * 0.32} V${d * 0.32}`}
            {...ink}
            strokeWidth={LINE * 0.6}
          />
        </>
      )
    case 'wardrobe': {
      const bars = Math.max(2, Math.floor(w / 0.32))
      return (
        <>
          {box(L, T, w, d, 0.05)}
          <path d={`M${L} ${T + d * 0.82} H${-L}`} {...ink} />
          {Array.from({ length: bars }, (_, i) => {
            const x = L + ((i + 0.5) * w) / bars
            return (
              <path
                key={i}
                d={`M${x} ${T + 0.15} V${T + d * 0.72}`}
                {...ink}
                strokeWidth={LINE * 0.55}
              />
            )
          })}
          <path d={`M0 ${T} V${-T}`} {...ink} />
        </>
      )
    }
    case 'rug':
      return (
        <rect
          x={L}
          y={T}
          width={w}
          height={d}
          fill={`url(#${ids.stipple})`}
          stroke="#9a9a9a"
          strokeWidth={0.05}
        />
      )
    case 'sofa': {
      const arm = 0.7
      const seat = (w - arm * 2) / 3
      return (
        <>
          {box(L, T, w, d, 0.4)}
          {box(L + arm, T, w - arm * 2, 0.85, 0.2)}
          {[0, 1, 2].map((i) => (
            <g key={i}>{box(L + arm + i * seat, T + 0.85, seat, d - 0.95, 0.2)}</g>
          ))}
          {[0.25, 0.75].map((f) => (
            <rect
              key={f}
              x={L + w * f - 0.45}
              y={T + 0.35}
              width={0.9}
              height={0.9}
              rx={0.15}
              transform={`rotate(20 ${L + w * f} ${T + 0.8})`}
              fill="#fff"
              {...ink}
            />
          ))}
        </>
      )
    }
    case 'armchair':
      return (
        <>
          {box(L, T, w, d, 0.6)}
          <path
            d={`M${L + 0.35} ${T + 0.9} Q0 ${T - 0.1} ${-L - 0.35} ${T + 0.9}`}
            fill="none"
            {...ink}
          />
          {box(L + 0.5, T + 0.9, w - 1, d - 1.3, 0.3)}
        </>
      )
    case 'coffeeTable':
      return (
        <>
          {box(L, T, w, d, 0.1)}
          {box(L + 0.2, T + 0.2, w - 0.4, d - 0.4, 0.05)}
          <Plant r={0.55} />
        </>
      )
    case 'tvUnit':
      return (
        <>
          {box(L, T, w, d, 0.05)}
          <rect x={L + w * 0.12} y={T + 0.1} width={w * 0.76} height={0.22} fill={INK} />
          <Plant x={L + 0.55} y={0.15} r={0.45} />
        </>
      )
    case 'floorLamp':
      return (
        <>
          <circle r={w * 0.45} fill="#fff" {...ink} />
          <circle r={w * 0.18} fill="#fff" {...ink} />
        </>
      )
    case 'dining': {
      const tw = (item.seats ?? 6) === 6 ? w - 2.6 : w - 0.4
      const td = 3.2
      const chair = (cx: number, cy: number, angle: number) => (
        <g key={`${cx}-${cy}`} transform={`translate(${cx} ${cy}) rotate(${angle})`}>
          <rect x={-0.65} y={-0.6} width={1.3} height={1.2} rx={0.3} fill="#fff" {...ink} />
          <path d="M-0.55 0.45 Q0 0.75 0.55 0.45" fill="none" {...ink} />
        </g>
      )
      const xs = (item.seats ?? 6) === 6 ? [-tw / 4, tw / 4] : [0]
      return (
        <>
          {xs.map((x) => chair(x, -td / 2 - 0.75, 180))}
          {xs.map((x) => chair(x, td / 2 + 0.75, 0))}
          {(item.seats ?? 6) === 6 && (
            <>
              {chair(-tw / 2 - 0.75, 0, 90)}
              {chair(tw / 2 + 0.75, 0, 270)}
            </>
          )}
          {box(-tw / 2, -td / 2, tw, td, 0.08)}
          {xs.flatMap((x) => [
            <circle key={`p${x}a`} cx={x} cy={-td / 2 + 0.6} r={0.38} fill="#fff" {...ink} />,
            <circle key={`p${x}b`} cx={x} cy={td / 2 - 0.6} r={0.38} fill="#fff" {...ink} />,
          ])}
          <Plant r={0.6} />
        </>
      )
    }
    case 'counter':
      return <rect x={L} y={T} width={w} height={d} fill={`url(#${ids.stipple})`} {...ink} />
    case 'sink':
      return (
        <>
          {box(L, T + 0.1, w / 2 - 0.08, d - 0.3, 0.25)}
          {box(0.08, T + 0.1, w / 2 - 0.08, d - 0.3, 0.25)}
          <circle cx={0} cy={T + 0.1} r={0.14} fill={INK} />
        </>
      )
    case 'hob':
      return (
        <>
          <rect x={L} y={T + 0.1} width={w} height={d - 0.2} rx={0.08} fill={INK} />
          {[
            [-0.45, -0.35],
            [0.45, -0.35],
            [-0.45, 0.35],
            [0.45, 0.35],
          ].map(([x, y]) => (
            <circle
              key={`${x}${y}`}
              cx={x}
              cy={y + 0.05}
              r={0.27}
              fill="none"
              stroke="#fff"
              strokeWidth={LINE}
            />
          ))}
        </>
      )
    case 'fridge':
      return (
        <>
          {box(L, T, w, d, 0.1)}
          <path
            d={`M${L} ${T + d * 0.78} H${-L} M${L + w * 0.45} ${T + d * 0.78} V${-T}`}
            {...ink}
          />
        </>
      )
    case 'shower':
      return (
        <>
          <rect x={L} y={T} width={w} height={d} fill={`url(#${ids.tiles})`} {...ink} />
          <path d={`M${L + 0.2} ${-T - 0.2} L${-L - 0.2} ${T + 0.2}`} {...ink} />
          <circle cx={-L - 0.5} cy={T + 0.5} r={0.25} fill="#fff" {...ink} />
          <circle r={0.12} fill={INK} />
        </>
      )
    case 'wc':
      return (
        <>
          {box(-w * 0.4, T, w * 0.8, 0.6, 0.1)}
          <ellipse
            cx={0}
            cy={T + 0.6 + (d - 0.6) / 2}
            rx={w * 0.38}
            ry={(d - 0.6) / 2}
            fill="#fff"
            {...ink}
          />
          <ellipse
            cx={0}
            cy={T + 0.6 + (d - 0.6) / 2}
            rx={w * 0.22}
            ry={(d - 0.6) / 2.8}
            fill="#fff"
            {...ink}
          />
        </>
      )
    case 'vanity':
      return (
        <>
          {box(L, T, w, d, 0.1)}
          <ellipse cx={0} cy={0.1} rx={w * 0.28} ry={d * 0.28} fill="#fff" {...ink} />
          <circle cx={0} cy={T + 0.25} r={0.1} fill={INK} />
        </>
      )
    case 'plant':
      return <Plant r={Math.min(w, d) * 0.5} />
    case 'planter':
      return (
        <>
          {box(L, T, w, d, 0.1)}
          {[-0.3, 0, 0.3].map((f) => (
            <Plant key={f} x={f * w} r={Math.min(0.75, d * 0.6)} />
          ))}
        </>
      )
    case 'desk':
      return (
        <>
          {box(L, T, w, d * 0.6, 0.08)}
          {box(-0.7, T + d * 0.6 + 0.1, 1.4, 1.2, 0.35)}
          <rect x={L + 0.3} y={T + 0.25} width={1.2} height={0.8} fill="#fff" {...ink} />
        </>
      )
    case 'shelf':
      return (
        <>
          {box(L, T, w, d, 0.05)}
          {[0.25, 0.5, 0.75].map((f) => (
            <path key={f} d={`M${L + w * f} ${T} V${-T}`} {...ink} strokeWidth={LINE * 0.6} />
          ))}
        </>
      )
    case 'console':
      return (
        <>
          {box(L, T, w, d, 0.08)}
          <Plant x={w * 0.25} r={0.45} />
        </>
      )
    case 'washer':
      return (
        <>
          {box(L, T, w, d, 0.15)}
          <circle r={Math.min(w, d) * 0.32} fill="#fff" {...ink} />
        </>
      )
    case 'bistro':
      return (
        <>
          {[-1, 1].map((s) => (
            <circle key={s} cx={s * (w / 2 - 0.55)} cy={0} r={0.55} fill="#fff" {...ink} />
          ))}
          <circle r={0.9} fill="#fff" {...ink} />
        </>
      )
  }
}

/** A door's leaf and swing, or the glazing of a window or slider, in its gap in the wall. */
function OpeningMark({ o }: { o: Opening }) {
  const [nx, ny] = inward(o.side)
  const along = o.axis === 'h' ? ([1, 0] as const) : ([0, 1] as const)
  const at = (t: number, n = 0): [number, number] =>
    o.axis === 'h' ? [t, o.at + n] : [o.at + n, t]
  if (o.type === 'door' || o.type === 'entrance') {
    const width = o.to - o.from
    const hinge = at(o.hinge === 'from' ? o.from : o.to)
    const free = at(o.hinge === 'from' ? o.to : o.from)
    const leaf: [number, number] = [hinge[0] + nx * width, hinge[1] + ny * width]
    const a = [leaf[0] - hinge[0], leaf[1] - hinge[1]]
    const b = [free[0] - hinge[0], free[1] - hinge[1]]
    const sweep = a[0] * b[1] - a[1] * b[0] > 0 ? 1 : 0
    // The arrow outside the main door points in.
    const mid = at((o.from + o.to) / 2)
    return (
      <g>
        <path
          d={`M${hinge[0]} ${hinge[1]} L${leaf[0]} ${leaf[1]}`}
          stroke={INK}
          strokeWidth={LINE * 1.6}
        />
        <path
          d={`M${leaf[0]} ${leaf[1]} A${width} ${width} 0 0 ${sweep} ${free[0]} ${free[1]}`}
          fill="none"
          stroke={INK}
          strokeWidth={LINE}
        />
        {o.type === 'entrance' && (
          <path
            d={`M${mid[0] - nx * 1.2 - along[0] * 0.55} ${mid[1] - ny * 1.2 - along[1] * 0.55} L${mid[0] - nx * 0.75} ${mid[1] - ny * 0.75} L${mid[0] - nx * 1.2 + along[0] * 0.55} ${mid[1] - ny * 1.2 + along[1] * 0.55} Z`}
            fill={INK}
          />
        )}
      </g>
    )
  }
  if (o.type === 'window' || o.type === 'slider') {
    const t = o.type === 'window' ? OUTER : 0.4
    const [x, y] = at(o.from, -t / 2)
    const [w, h] = o.axis === 'h' ? [o.to - o.from, t] : [t, o.to - o.from]
    const glass = (offset: number) => {
      const [x1, y1] = at(o.from, offset)
      const [x2, y2] = at(o.to, offset)
      return (
        <path key={offset} d={`M${x1} ${y1} L${x2} ${y2}`} stroke={INK} strokeWidth={LINE * 0.7} />
      )
    }
    return (
      <g>
        <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={INK} strokeWidth={LINE} />
        {glass(-t * 0.12)}
        {glass(t * 0.12)}
      </g>
    )
  }
  return null
}

export default function FloorPlan2D({ scene, title }: { scene: Scene; title: string }) {
  const { layout, arch, items } = scene
  const { width, depth, rooms } = layout
  const uid = useId().replace(/:/g, '')
  const ids = { stipple: `stipple${uid}`, tiles: `tiles${uid}`, stripes: `stripes${uid}` }
  const draw = (item: Item, key: number): ReactNode => (
    <g key={key} transform={`translate(${item.x} ${item.y}) rotate(${item.rot})`}>
      <Symbol item={item} ids={ids} />
    </g>
  )
  const flatFirst = [...items].sort((a, b) => Number(b.type === 'rug') - Number(a.type === 'rug'))
  return (
    <svg
      role="img"
      aria-label={title}
      viewBox={`${-MARGIN} ${-MARGIN} ${width + MARGIN * 2} ${depth + MARGIN * 2}`}
      className="mx-auto h-auto w-full max-w-[760px] rounded-card bg-white"
    >
      <defs>
        <pattern id={ids.stipple} width="0.6" height="0.6" patternUnits="userSpaceOnUse">
          <circle cx="0.15" cy="0.15" r="0.045" fill="#8a8a8a" />
          <circle cx="0.45" cy="0.42" r="0.035" fill="#a0a0a0" />
        </pattern>
        <pattern id={ids.tiles} width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M1 0H0V1" fill="none" stroke="#c8c8c8" strokeWidth="0.04" />
        </pattern>
        <pattern id={ids.stripes} width="0.3" height="0.3" patternUnits="userSpaceOnUse">
          <path d="M0 0.15H0.3" stroke="#6a6a6a" strokeWidth="0.05" />
        </pattern>
      </defs>

      <rect x={0} y={0} width={width} height={depth} fill="#fff" />
      {rooms.map(
        (r) =>
          r.kind === 'bathroom' && (
            <rect
              key={`floor-${r.name}`}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.d}
              fill={`url(#${ids.tiles})`}
            />
          ),
      )}
      {flatFirst.map(draw)}

      {arch.walls.map((w, i) => {
        const [x, y, ww, hh] =
          w.axis === 'h'
            ? [w.from, w.at - w.thick / 2, w.to - w.from, w.thick]
            : [w.at - w.thick / 2, w.from, w.thick, w.to - w.from]
        return w.low ? (
          <g key={i}>
            <rect x={x} y={y} width={ww} height={hh} fill="#fff" stroke={INK} strokeWidth={LINE} />
            <path
              d={w.axis === 'h' ? `M${x} ${w.at} H${x + ww}` : `M${w.at} ${y} V${y + hh}`}
              stroke={INK}
              strokeWidth={LINE * 0.6}
            />
          </g>
        ) : (
          <rect key={i} x={x} y={y} width={ww} height={hh} fill={INK} />
        )
      })}
      {arch.openings.map((o, i) => (
        <OpeningMark key={i} o={o} />
      ))}

      {rooms.map((r, i) => {
        const size = labelSize(r)
        const spot = labelSpot(
          r,
          items.filter((it) => it.room === i),
          size,
        )
        return (
          <text
            key={`label-${r.name}`}
            x={spot.x}
            y={spot.y}
            textAnchor="middle"
            fontFamily={SERIF}
            fontSize={size}
            fill={INK}
            stroke="#fff"
            strokeWidth={size * 0.3}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            <tspan x={spot.x} fontWeight={700}>
              {r.name}
            </tspan>
            <tspan x={spot.x} dy={size * 1.15} fontSize={size * 0.7} fill="#555">
              {r.sqft} sq ft
            </tspan>
          </text>
        )
      })}

      {/* Overall dimensions, outside the plan. */}
      <g stroke="#8a8a8a" strokeWidth={0.05} fontSize={0.75} fill="#6a6a6a" fontFamily={SERIF}>
        <path d={`M0 -2.4 H${width} M0 -2.8 V-2 M${width} -2.8 V-2`} />
        <text x={width / 2} y={-2.8} textAnchor="middle" stroke="none">
          {feet(width)}
        </text>
        <path d={`M-2.4 0 V${depth} M-2.8 0 H-2 M-2.8 ${depth} H-2`} />
        <text
          x={-2.8}
          y={depth / 2}
          textAnchor="middle"
          stroke="none"
          transform={`rotate(-90 -2.8 ${depth / 2})`}
        >
          {feet(depth)}
        </text>
      </g>
    </svg>
  )
}
