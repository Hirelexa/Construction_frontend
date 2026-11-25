import { hasIncluded, type Campaign, type CampaignStatus } from '@shared/api/campaigns'
import type { BadgeTone } from '@shared/components'
import { fmtDay } from '@shared/utils/format'
import { count } from './rules'

export const STATUS_TONE: Record<CampaignStatus, BadgeTone> = {
  draft: 'neutral',
  scheduled: 'info',
  running: 'success',
  completed: 'outline',
  cancelled: 'danger',
}

export const peopleText = (n: number): string => `${count(n)} ${n === 1 ? 'person' : 'people'}`
export const leadsText = (n: number): string => `${count(n)} ${n === 1 ? 'lead' : 'leads'}`

/** "621 people" for an engagement campaign, "84 leads" for an acquisition one. */
export const sizeUnit = (c: Pick<Campaign, 'kind' | 'audienceSize'>): string =>
  c.kind === 'engagement'
    ? c.audienceSize === 1
      ? 'person'
      : 'people'
    : c.audienceSize === 1
      ? 'lead'
      : 'leads'

/** "1 Dec – 15 Dec", "From 1 Dec", "Until 15 Dec" or "No dates yet". */
export function datesText(
  start: string | null,
  end: string | null,
  fmt: (iso: string) => string = fmtDay,
): string {
  if (start && end) return `${fmt(start)} – ${fmt(end)}`
  if (start) return `From ${fmt(start)}`
  if (end) return `Until ${fmt(end)}`
  return 'No dates yet'
}

/** What the server still lets change in a status. The message can always change. */
export type Changeable = { fields: boolean; kind: boolean; audience: boolean }

export function changeable(status: CampaignStatus): Changeable {
  if (status === 'draft' || status === 'scheduled')
    return { fields: true, kind: true, audience: true }
  if (status === 'running') return { fields: true, kind: false, audience: false }
  return { fields: false, kind: false, audience: false }
}

/** Why some fields cannot change any more, or null when everything can. */
export function lockNote(status: CampaignStatus): string | null {
  if (status === 'running') return 'Running: the type and the audience were fixed when it started.'
  if (status === 'completed') return 'Completed: only the message can change now.'
  if (status === 'cancelled') return 'Cancelled: only the message can change now.'
  return null
}

/** Why the campaign cannot start yet, or null when it can. */
export function startBlocker(c: Pick<Campaign, 'kind' | 'audience' | 'trackingName'>) {
  if (c.kind === 'engagement' && !hasIncluded(c.audience))
    return 'To start it, pick at least one list or segment.'
  if (c.kind === 'acquisition' && !c.trackingName)
    return 'To start it, set the campaign name on incoming leads.'
  return null
}

/** Recorded results can be entered once the campaign has run. */
export const canRecord = (c: Pick<Campaign, 'status' | 'startedAt'>): boolean =>
  c.status === 'running' ||
  c.status === 'completed' ||
  (c.status === 'cancelled' && c.startedAt !== null)
