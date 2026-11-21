import { useSyncExternalStore } from 'react'

/**
 * Colour palettes offered while the brand colours are still being decided. Choosing one sets
 * `data-palette` on <html>; the matching token overrides live in styles/theme.css.
 * `swatch` is only used to draw the picker button (brand, dark panel, accent); `tone` says
 * whether the palette is a light or a dark page (dark ones get `data-tone="dark"`).
 */
export const PALETTES = [
  {
    id: 'terracotta',
    name: 'Terracotta',
    tone: 'light',
    swatch: ['#a94e2d', '#2a383f', '#dde8ea'],
  },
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
  {
    id: 'bone-ink',
    name: 'Bone & Ink',
    tone: 'light',
    swatch: ['#8a6a32', '#1b1915', '#4e6e63'],
  },
] as const

export type PaletteId = (typeof PALETTES)[number]['id']

const KEY = 'ui:palette:v3'
const DEFAULT: PaletteId = 'terracotta'
const listeners = new Set<() => void>()

function read(): PaletteId {
  try {
    const v = window.localStorage.getItem(KEY)
    return PALETTES.some((p) => p.id === v) ? (v as PaletteId) : DEFAULT
  } catch {
    return DEFAULT
  }
}

let current: PaletteId = typeof window === 'undefined' ? DEFAULT : read()

function apply(id: PaletteId) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.dataset.palette = id
  root.dataset.tone = PALETTES.find((p) => p.id === id)?.tone ?? 'light'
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

export function usePalette(): PaletteId {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
    () => DEFAULT,
  )
}
