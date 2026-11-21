import type { JSX } from 'react'

/**
 * Main-navigation icons drawn as small two-tone 3D objects in the active palette:
 * brand colour for the main volume, the dark panel colour for secondary parts, lit from the
 * top-left (light top faces, darker sides) with a soft highlight. Gradients are defined once
 * in <NavIconDefs/> and referenced by id, so they follow the palette through CSS variables.
 */

const BRAND_LIGHT = 'color-mix(in srgb, var(--color-brand) 45%, white)'
const PANEL_LIGHT = 'color-mix(in srgb, var(--p-panel) 70%, white)'

/** Shared gradients for every nav icon; render once near the top of the app. */
export function NavIconDefs() {
  const stop = (offset: string, color: string, opacity = 1) => (
    <stop offset={offset} style={{ stopColor: color, stopOpacity: opacity }} />
  )
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute">
      <defs>
        <linearGradient id="n3-brand" x1="0" y1="0" x2="1" y2="1">
          {stop('0', BRAND_LIGHT)}
          {stop('0.55', 'var(--color-brand)')}
          {stop('1', 'var(--color-brand-dark)')}
        </linearGradient>
        <linearGradient id="n3-brand-side" x1="0" y1="0" x2="0" y2="1">
          {stop('0', 'var(--color-brand-dark)')}
          {stop('1', 'color-mix(in srgb, var(--color-brand-dark) 75%, black)')}
        </linearGradient>
        <linearGradient id="n3-brand-top" x1="0" y1="0" x2="1" y2="0">
          {stop('0', 'color-mix(in srgb, var(--color-brand) 30%, white)')}
          {stop('1', BRAND_LIGHT)}
        </linearGradient>
        <linearGradient id="n3-panel" x1="0" y1="0" x2="1" y2="1">
          {stop('0', PANEL_LIGHT)}
          {stop('1', 'var(--p-panel)')}
        </linearGradient>
        <linearGradient id="n3-gloss" x1="0" y1="0" x2="0" y2="1">
          {stop('0', '#ffffff', 0.55)}
          {stop('1', '#ffffff', 0)}
        </linearGradient>
      </defs>
    </svg>
  )
}

function Dashboard() {
  const tile = (x: number, y: number, fill: string) => (
    <g>
      <rect x={x} y={y + 1.3} width="8.4" height="8.4" rx="2.4" fill="rgb(0 0 0 / 0.22)" />
      <rect x={x} y={y} width="8.4" height="8.4" rx="2.4" fill={fill} />
      <rect x={x + 1} y={y + 0.8} width="6.4" height="3" rx="1.5" fill="url(#n3-gloss)" />
    </g>
  )
  return (
    <>
      {tile(2.6, 2.2, 'url(#n3-brand)')}
      {tile(13, 2.2, 'url(#n3-panel)')}
      {tile(2.6, 12.6, 'url(#n3-panel)')}
      {tile(13, 12.6, 'url(#n3-brand)')}
    </>
  )
}

function Marketing() {
  return (
    <>
      {/* handle */}
      <path d="M7.2 14.6 L10.4 14.6 L11.6 20.4 A1.3 1.3 0 0 1 9.1 21 Z" fill="url(#n3-panel)" />
      {/* back cap */}
      <rect x="2.4" y="8.2" width="4.4" height="7.4" rx="1.6" fill="url(#n3-panel)" />
      {/* horn */}
      <path d="M6 8.6 L17.4 3.6 L17.4 20.4 L6 15.2 Z" fill="url(#n3-brand)" />
      {/* mouth: the open end seen at an angle */}
      <ellipse cx="17.6" cy="12" rx="2.6" ry="8.4" fill="url(#n3-brand-side)" />
      <ellipse cx="18" cy="12" rx="1.5" ry="6.4" fill="url(#n3-panel)" />
      <path d="M7 9.4 L16 5.4 L16 7.4 L7 11 Z" fill="url(#n3-gloss)" />
    </>
  )
}

function Sales() {
  const bar = (x: number, top: number) => (
    <g>
      {/* side */}
      <path d={`M${x + 4.2} ${top} l1.6 -1.2 V19.6 l-1.6 1.2 Z`} fill="url(#n3-brand-side)" />
      {/* top */}
      <path d={`M${x} ${top} l1.6 -1.2 h4.2 l-1.6 1.2 Z`} fill="url(#n3-brand-top)" />
      {/* front */}
      <rect x={x} y={top} width="4.2" height={20.8 - top} fill="url(#n3-brand)" />
      <rect x={x + 0.6} y={top + 0.6} width="1.2" height={19.6 - top} fill="url(#n3-gloss)" />
    </g>
  )
  return (
    <>
      <rect x="1.6" y="20.4" width="20.8" height="2" rx="1" fill="url(#n3-panel)" />
      {bar(2.6, 13.2)}
      {bar(9, 9)}
      {bar(15.4, 4.4)}
    </>
  )
}

function Inventory() {
  const windows = []
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 2; c++)
      windows.push(
        <rect
          key={`${r}-${c}`}
          x={5.6 + c * 3.4}
          y={8.2 + r * 3}
          width="2.2"
          height="1.7"
          rx="0.4"
          fill="#ffffff"
          fillOpacity="0.8"
        />,
      )
  return (
    <>
      {/* low annex */}
      <path d="M14.6 13.4 L20.6 13.4 L22 12.2 L16 12.2 Z" fill="url(#n3-panel)" opacity="0.7" />
      <rect x="14.6" y="13.4" width="6" height="7.8" fill="url(#n3-panel)" />
      <path d="M20.6 13.4 L22 12.2 V20 L20.6 21.2 Z" fill="var(--p-panel)" />
      {/* tower: top, side, front */}
      <path d="M4.2 5.6 L13.6 5.6 L16.2 3.4 L6.8 3.4 Z" fill="url(#n3-brand-top)" />
      <path d="M13.6 5.6 L16.2 3.4 V19 L13.6 21.2 Z" fill="url(#n3-brand-side)" />
      <rect x="4.2" y="5.6" width="9.4" height="15.6" fill="url(#n3-brand)" />
      {windows}
      <rect x="7.6" y="18" width="2.6" height="3.2" rx="0.4" fill="url(#n3-panel)" />
    </>
  )
}

function Finance() {
  return (
    <>
      {/* coins behind */}
      <ellipse cx="9" cy="5.6" rx="4.4" ry="1.7" fill="var(--color-brand-dark)" />
      <rect x="4.6" y="3.6" width="8.8" height="2" fill="var(--color-brand-dark)" />
      <ellipse cx="9" cy="3.6" rx="4.4" ry="1.7" fill="url(#n3-brand-top)" />
      {/* wallet body */}
      <rect
        x="2.4"
        y="7.4"
        width="18.4"
        height="13.6"
        rx="3.2"
        fill="rgb(0 0 0 / 0.2)"
        transform="translate(0 1.2)"
      />
      <rect x="2.4" y="7.4" width="18.4" height="13.6" rx="3.2" fill="url(#n3-brand)" />
      <rect x="3.4" y="8.2" width="16.4" height="3.6" rx="1.8" fill="url(#n3-gloss)" />
      {/* clasp pocket */}
      <rect x="13.6" y="11.6" width="8.8" height="5.6" rx="2.2" fill="url(#n3-panel)" />
      <circle cx="16.6" cy="14.4" r="1.3" fill="#ffffff" fillOpacity="0.9" />
    </>
  )
}

function Owners() {
  return (
    <>
      {/* chimney */}
      <rect x="15.6" y="3.6" width="2.6" height="5.2" rx="0.5" fill="url(#n3-panel)" />
      {/* walls */}
      <rect x="4.6" y="10.2" width="14.8" height="11" rx="1.2" fill="url(#n3-brand)" />
      <rect x="5.4" y="10.8" width="13.2" height="2.6" rx="1.2" fill="url(#n3-gloss)" />
      {/* roof */}
      <path
        d="M2 11.6 L12 3.2 L22 11.6 A1 1 0 0 1 20.7 13 L12 5.8 L3.3 13 A1 1 0 0 1 2 11.6 Z"
        fill="url(#n3-panel)"
      />
      {/* door and window */}
      <rect x="9.9" y="14.6" width="4.2" height="6.6" rx="0.8" fill="url(#n3-panel)" />
      <rect x="15.4" y="13.8" width="2.6" height="2.6" rx="0.5" fill="#ffffff" fillOpacity="0.85" />
      <rect x="6" y="13.8" width="2.6" height="2.6" rx="0.5" fill="#ffffff" fillOpacity="0.85" />
    </>
  )
}

const ICONS: Record<string, () => JSX.Element> = {
  dashboard: Dashboard,
  marketing: Marketing,
  sales: Sales,
  inventory: Inventory,
  finance: Finance,
  owners: Owners,
}

export default function NavIcon3D({ id }: { id: string }) {
  const Icon = ICONS[id] ?? Dashboard
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="nav-ico3d h-[24px] w-[24px] shrink-0 overflow-visible"
    >
      <Icon />
    </svg>
  )
}
