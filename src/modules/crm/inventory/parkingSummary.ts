/**
 * What a flat was sold with for parking, and which bays it has, as one short description.
 *
 * Two different things are kept: the entitlement on the booking (a package, or a type, a level and
 * a number of bays) and the bays actually allotted to the flat. A package or picked bays are
 * allotted on booking; an entitlement alone gets its bays later in Inventory. So a flat can have
 * parking sold and no bay yet, and that must not read as "no parking".
 */

export type ParkingFacts = {
  /** The booking's parking type: package, open, covered, side_by_side or back_to_back. */
  type?: string | null
  /** The basement level (B1) or, for a package, its levels (B1+B2). */
  level?: string | null
  size?: string | null
  /** How many bays were sold. */
  bays?: number | null
  /** The bays allotted to the flat, by name. */
  allotted?: readonly string[] | null
}

/** none: no parking. allotted: has its bays. partial: some bays allotted. pending: sold, no bay yet. */
export type ParkingState = 'none' | 'allotted' | 'partial' | 'pending'

export type ParkingSummary = {
  state: ParkingState
  /** The main line: the bays, or that they are not allotted yet. "—" for none. */
  headline: string
  /** What was sold, and how much of it is allotted. Empty when there is nothing to add. */
  detail: string
}

const KIND: Record<string, string> = {
  open: 'Open',
  covered: 'Covered',
  side_by_side: 'Side by side',
  back_to_back: 'Back to back',
}

const levels = (level: string) => level.replace(/\+/g, ' + ')
const bayCount = (n: number) => `${n} ${n === 1 ? 'bay' : 'bays'}`

/** "Covered · B1 · 2 bays · 9 x 18 ft", or "B1 + B2 package · 2 bays". Empty when nothing was sold. */
export function soldParking(f: ParkingFacts): string {
  if (!f.type) return ''
  const parts: string[] = []
  if (f.type === 'package') {
    parts.push(f.level ? `${levels(f.level)} package` : 'Parking package')
  } else {
    parts.push(KIND[f.type] ?? f.type)
    if (f.level) parts.push(levels(f.level))
  }
  if (f.bays) parts.push(bayCount(f.bays))
  if (f.size) parts.push(f.size)
  return parts.join(' · ')
}

export function parkingSummary(f: ParkingFacts): ParkingSummary {
  const allotted = f.allotted ?? []
  const sold = soldParking(f)
  if (allotted.length === 0) {
    return sold
      ? { state: 'pending', headline: 'Bays not allotted yet', detail: sold }
      : { state: 'none', headline: '—', detail: '' }
  }
  const short = f.bays && allotted.length < f.bays
  return {
    state: short ? 'partial' : 'allotted',
    headline: allotted.join(', '),
    detail: short
      ? [sold, `${allotted.length} of ${f.bays} allotted`].filter(Boolean).join(' · ')
      : sold,
  }
}
