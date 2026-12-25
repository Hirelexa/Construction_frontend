import { fpna, type rc4 } from '@shared/api/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'

/** The open states of a match: a draft or returned match is held by its owner, a submitted one waits for a checker. */
export const isHeld = (m: rc4.Rc4Match) =>
  m.status === 'draft' || m.status === 'returned' || m.status === 'submitted'

const ACTION_WORDS: Record<string, string> = {
  created: 'Prepared',
  corrected: 'Corrected',
  assigned: 'Reassigned',
  submitted: 'Sent for approval',
  withdrawn: 'Withdrawn',
  approved: 'Approved',
  returned: 'Returned for correction',
  rejected: 'Rejected',
}
export const actionWord = (a: string) => ACTION_WORDS[a] ?? a.replaceAll('_', ' ')

/**
 * Who holds a bank match and what happened to it (RC4.3.1). The owner is the creator until a supervisor reassigns it;
 * only the owner corrects or sends it. The ownership read is keyed by the match version, so every save, send, decision or
 * reassignment reads it again.
 */
export function useMatchHistory(match: rc4.Rc4Match, enabled = true) {
  const { projectId } = useFpna()
  return useRc2Query(
    `fpna-match-history:${projectId}:${match.id}:${match.version}:${match.status}`,
    () => fpna.bank.history(projectId, match.id),
    enabled,
  )
}
