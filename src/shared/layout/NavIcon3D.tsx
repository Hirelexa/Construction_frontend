import type { JSX } from 'react'

/**
 * Main-navigation icons as small isometric 3D models built from cubes (after the
 * "Graphite & Brass" reference dashboard). Each cube has a light top, a mid right face and a
 * dark left face. Colours come from the active palette: brand (I), secondary (C),
 * positive (G) and warm accent (A), so the icons follow the colour theme.
 */

type Tone = { t: string; r: string; l: string }
const tone = (base: string): Tone => ({
  t: `color-mix(in srgb, ${base} 68%, white)`,
  r: base,
  l: `color-mix(in srgb, ${base} 58%, black)`,
})
const I = tone('var(--color-brand)')
const C = tone('var(--ico-b)')
const G = tone('var(--ico-c)')
const A = tone('var(--ico-d)')

/** Isometric cube: (cx, cy) is the bottom-front corner, w the half-width, h the height. */
function Cube({ cx, cy, w, h, c }: { cx: number; cy: number; w: number; h: number; c: Tone }) {
  const T = `${cx},${cy - h - w * 0.5}`
  const R = `${cx + w},${cy - h}`
  const B = `${cx},${cy - h + w * 0.5}`
  const L = `${cx - w},${cy - h}`
  const BR = `${cx + w},${cy}`
  const BB = `${cx},${cy + w * 0.5}`
  const BL = `${cx - w},${cy}`
  return (
    <>
      <polygon points={`${L} ${T} ${R} ${B}`} style={{ fill: c.t }} />
      <polygon points={`${L} ${B} ${BB} ${BL}`} style={{ fill: c.l }} />
      <polygon points={`${B} ${R} ${BR} ${BB}`} style={{ fill: c.r }} />
    </>
  )
}

const Dashboard = () => (
  <>
    <Cube cx={24} cy={16} w={8} h={5} c={I} />
    <Cube cx={14} cy={27} w={7} h={4} c={C} />
    <Cube cx={34} cy={27} w={7} h={4} c={C} />
    <Cube cx={24} cy={38} w={8} h={5} c={I} />
  </>
)

const Marketing = () => (
  <>
    <path
      d="M31 14 A14 14 0 0 1 31 34"
      fill="none"
      strokeWidth="2.4"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-b) 70%, white)` }}
      opacity=".9"
    />
    <path
      d="M36 9 A20 20 0 0 1 36 39"
      fill="none"
      strokeWidth="2.2"
      strokeLinecap="round"
      style={{ stroke: 'var(--ico-b)' }}
      opacity=".55"
    />
    <polygon points="8,24 22,15 22,33" style={{ fill: I.t }} />
    <polygon points="8,24 22,33 22,38 8,28" style={{ fill: I.l }} />
    <Cube cx={22} cy={30} w={6} h={10} c={I} />
  </>
)

const Campaign = () => (
  <>
    <Cube cx={24} cy={40} w={11} h={5} c={C} />
    <path
      d="M24 33 V8"
      strokeWidth="2.2"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 55%, black)` }}
    />
    <polygon points="25,8 41,11 39,15.5 41,20 25,21" style={{ fill: I.r }} />
    <polygon points="25,8 41,11 39,15.5 25,14.5" style={{ fill: I.t }} />
  </>
)

const Sales = () => (
  <>
    <Cube cx={12} cy={38} w={6} h={7} c={C} />
    <Cube cx={24} cy={38} w={6} h={14} c={I} />
    <Cube cx={36} cy={38} w={6} h={22} c={G} />
    <path
      d="M9 20 L22 12 L31 16 L41 6"
      fill="none"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
    <polygon
      points="41,6 34,6.5 40,12"
      style={{ fill: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const WINDOWS: [number, number][] = [
  [10, 29],
  [16, 31],
  [10, 35],
  [26, 19],
  [32, 21],
  [26, 25],
  [32, 27],
  [26, 31],
]
const Inventory = () => (
  <>
    <Cube cx={15} cy={40} w={7} h={16} c={I} />
    <Cube cx={31} cy={40} w={7} h={26} c={C} />
    <g opacity=".5" style={{ fill: 'var(--color-canvas)' }}>
      {WINDOWS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="3.4" height="3" rx="1" />
      ))}
    </g>
  </>
)

const Finance = () => (
  <>
    {[0, 1, 2].map((i) => {
      const cy = 36 - i * 8
      const c = i === 2 ? G : I
      return (
        <g key={i}>
          <ellipse cx="24" cy={cy + 4} rx="13" ry="6.2" style={{ fill: c.l }} />
          <rect x="11" y={cy - 1} width="26" height="5" style={{ fill: c.r }} />
          <ellipse cx="24" cy={cy - 1} rx="13" ry="6.2" style={{ fill: c.t }} />
        </g>
      )
    })}
    {/* rupee mark, drawn as strokes so it adds no text to the link */}
    <path
      d="M20.2 15.6 H27.8 M20.2 17.9 H27.8 M21.6 15.6 C25.6 15.6 25.6 20.2 21.6 20.2 H20.6 L26.2 24.4"
      fill="none"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: 'color-mix(in srgb, var(--ico-c) 30%, black)' }}
    />
  </>
)

const Owners = () => (
  <>
    <polygon points="24,6 42,19 24,26 6,19" style={{ fill: A.t }} />
    <polygon points="6,19 24,26 24,33 6,26" style={{ fill: A.l }} />
    <polygon points="24,26 42,19 42,26 24,33" style={{ fill: A.r }} />
    <Cube cx={24} cy={41} w={10} h={6} c={I} />
    <rect
      x="21"
      y="33"
      width="6"
      height="8"
      rx="1.5"
      opacity=".45"
      style={{ fill: 'var(--color-canvas)' }}
    />
  </>
)

const Partners = () => (
  <>
    <Cube cx={13} cy={34} w={7} h={14} c={C} />
    <Cube cx={35} cy={34} w={7} h={14} c={G} />
    <Cube cx={24} cy={40} w={7} h={7} c={I} />
    <path
      d="M17 16 L24 20 L31 16"
      fill="none"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const ICONS: Record<string, () => JSX.Element> = {
  dashboard: Dashboard,
  marketing: Marketing,
  campaign: Campaign,
  sales: Sales,
  inventory: Inventory,
  finance: Finance,
  owners: Owners,
  partners: Partners,
}

export default function NavIcon3D({ id }: { id: string }) {
  const Icon = ICONS[id] ?? Dashboard
  return (
    <svg
      viewBox="0 0 48 48"
      aria-hidden="true"
      className="nav-ico3d h-[30px] w-[30px] shrink-0 overflow-visible"
    >
      <Icon />
    </svg>
  )
}
