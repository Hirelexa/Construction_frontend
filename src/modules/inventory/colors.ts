import type { UnitStatus } from '@shared/data/types'

/** Cell colours for each unit status (same palette as the dashboard availability bars). */
export const UNIT_CELL: Record<UnitStatus, string> = {
  open: 'bg-mint text-foreground-ink',
  not_released: 'bg-grid-off text-foreground-muted',
  hold: 'bg-peach text-foreground-ink',
  booked: 'bg-teal text-foreground-ink',
  registered: 'bg-lavender text-foreground-ink',
}

export const UNIT_DOT: Record<UnitStatus, string> = {
  open: 'bg-mint',
  not_released: 'bg-grid-off',
  hold: 'bg-peach',
  booked: 'bg-teal',
  registered: 'bg-lavender',
}
