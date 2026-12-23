import type { BillingBatch, Rc2Operation } from './rc2.generated'

/**
 * Operations the backend added after the published contracts, declared by hand in the same shape as
 * the generated ones. When a contract that contains them is published, generate them from it and
 * remove them here.
 */

/** A billing batch without its lines, as the list shows it. */
export interface BillingBatchSummary {
  id: string
  project_id: string
  version: number
  status: BillingBatch['status']
  currency: string
  total: string
  booking_count: number
  certificate_id: string
  certificate_label: string
  created_at: string
  created_by: string | null
  submitted_by: string | null
  approval_request_id: string | null
}

export interface BillingBatchPage {
  items: BillingBatchSummary[]
  next_cursor: string | null
}

export const ADDED_OPERATIONS = [
  {
    operationId: 'listBillingBatches',
    method: 'GET',
    path: '/billing-batches',
    permission: null,
    idempotent: false,
    query: ['status', 'cursor', 'limit'],
    requiredQuery: [],
    pathParams: [],
    body: null,
    status: 200,
    response: 'BillingBatchPage',
  },
] as const satisfies readonly Rc2Operation[]

export type AddedOperationId = (typeof ADDED_OPERATIONS)[number]['operationId']
