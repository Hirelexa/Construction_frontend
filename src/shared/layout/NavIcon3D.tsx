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

const Employees = () => (
  <>
    <Cube cx={14} cy={40} w={7} h={11} c={C} />
    <Cube cx={14} cy={23} w={4.5} h={4} c={C} />
    <Cube cx={33} cy={40} w={8} h={15} c={I} />
    <Cube cx={33} cy={19} w={5} h={5} c={I} />
  </>
)

const Departments = () => (
  <>
    <path
      d="M24 19 V26 M12 26 H36 M12 26 V31 M36 26 V31"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 55%, black)` }}
    />
    <Cube cx={24} cy={17} w={8} h={6} c={I} />
    <Cube cx={12} cy={42} w={7} h={7} c={C} />
    <Cube cx={36} cy={42} w={7} h={7} c={G} />
  </>
)

const Recruitment = () => (
  <>
    <Cube cx={18} cy={40} w={8} h={14} c={C} />
    <Cube cx={18} cy={21} w={5} h={5} c={C} />
    <path
      d="M37 9 V21 M31 15 H43"
      fill="none"
      strokeWidth="2.6"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const Attendance = () => (
  <>
    <Cube cx={24} cy={41} w={12} h={22} c={I} />
    <path
      d="M17 25 L22.5 30.5 L32 19"
      fill="none"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const Biometrics = () => (
  <>
    <Cube cx={24} cy={43} w={14} h={3} c={C} />
    <path
      d="M12 28 A12 12 0 0 1 36 28"
      fill="none"
      strokeWidth="2.2"
      strokeLinecap="round"
      style={{ stroke: 'var(--ico-b)' }}
    />
    <path
      d="M17 31 A7 7 0 0 1 31 31"
      fill="none"
      strokeWidth="2.2"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-b) 70%, white)` }}
    />
    <path
      d="M24 22 V34"
      fill="none"
      strokeWidth="2.2"
      strokeLinecap="round"
      style={{ stroke: 'var(--color-brand)' }}
    />
  </>
)

const Leave = () => (
  <>
    <Cube cx={24} cy={41} w={13} h={20} c={C} />
    <path
      d="M17 12 V19 M31 12 V19"
      fill="none"
      strokeWidth="2.6"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
    <Cube cx={24} cy={30} w={4} h={3} c={I} />
  </>
)

const Shifts = () => (
  <>
    <Cube cx={24} cy={43} w={14} h={3} c={C} />
    <circle
      cx="24"
      cy="23"
      r="13"
      fill="none"
      strokeWidth="2.6"
      style={{ stroke: 'var(--ico-b)' }}
    />
    <path
      d="M24 14 V23 L31 27"
      fill="none"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: 'var(--color-brand)' }}
    />
  </>
)

const Timesheets = () => (
  <>
    <Cube cx={24} cy={41} w={13} h={4} c={C} />
    <Cube cx={24} cy={31} w={13} h={4} c={I} />
    <Cube cx={24} cy={21} w={13} h={4} c={G} />
  </>
)

const ContractLabour = () => (
  <>
    <path d="M10 30 A14 14 0 0 1 38 30 Z" style={{ fill: I.t }} />
    <path d="M10 30 H38 V34 H10 Z" style={{ fill: I.l }} />
    <Cube cx={24} cy={36} w={8} h={5} c={C} />
    <path
      d="M24 14 V20"
      fill="none"
      strokeWidth="2.4"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const Safety = () => (
  <>
    <path d="M24 6 L39 12 V26 C39 34 32 40 24 43 C16 40 9 34 9 26 V12 Z" style={{ fill: I.r }} />
    <path d="M24 6 L9 12 V26 C9 34 16 40 24 43 Z" style={{ fill: I.l }} />
    <path
      d="M16 25 L22 31 L33 18"
      fill="none"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const Payroll = () => (
  <>
    <Cube cx={24} cy={42} w={12} h={4} c={G} />
    <Cube cx={24} cy={34} w={12} h={4} c={C} />
    <Cube cx={24} cy={26} w={12} h={4} c={I} />
    <path
      d="M20 14 H28 M20 18 H28 M22 12 V20"
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      style={{ stroke: `color-mix(in srgb, var(--ico-d) 70%, white)` }}
    />
  </>
)

const ICONS: Record<string, () => JSX.Element> = {
  dashboard: Dashboard,
  'hrms-dashboard': Dashboard,
  'site-assignments': Owners,
  'site-home': Dashboard,
  'employee-home': Dashboard,
  'employee-profile': Employees,
  'employee-attendance': Attendance,
  'employee-leave': Leave,
  'employee-payslips': Payroll,
  'employee-regularisation': Timesheets,
  'site-attendance': Attendance,
  'site-bulk-attendance': Employees,
  'site-corrections': Timesheets,
  'site-exceptions': Safety,
  'site-muster-preview': ContractLabour,
  'site-setup': Departments,
  employees: Employees,
  departments: Departments,
  recruitment: Recruitment,
  attendance: Attendance,
  biometrics: Biometrics,
  leave: Leave,
  shifts: Shifts,
  timesheets: Timesheets,
  'contract-labour': ContractLabour,
  safety: Safety,
  payroll: Payroll,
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
