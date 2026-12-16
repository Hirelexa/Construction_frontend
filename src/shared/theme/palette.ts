import { useSyncExternalStore } from 'react'

/**
 * Colour palettes offered while the brand colours are still being decided. Choosing one sets
 * `data-palette` on <html>; the matching token overrides live in styles/theme.css.
 * `swatch` is only used to draw the picker (main colour, dark panel, accent); `tone` says
 * whether the palette is a light or a dark page (dark ones get `data-tone="dark"`);
 * `seeded` palettes define only five seed colours and derive the rest (`data-seeded`).
 */
type Palette = {
  id: string
  name: string
  tone: 'light' | 'dark'
  swatch: readonly [string, string, string]
  seeded?: boolean
}

const seeded = (id: string, name: string, swatch: readonly [string, string, string]): Palette => ({
  id,
  name,
  tone: 'light',
  swatch,
  seeded: true,
})

export const PALETTES: readonly Palette[] = [
  { id: 'buildaxis', name: 'BuildAxis', tone: 'light', swatch: ['#1d63ed', '#16243f', '#cfe0fd'] },
  {
    id: 'buildaxis-dark',
    name: 'BuildAxis Dark',
    tone: 'dark',
    swatch: ['#3d7bf5', '#0a1120', '#a68bf5'],
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    tone: 'light',
    swatch: ['#a94e2d', '#2a383f', '#dde8ea'],
  },
  { id: 'bone-ink', name: 'Bone & Ink', tone: 'light', swatch: ['#8a6a32', '#1b1915', '#4e6e63'] },
  seeded('charcoal-emerald', 'Charcoal + Emerald Green + Soft White', [
    '#0f7a55',
    '#2b2f33',
    '#cfe8dc',
  ]),
  seeded('powder-slate', 'Powder Blue + Slate + Cloud White', ['#4a6f8f', '#3b4a57', '#cfe2f3']),
  seeded('sage-ivory', 'Sage Green + Warm Ivory + Champagne', ['#5d7a5a', '#3a3f36', '#ecdcb8']),
  seeded('lavender-periwinkle', 'Lavender + Periwinkle + Pearl White', [
    '#5e5aa8',
    '#2f2c4a',
    '#ddd6f3',
  ]),
  seeded('aqua-mint', 'Aqua Blue + Mint Green + Frost White', ['#1f7f8c', '#1f3b40', '#c9efdf']),
  seeded('sand-copper', 'Sand Beige + Soft Copper + Cream', ['#a5603a', '#3d342c', '#ead9c0']),
  seeded('steel-sky', 'Steel Blue + Soft Sky Blue + Silver White', [
    '#3d6d99',
    '#26384a',
    '#cfe5f7',
  ]),
  seeded('eucalyptus-mist', 'Eucalyptus Green + Mist Grey + Porcelain', [
    '#4f7f72',
    '#39403f',
    '#d7e3de',
  ]),
  seeded('indigo-lavender', 'Indigo + Lavender + White', ['#3f3d9e', '#232350', '#e1ddf6']),
  seeded('petroleum-teal', 'Petroleum Blue + Teal + Cool Grey', ['#1e5f74', '#1c3640', '#bfe3e0']),
  seeded('forest-champagne', 'Forest Green + Champagne Gold', ['#2f6b47', '#1f3327', '#efe2c2']),
  seeded('midnight-copper', 'Midnight Blue + Brushed Copper', ['#23395d', '#1a2740', '#e9c9ad']),
  seeded('ivory-espresso', 'Warm Ivory + Espresso', ['#5a3e2b', '#3a2a20', '#efe4d0']),
  seeded('petrol-sage', 'Deep Petrol Blue + Sage Green', ['#1d4e5f', '#1b3138', '#d3e0cf']),
  seeded('terracotta-charcoal', 'Refined Terracotta + Charcoal', ['#b0573a', '#2e3033', '#f0d9cc']),
  {
    id: 'slate-copper',
    name: 'Slate & Copper',
    tone: 'dark',
    swatch: ['#c87a45', '#0e1318', '#5e90a8'],
  },
  {
    id: 'midnight-sand',
    name: 'Midnight & Sand',
    tone: 'dark',
    swatch: ['#c3a46a', '#0b1017', '#4f8390'],
  },
]

export type PaletteId = string

const KEY = 'ui:palette:v3'
/** The theme everyone starts with, until they choose another. */
export const DEFAULT_PALETTE: PaletteId = 'buildaxis'
const DEFAULT = DEFAULT_PALETTE
const ALLOWED_PALETTES = new Set<PaletteId>([DEFAULT_PALETTE, 'buildaxis-dark'])
const listeners = new Set<() => void>()

function read(): PaletteId {
  try {
    const v = window.localStorage.getItem(KEY)
    if (v && ALLOWED_PALETTES.has(v)) return v
    if (v) window.localStorage.removeItem(KEY)
    return DEFAULT
  } catch {
    return DEFAULT
  }
}

let current: PaletteId = typeof window === 'undefined' ? DEFAULT : read()

function apply(id: PaletteId) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const p = PALETTES.find((x) => x.id === id)
  root.dataset.palette = id
  root.dataset.tone = p?.tone ?? 'light'
  if (p?.seeded) root.dataset.seeded = ''
  else delete root.dataset.seeded
}

/** Call once at start-up so the saved palette is applied before the first paint. */
export function applyStoredPalette() {
  apply(current)
}

export function setPalette(id: PaletteId) {
  current = id
  apply(id)
  try {
    window.localStorage.setItem(KEY, id)
  } catch {
    /* storage unavailable: the choice lasts for this session only */
  }
  listeners.forEach((l) => l())
}

export function resetPalette() {
  current = DEFAULT
  apply(DEFAULT)
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l())
}

export function usePalette(): PaletteId {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
    () => DEFAULT,
  )
}
