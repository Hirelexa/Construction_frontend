import type { Lead } from '../sales/types'
import type { Row } from './api'

export type GroupKind = 'offline' | 'digital' | 'partners'

/** The three groups Marketing is organised into. */
export const GROUPS: { kind: GroupKind; label: string }[] = [
  { kind: 'offline', label: 'Physical marketing' },
  { kind: 'digital', label: 'Digital marketing' },
  { kind: 'partners', label: 'Channel partners' },
]

/** The channel partners source. Its leads are their own group, never physical marketing. */
export const isPartnerName = (name: string): boolean => /channel partner/i.test(name)

/**
 * A channel's group, from what the server says about it: channel partners are their own group
 * (the server files them as offline), other offline channels are physical marketing, and the rest
 * (ads, WhatsApp, AI calling) are digital.
 */
export function kindOfRow(row: Pick<Row, 'label' | 'kind' | 'state'>): GroupKind {
  if (isPartnerName(row.label)) return 'partners'
  if (row.kind) return row.kind === 'offline' ? 'offline' : 'digital'
  return row.state === 'Manual' ? 'offline' : 'digital'
}

/** Sales sources whose name differs from the marketing channel's name (older demo data). */
const ALIAS: Record<string, string> = {
  'Walk-in': 'Walk-in & referral',
  'Customer Referral': 'Walk-in & referral',
  Hoarding: 'Hoardings',
}

const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Whether a lead came from the channel called `channel`. A lead's source is the channel (Google Ads,
 * Hoardings...); older Sales data put the channel in the sub-source, so that is tried too.
 */
export function leadIsFromChannel(
  lead: Pick<Lead, 'source' | 'subSource'>,
  channel: string,
): boolean {
  return [lead.source, lead.subSource].some((raw) => raw && same(ALIAS[raw] ?? raw, channel))
}
