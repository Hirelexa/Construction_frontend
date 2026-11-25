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

/** The channel partners source. Its leads are their own group, never physical marketing. */
export const isPartnerName = (name: string): boolean => /channel partner/i.test(name)

/** Where a lead can be added by hand: the sources of each type that exist in the application. */
export type SourceChoices = {
  digital: string[]
  offline: string[]
  /** What leads from channel partners are recorded under. There is nothing to choose for it. */
  partner: string
}

/**
 * The sources a person can pick for a hand-entered lead. They come from the project's real sources
 * (the marketing summary) and, when those are not loaded, from the application's own channel list.
 */
export function sourceChoices(
  rows: readonly Row[] | undefined,
  channels: readonly Channel[],
): SourceChoices {
  const named = rows?.length
    ? rows.flatMap((r) => (r.key ? [{ name: r.label, offline: r.kind === 'offline' }] : []))
    : channels.map((c) => ({ name: c.name, offline: c.kind === 'offline' }))
  const own = named.filter((s) => !isPartnerName(s.name))
  return {
    digital: own.filter((s) => !s.offline).map((s) => s.name),
    offline: own.filter((s) => s.offline).map((s) => s.name),
    partner: named.find((s) => isPartnerName(s.name))?.name ?? 'Channel partners',
  }
}

/** AI calling, WhatsApp and the AI chatbot ("built-in") count as digital marketing. */
const groupOfKind = (kind: ChannelKind): GroupKind => (kind === 'offline' ? 'offline' : 'digital')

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
