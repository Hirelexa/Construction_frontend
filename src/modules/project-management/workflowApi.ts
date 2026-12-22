/**
 * Approval requests and the Workflow & Approvals summary. The workflows and their levels are
 * registers (see `registers.ts`); this is the part with behaviour: sending a request and deciding
 * it. The server checks who may do what; the screens only follow it.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { PAGE_SIZE } from '@shared/api/pagination'
import type { PageStatus } from '@modules/admin/foundation/foundationApi'

export type WorkflowSummary = {
  status: PageStatus
  workflows: number
  active_workflows: number
  draft_workflows: number
  /** The shortest wait before escalation across the workflows, in hours; null with none. */
  escalation_sla_hours: number | null
  /** One for each kind of request. */
  required_workflows: number
  /** The kinds of request that still have no active workflow with a level. */
  missing: string[]
  pending_requests: number
  overdue_requests: number
}

export type RequestStatus = 'pending' | 'approved' | 'returned' | 'rejected' | 'cancelled'

export type ApprovalRequest = {
  id: string
  code: string
  workflow_id: string
  workflow_name: string | null
  subject_type: string
  reference: string
  note: string | null
  status: RequestStatus
  level_name: string | null
  /** The roles who may decide the current level. */
  approvers: string[]
  submitted_by_name: string
  submitted_at: string
  decided_at: string | null
  due_at: string | null
  overdue: boolean
  can_decide: boolean
  can_resubmit: boolean
  can_cancel: boolean
}

export type ApprovalAction = {
  id: string
  kind: string
  level_order: number | null
  actor_name: string
  comment: string | null
  created_at: string
}

export type RequestScope = 'mine' | 'all'

export type Decision = 'approve' | 'return' | 'reject' | 'resubmit' | 'cancel'

export const loadWorkflowSummary = (projectId: string): Promise<WorkflowSummary> =>
  authedFetch<WorkflowSummary>(`/projects/${projectId}/workflow-summary`)

export async function loadRequests(
  projectId: string,
  scope: RequestScope,
): Promise<ApprovalRequest[]> {
  const rows: ApprovalRequest[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await authedFetch<{ items: ApprovalRequest[]; total: number }>(
      `/projects/${projectId}/approval-requests?scope=${scope}&limit=${PAGE_SIZE}&offset=${offset}`,
    )
    rows.push(...page.items)
    if (rows.length >= page.total || page.items.length === 0) return rows
  }
}

export const submitRequest = (
  projectId: string,
  body: { workflow_id: string; reference: string; note: string | null },
): Promise<ApprovalRequest> =>
  authedFetch<ApprovalRequest>(`/projects/${projectId}/approval-requests`, {
    method: 'POST',
    body,
  })

export const decideRequest = (
  projectId: string,
  requestId: string,
  decision: Decision,
  comment: string | null,
): Promise<ApprovalRequest> =>
  authedFetch<ApprovalRequest>(
    `/projects/${projectId}/approval-requests/${requestId}/${decision}`,
    {
      method: 'POST',
      body: { comment },
    },
  )

export const loadHistory = (projectId: string, requestId: string): Promise<ApprovalAction[]> =>
  authedFetch<ApprovalAction[]>(`/projects/${projectId}/approval-requests/${requestId}/actions`)
