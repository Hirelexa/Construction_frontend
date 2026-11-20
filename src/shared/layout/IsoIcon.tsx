/**
 * Isometric 3D navigation icons: each section is a tiny model on a ground slab
 * (block board, hoarding, rising bars, towers, cash stacks, house).
 * Shading: top face = light, front-left face = base, front-right face = deep.
 */

type Tone = { light: string; base: string; deep: string }

const TONES: Record<string, Tone> = {
  dashboard: { light: '#b9e29a', base: '#6aa846', deep: '#4a8530' },
  marketing: { light: '#ffd9a0', base: '#f0a43c', deep: '#c97d1a' },
  sales: { light: '#a6e3ec', base: '#36a7bc', deep: '#1f7f93' },
  inventory: { light: '#d2ccf6', base: '#8676d8', deep: '#5e4fb4' },
  finance: { light: '#b7d6f8', base: '#4c8fdc', deep: '#2f6db8' },
  owners: { light: '#f9c9d5', base: '#e07893', deep: '#b9506c' },
}
const GROUND: Tone = { light: '#f3f8ee', base: '#d6e3c8', deep: '#bccfa9' }

const S = 1.55 // px per unit
const CX = 20
const CY = 20

/** Isometric projection of a 3D point (x → down-right, y → down-left, z → up). */
const p = (x: number, y: number, z: number) =>
  `${(CX + (x - y) * 0.866 * S).toFixed(2)},${(CY + (x + y) * 0.5 * S - z * S).toFixed(2)}`

type Box = { x: number; y: number; z?: number; a: number; b: number; h: number; tone?: Tone }

function BoxShape({ x, y, z = 0, a, b, h, tone }: Box & { tone: Tone }) {
  const t = z + h
  return (
    <g strokeLinejoin="round" stroke="rgb(0 0 0 / 0.10)" strokeWidth="0.4">
      {/* front-left face (+y side) */}
      <polygon
        points={[p(x, y + b, z), p(x + a, y + b, z), p(x + a, y + b, t), p(x, y + b, t)].join(' ')}
        fill={tone.base}
      />
      {/* front-right face (+x side) */}
      <polygon
        points={[p(x + a, y, z), p(x + a, y + b, z), p(x + a, y + b, t), p(x + a, y, t)].join(' ')}
        fill={tone.deep}
      />
      {/* top face */}
      <polygon
        points={[p(x, y, t), p(x + a, y, t), p(x + a, y + b, t), p(x, y + b, t)].join(' ')}
        fill={tone.light}
      />
    </g>
  )
}

/** Box with a pitched roof whose ridge runs along x. */
function House({ x, y, a, b, h, r, tone }: Box & { r: number; tone: Tone }) {
  const z = h
  const m = y + b / 2
  return (
    <g strokeLinejoin="round" stroke="rgb(0 0 0 / 0.10)" strokeWidth="0.4">
      <BoxShape x={x} y={y} a={a} b={b} h={h} z={G} tone={tone} />
      {/* front roof slope */}
      <polygon
        points={[
          p(x - 0.4, y + b + 0.4, z + G),
          p(x + a + 0.4, y + b + 0.4, z + G),
          p(x + a + 0.4, m, z + G + r),
          p(x - 0.4, m, z + G + r),
        ].join(' ')}
        fill={tone.light}
      />
      {/* gable end */}
      <polygon
        points={[p(x + a, y, z + G), p(x + a, y + b, z + G), p(x + a, m, z + G + r)].join(' ')}
        fill={tone.deep}
      />
      {/* door */}
      <polygon
        points={[
          p(x + a * 0.42, y + b, G),
          p(x + a * 0.62, y + b, G),
          p(x + a * 0.62, y + b, G + h * 0.62),
          p(x + a * 0.42, y + b, G + h * 0.62),
        ].join(' ')}
        fill="rgb(255 255 255 / 0.75)"
        stroke="none"
      />
    </g>
  )
}

const G = 1.1 // ground slab thickness; models stand on top of it

function Model({ id, tone }: { id: string; tone: Tone }) {
  const B = (box: Box) => <BoxShape {...box} z={(box.z ?? 0) + G} tone={box.tone ?? tone} />
  switch (id) {
    case 'dashboard':
      return (
        <>
          {B({ x: 1.3, y: 1.3, a: 4.4, b: 4.4, h: 4.5 })}
          {B({ x: 6.3, y: 1.3, a: 4.4, b: 4.4, h: 8 })}
          {B({ x: 1.3, y: 6.3, a: 4.4, b: 4.4, h: 2.6 })}
          {B({ x: 6.3, y: 6.3, a: 4.4, b: 4.4, h: 5.8 })}
        </>
      )
    case 'marketing':
      return (
        <>
          {B({ x: 3, y: 6, a: 0.9, b: 0.9, h: 5, tone: GROUND_POST })}
          {B({ x: 8.2, y: 6, a: 0.9, b: 0.9, h: 5, tone: GROUND_POST })}
          {B({ x: 1.6, y: 5.6, z: 4.6, a: 8.8, b: 1.1, h: 6 })}
          {/* poster stripes on the board face */}
          <polygon
            points={[
              p(2.6, 6.7, G + 8.4),
              p(9.4, 6.7, G + 8.4),
              p(9.4, 6.7, G + 9.4),
              p(2.6, 6.7, G + 9.4),
            ].join(' ')}
            fill="rgb(255 255 255 / 0.8)"
          />
          <polygon
            points={[
              p(2.6, 6.7, G + 6.2),
              p(7.2, 6.7, G + 6.2),
              p(7.2, 6.7, G + 7.4),
              p(2.6, 6.7, G + 7.4),
            ].join(' ')}
            fill="rgb(255 255 255 / 0.55)"
          />
        </>
      )
    case 'sales':
      return (
        <>
          {B({ x: 1.2, y: 4, a: 2.8, b: 4, h: 3.2 })}
          {B({ x: 4.8, y: 4, a: 2.8, b: 4, h: 6.2 })}
          {B({ x: 8.4, y: 4, a: 2.8, b: 4, h: 9.6 })}
        </>
      )
    case 'inventory':
      return (
        <>
          {B({ x: 1.8, y: 2.2, a: 4.8, b: 4.8, h: 11 })}
          {/* window bands on the tall tower */}
          {[2.4, 4.8, 7.2, 9.6].map((z) => (
            <polygon
              key={z}
              points={[
                p(2.6, 7, G + z),
                p(5.8, 7, G + z),
                p(5.8, 7, G + z + 1),
                p(2.6, 7, G + z + 1),
              ].join(' ')}
              fill="rgb(255 255 255 / 0.6)"
            />
          ))}
          {B({ x: 7.4, y: 6.4, a: 3.6, b: 3.6, h: 6 })}
        </>
      )
    case 'finance':
      return (
        <>
          {B({ x: 2.2, y: 2.4, a: 7.4, b: 7.4, h: 2 })}
          {B({ x: 2.6, y: 2.2, z: 2.2, a: 7.4, b: 7.4, h: 2, tone: { ...tone, light: '#d4e6fa' } })}
          {B({ x: 2.3, y: 2.6, z: 4.4, a: 7.4, b: 7.4, h: 2 })}
          {/* currency band on the top bundle */}
          <polygon
            points={[
              p(5.2, 2.6, G + 6.4),
              p(6.6, 2.6, G + 6.4),
              p(6.6, 10, G + 6.4),
              p(5.2, 10, G + 6.4),
            ].join(' ')}
            fill="rgb(255 255 255 / 0.85)"
          />
        </>
      )
    case 'owners':
      return <House x={2.2} y={2.6} a={7.6} b={6.6} h={5} r={4.2} tone={tone} />
    default:
      return null
  }
}

const GROUND_POST: Tone = { light: '#c9c3b4', base: '#a39b88', deep: '#857d6b' }

export default function IsoIcon({ id, active }: { id: string; active?: boolean }) {
  const tone = TONES[id] ?? TONES.dashboard
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="h-[38px] w-[38px] overflow-visible sm:h-[44px] sm:w-[44px]"
    >
      {/* contact shadow: the slab's footprint, nudged down — deepens when the model lifts */}
      <polygon
        points={[p(0, 0, 0), p(12, 0, 0), p(12, 12, 0), p(0, 12, 0)].join(' ')}
        transform={`translate(0 ${active ? 2.2 : 1.2})`}
        fill={active ? 'rgb(45 60 35 / 0.22)' : 'rgb(45 60 35 / 0.12)'}
        className="transition-[fill,transform] duration-200"
      />
      <g
        className="transition-transform duration-200 ease-out group-hover:-translate-y-[2px]"
        style={{ transform: active ? 'translateY(-2.5px)' : undefined }}
      >
        <BoxShape x={0} y={0} a={12} b={12} h={G} tone={GROUND} />
        <Model id={id} tone={tone} />
      </g>
    </svg>
  )
}
