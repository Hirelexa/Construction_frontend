import { ApiError, errorMessage } from '@shared/api/client'
import type { QueryState } from '@shared/planning'
import type { rc4_3_2 } from '@shared/api/planning'

export const routeMissing = (q: QueryState<unknown>): boolean =>
  q.status === 'denied' &&
  q.error instanceof ApiError &&
  q.error.status === 404 &&
  q.error.message.trim().toLowerCase() === 'not found'

export const TRANSACTION_TYPES: readonly {
  id: rc4_3_2.Rc432PolicyInput['transaction_type']
  label: string
}[] = [
  { id: 'budget_create', label: 'Budget creation' },
  { id: 'budget_revise', label: 'Budget revision' },
  { id: 'budget_movement', label: 'Budget movement' },
  { id: 'carry_forward', label: 'Carry-forward' },
  { id: 'redistribution', label: 'Redistribution' },
  { id: 'interdepartmental_transfer', label: 'Transfer between departments' },
  { id: 'inter_project_transfer', label: 'Transfer between projects' },
  { id: 'bank_reconciliation_exception', label: 'Bank reconciliation exception' },
  { id: 'loan_facility', label: 'Loan facility' },
  { id: 'loan_drawdown', label: 'Loan drawdown' },
  { id: 'prepayment', label: 'Prepayment' },
  { id: 'financing_adjustment', label: 'Financing adjustment' },
]

/** An organization-wide access row is not applied at once: the server answers 409 `approval_required`, and the change goes through a request. */
export const approvalRequired = (e: unknown): boolean =>
  e instanceof ApiError && e.status === 409 && e.code === 'approval_required'

/**
 * RC4 final.1: a policy's project must belong to this organization (approval policies: create, update, validate and activate) or,
 * for a budget policy, be organization-wide or this project (create and update). The server refuses with 422; this explains the
 * refusal in place, and the form keeps what was entered.
 */
export function policyProjectError(e: unknown): string | null {
  if (!(e instanceof ApiError) || e.status !== 422) return null
  const m = errorMessage(e)
  if (/project is not in this organization/i.test(m))
    return 'That project is not in this organization. Choose this project or make the policy apply to every project of the organization, then try again.'
  if (/organization-wide or for this project/i.test(m))
    return 'A budget policy applies either to every project of the organization or to this project only. Choose one of the two, then try again.'
  return null
}
