/**
 * The organization's projects, as the server stores them (`/projects`). Reading is open to everyone
 * who can sign in; creating and changing are for `roles:manage` only, and the server enforces that.
 */
import { authedFetch } from '../auth/authedFetch'
import { allPages } from '../api/projects'

export type ProjectStatus = 'planning' | 'active' | 'completed' | 'archived'

export type ProjectDetail = {
  id: string
  code: string
  name: string
  city: string | null
  status: ProjectStatus
  address: string | null
  rera_number: string | null
  /** `YYYY-MM-DD` */
  launch_date: string | null
  /** `YYYY-MM-DD` */
  possession_date: string | null
  /** The booking form's terms, one per numbered term; null shows the default terms. */
  booking_terms?: string[] | null
  /** Levied when a booking misses its Agreement of Sale; null uses the default charge. */
  aos_cancellation_charge?: string | null
  /** The account buyers pay into, printed in full on every demand letter. */
  collection_account_name?: string | null
  collection_account_no?: string | null
  collection_ifsc?: string | null
  collection_bank?: string | null
  collection_branch?: string | null
  created_at: string
  updated_at: string
}

/**
 * What can be sent. A field left out is not sent; an empty string for a field that may be empty is
 * sent as `null` (clears it). The code is never sent: the server makes it from the name and it
 * cannot change afterwards.
 */
export type ProjectInput = {
  name?: string
  city?: string | null
  status?: ProjectStatus
  address?: string | null
  rera_number?: string | null
  launch_date?: string | null
  possession_date?: string | null
  /** Empty or null goes back to the default terms. */
  booking_terms?: string[] | null
  aos_cancellation_charge?: string | null
  collection_account_name?: string | null
  collection_account_no?: string | null
  collection_ifsc?: string | null
  collection_bank?: string | null
  collection_branch?: string | null
}

const NULLABLE = [
  'city',
  'address',
  'rera_number',
  'launch_date',
  'possession_date',
  'collection_account_name',
  'collection_account_no',
  'collection_ifsc',
  'collection_bank',
  'collection_branch',
] as const

/** The request body: trimmed text, and empty text for a nullable field as `null`. */
function toBody(input: ProjectInput): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  if (input.name !== undefined) body.name = input.name.trim()
  if (input.status !== undefined) body.status = input.status
  for (const key of NULLABLE) {
    const value = input[key]
    if (value !== undefined) body[key] = value === null || value.trim() === '' ? null : value.trim()
  }
  if (input.booking_terms !== undefined) {
    const terms = (input.booking_terms ?? []).map((t) => t.trim()).filter(Boolean)
    body.booking_terms = terms.length > 0 ? terms : null
  }
  if (input.aos_cancellation_charge !== undefined) {
    const charge = input.aos_cancellation_charge?.trim() ?? ''
    body.aos_cancellation_charge = charge === '' ? null : Number(charge).toFixed(2)
  }
  return body
}

/** Every project of the organization, archived ones included. */
export const loadAllProjects = (): Promise<ProjectDetail[]> =>
  allPages<ProjectDetail>('/projects', 100)

export const createProject = (input: ProjectInput): Promise<ProjectDetail> =>
  authedFetch<ProjectDetail>('/projects', { method: 'POST', body: toBody(input) })

export const updateProject = (id: string, input: ProjectInput): Promise<ProjectDetail> =>
  authedFetch<ProjectDetail>(`/projects/${id}`, { method: 'PATCH', body: toBody(input) })
