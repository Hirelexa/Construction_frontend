import { useSyncExternalStore } from 'react'

/**
 * Colour palettes offered while the brand colours are still being decided. Choosing one sets
 * `data-palette` on <html>; the matching token overrides live in styles/theme.css.
 * `swatch` is only used to draw the picker button (brand, dark panel, accent).
 */
export const PALETTES = [
  { id: 'terracotta', name: 'Terracotta', swatch: ['#a94e2d', '#2a383f', '#dde8ea'] },
  { id: 'clay-navy', name: 'Clay & Navy', swatch: ['#a2532f', '#1f2c40', '#f1dcc9'] },
  { id: 'olive-stone', name: 'Olive & Stone', swatch: ['#5f6e2f', '#33383a', '#ece3cf'] },
  { id: 'burgundy-slate', name: 'Burgundy & Slate', swatch: ['#8c2f39', '#2b3038', '#efdcd6'] },
  { id: 'sage-walnut', name: 'Sage & Walnut', swatch: ['#4f6e5c', '#3a2f28', '#eee2d0'] },
  { id: 'ochre-ink', name: 'Ochre & Ink', swatch: ['#94650f', '#1e2733', '#f3e4c0'] },
  { id: 'copper-pine', name: 'Copper & Pine', swatch: ['#a5552f', '#1f3a33', '#f1d8c4'] },
  { id: 'steel-sand', name: 'Steel & Sand', swatch: ['#3b6584', '#2a3440', '#efe1c8'] },
  { id: 'rosewood-taupe', name: 'Rosewood & Taupe', swatch: ['#8a4650', '#3a3431', '#ecdcd2'] },
  { id: 'moss-clay', name: 'Moss & Clay', swatch: ['#4d6838', '#302a25', '#edcfb9'] },
  { id: 'bronze-charcoal', name: 'Bronze & Charcoal', swatch: ['#8a6235', '#2c2b2a', '#e8dfcf'] },
] as const

export type PaletteId = (typeof PALETTES)[number]['id']

const KEY = 'ui:palette'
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
  document.documentElement.dataset.palette = id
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
