import {
  hasIncluded,
  type Campaign,
  type CampaignAudience,
  type CampaignStatus,
} from '@shared/api/campaigns'
import { SKIP_LABEL, type SkipReason } from '@shared/api/outreach'
import type { BadgeTone } from '@shared/components'
import { fmtDay, inrShort } from '@shared/utils/format'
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

/** "3 no consent, 1 opted out", most first. */
export function skippedText(skipped: Partial<Record<SkipReason, number>>): string {
  return Object.entries(skipped)
    .filter(([, n]) => !!n)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([reason, n]) => `${count(n ?? 0)} ${SKIP_LABEL[reason as SkipReason] ?? reason}`)
    .join(', ')
}

/** The skip rules of an audience in words, in the order the form shows them. */
export function skipRulesText(a: CampaignAudience): string[] {
  return [
    a.skip_converted && 'Skips leads already converted to an opportunity.',
    a.skip_lost && 'Skips lost and junk leads.',
    a.skip_booked && 'Skips customers with a live booking.',
    a.skip_contacted_within_days &&
      `At every send, skips leads another campaign or automation messaged in the last ${a.skip_contacted_within_days === 1 ? 'day' : `${a.skip_contacted_within_days} days`}.`,
  ].filter((t): t is string => !!t)
}

/** "Repeats every 7 days until 31 Dec 2026", or null for a one-off campaign. */
export function repeatText(
  c: Pick<Campaign, 'repeatEveryDays' | 'repeatUntil'>,
  fmt: (iso: string) => string = fmtDay,
): string | null {
  if (!c.repeatEveryDays) return null
  const every = c.repeatEveryDays === 1 ? 'day' : `${c.repeatEveryDays} days`
  return `Repeats every ${every}${c.repeatUntil ? ` until ${fmt(c.repeatUntil)}` : ''}`
}

/** A `datetime-local` value ("2026-12-02T10:00") as ISO with this browser's timezone offset. */
export function localToIso(local: string): string {
  const offset = -new Date(local).getTimezoneOffset()
  const sign = offset < 0 ? '-' : '+'
  const abs = Math.abs(offset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${local.slice(0, 16)}:00${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

/** Rupees with paise for small amounts ("₹0.80", "₹1,240.50"), short above a lakh. */
export const costText = (n: number): string =>
  n >= 1e5
    ? inrShort(n)
    : `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** The list that holds a campaign's hand-picked leads (list names take 80 characters). */
export const pickedListName = (campaignName: string): string =>
  `${campaignName.slice(0, 65).trim()} – picked leads`
