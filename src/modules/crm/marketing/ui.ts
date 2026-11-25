import type { BadgeTone } from '@shared/components'

/** The colour of a channel's state badge (Connected, Built in, Manual, Not connected). */
export const STATE_TONE: Record<string, BadgeTone> = {
  Connected: 'success',
  'Built in': 'info',
  Manual: 'neutral',
  'Not connected': 'outline',
}
