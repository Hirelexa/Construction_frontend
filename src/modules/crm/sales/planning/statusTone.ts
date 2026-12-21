import type { BadgeTone } from '@shared/components'

export const STATE_TONE: Record<string, BadgeTone> = {
  draft: 'neutral',
  submitted: 'info',
  returned: 'warning',
  approved: 'success',
  active: 'success',
  completed: 'dark',
  superseded: 'outline',
  cancelled: 'danger',
  rejected: 'danger',
}
export const label = (s: string): string =>
  s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
