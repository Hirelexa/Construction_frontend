import type { Submission } from '@shared/api/planning'

/** One plain-language stage for the evidence → verification → settlement → allocation → bank chain. */
export function submissionStage(
  s: Pick<
    Submission,
    | 'verification'
    | 'settlement'
    | 'allocated'
    | 'unallocated'
    | 'reconciliation'
    | 'payment_status'
  >,
): { label: string; tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger' } {
  if (s.verification === 'rejected') return { label: 'Rejected', tone: 'danger' }
  if (s.verification === 'returned') return { label: 'Returned for correction', tone: 'warning' }
  if (s.payment_status === 'void') return { label: 'Receipt voided', tone: 'danger' }
  if (s.settlement === 'bounced' || s.payment_status === 'bounced')
    return { label: 'Bounced', tone: 'danger' }
  if (s.settlement === 'failed' || s.settlement === 'reversed')
    return { label: s.settlement === 'failed' ? 'Settlement failed' : 'Reversed', tone: 'danger' }
  if (s.verification === 'submitted') return { label: 'Awaiting verification', tone: 'info' }
  if (s.settlement === 'pending') return { label: 'Verified, awaiting clearance', tone: 'info' }
  if (s.unallocated !== '0.00') return { label: 'Cleared, partly unallocated', tone: 'warning' }
  // match_suggested is a hint only; clearance never follows from it.
  return s.reconciliation === 'reconciled'
    ? { label: 'Cleared, allocated and bank-matched', tone: 'success' }
    : { label: 'Cleared, allocated, awaiting bank match', tone: 'success' }
}
