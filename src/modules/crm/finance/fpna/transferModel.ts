import type { rc4_2 } from '@shared/api/planning'

/**
 * What a person may do with a transfer, from its status, its reconciliation and the grants the
 * server reported for them. This only decides which buttons are offered; the server still checks the
 * grant, the status, the version and that the decider is not the maker or the recorder.
 */
export type TransferAction =
  'submit' | 'cancel' | 'approve' | 'return' | 'reject' | 'record' | 'reconcile' | 'reverse'

export function availableActions(
  t: rc4_2.Rc42Transfer,
  can: (key: string) => boolean,
  /** The project being viewed. The server decides a transfer only from its source project, so elsewhere no decision is offered. */
  viewing?: string,
): TransferAction[] {
  const out: TransferAction[] = []
  const create = can('fpna_fundtransfer:create')
  const act = can('fpna_fundtransfer:act')
  if (['draft', 'returned'].includes(t.status) && create) out.push('submit', 'cancel')
  if (t.status === 'submitted' && act && (viewing === undefined || viewing === t.source_project_id))
    out.push('approve', 'return', 'reject')
  if (t.status === 'approved' && can('fpna_fundtransfer:record')) out.push('record')
  if (
    ['approved', 'recorded'].includes(t.status) &&
    t.reconciliation_status !== 'reconciled' &&
    can('fpna_fundtransfer:view') &&
    can('fpna_bank:match')
  )
    out.push('reconcile')
  if (t.status === 'recorded' && can('fpna_fundtransfer:reverse')) out.push('reverse')
  return out
}

export const STATUS_WORDS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Waiting for approval',
  returned: 'Returned to the maker',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  approved: 'Approved, not yet confirmed at the bank',
  recorded: 'Recorded: the bank movement is confirmed',
  reversed: 'Reversed',
}
export const RECONCILIATION_WORDS: Record<string, string> = {
  not_applicable: 'Not reconcilable yet',
  not_reconciled: 'Not reconciled',
  partially_reconciled: 'Partly reconciled',
  reconciled: 'Reconciled',
  reversed: 'Reversed',
}

/** A transfer leaves the organization view only when both of its legs are matched to the bank. */
export const isEliminated = (t: rc4_2.Rc42Transfer): boolean =>
  t.reconciliation_status === 'reconciled'

/** Plain reasons a draft cannot be saved yet, before the server is asked. */
export function inputProblems(f: {
  destination: string
  source_account: string
  destination_account: string
  amount: string | null
  date: string
  reference: string
  reason: string
}): string[] {
  return [
    !f.destination && 'Choose the destination project.',
    !f.source_account && 'Choose the account the money leaves.',
    !f.destination_account && 'Choose the account the money arrives in.',
    !f.amount && 'Enter the amount (more than zero, two decimals at most).',
    !f.date && 'Choose the transfer date.',
    !/^[A-Za-z0-9][A-Za-z0-9 ._/-]{2,99}$/.test(f.reference) &&
      'The reference is 3 to 100 characters: letters, digits, space and . _ / -',
    f.reason.trim().length < 3 && 'Give the reason.',
  ].filter(Boolean) as string[]
}
