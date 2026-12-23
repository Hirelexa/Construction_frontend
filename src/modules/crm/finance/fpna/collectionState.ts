import type { rc4 } from '@shared/api/planning'

/**
 * What a customer receipt entry is, in business terms, from fields the server returns. An unbilled projection (a stage the plan
 * expects but no demand has been raised for) is never called overdue: only a raised demand past its due date is. The register
 * keeps the server's due date as given; the original planned date of a plan-derived receipt is not stored separately by the
 * backend (it is in the reference text only), so it is not shown as a field.
 */
export type CollectionState =
  | { kind: 'cleared' }
  | { kind: 'pending-bank' }
  | { kind: 'overdue'; days: number }
  | { kind: 'outstanding' }
  | { kind: 'unbilled' }
  | { kind: 'scheduled' }
  | { kind: 'reversed' }

const day = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))

export function collectionState(c: rc4.Rc4Cash, today: string): CollectionState {
  if (c.stage === 'cleared') return { kind: 'cleared' }
  if (c.stage === 'reversed') return { kind: 'reversed' }
  if (c.stage === 'recorded') return { kind: 'pending-bank' }
  const unbilled =
    c.source.entity_type === 'booking_milestone' || /not yet billed/i.test(c.source.reference)
  if (unbilled) return { kind: 'unbilled' }
  if (c.stage === 'invoiced' && c.remaining !== '0.00') {
    if (c.due_on && c.due_on < today)
      return { kind: 'overdue', days: Math.round((day(today) - day(c.due_on)) / 86_400_000) }
    return { kind: 'outstanding' }
  }
  return { kind: 'scheduled' }
}

export const collectionLabel = (s: CollectionState): string =>
  s.kind === 'cleared'
    ? 'Cleared'
    : s.kind === 'reversed'
      ? 'Reversed'
      : s.kind === 'pending-bank'
        ? 'Pending bank clearance'
        : s.kind === 'overdue'
          ? `Overdue by ${s.days} ${s.days === 1 ? 'day' : 'days'}`
          : s.kind === 'outstanding'
            ? 'Outstanding demand'
            : s.kind === 'unbilled'
              ? 'Unbilled projection'
              : 'Scheduled'
