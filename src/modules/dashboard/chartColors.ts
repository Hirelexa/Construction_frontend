import type { UnitStatus } from '@shared/data/types'

/** Stack / legend order for flat status: sold first, then pipeline, then not released. */
export const STATUS_ORDER: UnitStatus[] = ['registered', 'booked', 'hold', 'open', 'not_released']

/** Validated chart series colours (see --color-chart-* in theme.css). */
export const STATUS_FILL: Record<UnitStatus, string> = {
  registered: 'var(--color-chart-registered)',
  booked: 'var(--color-chart-booked)',
  hold: 'var(--color-chart-hold)',
  open: 'var(--color-chart-open)',
  not_released: 'var(--color-chart-unreleased)',
}
