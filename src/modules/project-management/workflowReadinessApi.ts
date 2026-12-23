/** Whether billing batches and refunds can be sent for approval on a project, and the default setup. */
import { authedFetch } from '@shared/auth/authedFetch'

export type WorkflowReadiness = {
  subject_type: 'billing_batch' | 'refund_request'
  /** Null when the project has no workflow for this kind yet. */
  workflow_id: string | null
  workflow_status: 'active' | 'draft' | null
  /** The roles of the project team that approve it, and how many people can. */
  approver_roles: string[]
  approver_count: number
  ready: boolean
  /** What is missing, in the server's words. */
  message: string | null
  /** True only in the answer of the call that created the workflow. */
  created: boolean
}

type Answer = { items: WorkflowReadiness[] }

export const loadWorkflowReadiness = async (projectId: string): Promise<WorkflowReadiness[]> =>
  (await authedFetch<Answer>(`/projects/${projectId}/approval-workflows/readiness`)).items

/** Create the workflows that are missing; the ones the project already has stay as they are. */
export const createDefaultWorkflows = async (projectId: string): Promise<WorkflowReadiness[]> =>
  (
    await authedFetch<Answer>(`/projects/${projectId}/approval-workflows/defaults`, {
      method: 'POST',
    })
  ).items
