/**
 * Readiness & Activation: the gates a project has to pass, and its activation. Reading and changing
 * both need `roles:manage`; the server enforces it, the screens only follow it. The gates are read
 * from the project by the server each time, so what is shown here is never a guess.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import type { PageStatus } from '@modules/admin/foundation/foundationApi'

export type GateKind = 'computed' | 'approval' | 'manual'
export type GateStatus = 'complete' | 'under_review' | 'pending'

export type Gate = {
  key: string
  /** `GATE-01` */
  code: string
  title: string
  kind: GateKind
  responsible: string
  mandatory: boolean
  status: GateStatus
  cleared: boolean
  /** What is done, or what is still to do. */
  detail: string
  evidence: string | null
  due_date: string | null
  notes: string | null
  attested: boolean
  /** A manual gate someone may attest. */
  can_attest: boolean
}

export type Activation = {
  project_status: string
  /** What stands between the project and activation, or null when it can go ahead. */
  blocked_by: string | null
  request_code: string | null
  request_status: string | null
  can_request: boolean
  can_activate: boolean
  activated: boolean
}

export type Readiness = {
  gates: Gate[]
  mandatory: number
  /** Mandatory gates that pass. */
  cleared: number
  activation: Activation
}

export type ReadinessSummary = {
  status: PageStatus
  gates: number
  mandatory: number
  cleared: number
  open_gates: string[]
  activated: boolean
}

export type ActivationEvent = {
  id: string
  kind: 'attested' | 'withdrawn' | 'requested' | 'activated'
  summary: string
  actor_name: string
  created_at: string
}

export type GateInput = {
  mandatory: boolean
  responsible: string | null
  due_date: string | null
  evidence: string | null
  notes: string | null
  attested: boolean
}

export const loadReadiness = (projectId: string): Promise<Readiness> =>
  authedFetch<Readiness>(`/projects/${projectId}/readiness`)

export const loadReadinessSummary = (projectId: string): Promise<ReadinessSummary> =>
  authedFetch<ReadinessSummary>(`/projects/${projectId}/readiness-summary`)

export const loadActivationHistory = (projectId: string): Promise<ActivationEvent[]> =>
  authedFetch<ActivationEvent[]>(`/projects/${projectId}/readiness-history`)

export const saveGate = (projectId: string, key: string, body: GateInput): Promise<Gate> =>
  authedFetch<Gate>(`/projects/${projectId}/readiness-gates/${key}`, { method: 'PUT', body })

export const requestActivation = (projectId: string): Promise<Readiness> =>
  authedFetch<Readiness>(`/projects/${projectId}/activation-request`, { method: 'POST' })

export const activateProject = (projectId: string): Promise<Readiness> =>
  authedFetch<Readiness>(`/projects/${projectId}/activate`, { method: 'POST' })
