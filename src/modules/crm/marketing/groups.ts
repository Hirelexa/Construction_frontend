import type { Channel, ChannelKind } from '@shared/data/types'
import type { Lead } from '../sales/types'
import type { Row } from './api'

export type GroupKind = 'offline' | 'digital' | 'partners'

/** The three groups Marketing is organised into. */
export const GROUPS: { kind: GroupKind; label: string }[] = [
  { kind: 'offline', label: 'Physical marketing' },
  { kind: 'digital', label: 'Digital marketing' },
  { kind: 'partners', label: 'Channel partners' },
]

/** AI calling, WhatsApp and the AI chatbot ("built-in") count as digital marketing. */
const groupOfKind = (kind: ChannelKind): GroupKind => (kind === 'offline' ? 'offline' : 'digital')

/** A channel's group: by name from the channel list, else guessed from its state. */
export function kindOfRow(row: Row, channels: readonly Channel[]): GroupKind {
  const known = channels.find((c) => c.name === row.label)
  if (known) return groupOfKind(known.kind)
  return row.state === 'Manual' ? 'offline' : 'digital'
}

/** Sales sub-sources whose name differs from the marketing channel's name. */
const ALIAS: Record<string, string> = {
  'Walk-in': 'Walk-in & referral',
  'Customer Referral': 'Walk-in & referral',
  Hoarding: 'Hoardings',
}

/** Where a Sales lead came from, as a marketing channel name and group (null group: no match). */
export function channelOfLead(
  lead: Pick<Lead, 'source' | 'subSource'>,
  channels: readonly Channel[],
): { name: string; group: GroupKind | null } {
  // The lead's source is the channel (Google Ads, Hoardings…); the sub-source is a detail of it
  // (Search, Story…). Older Sales data put the channel in the sub-source, so try both.
  for (const raw of [lead.source, lead.subSource]) {
    const wanted = ALIAS[raw] ?? raw
    const known = channels.find((c) => c.name.toLowerCase() === wanted.toLowerCase())
    if (known) return { name: known.name, group: groupOfKind(known.kind) }
  }
  const name = lead.source || lead.subSource
  if (lead.source === 'Referrals' || lead.subSource === 'Channel Partner')
    return { name, group: 'partners' }
  if (lead.source === 'Digital') return { name, group: 'digital' }
  if (lead.source === 'Offline Channels') return { name, group: 'offline' }
  return { name, group: null }
}
