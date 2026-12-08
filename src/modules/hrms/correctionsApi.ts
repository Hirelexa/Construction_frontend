import { authedFetch } from '@shared/auth/authedFetch'

export type Correction = {
  id: string
  raised_as: 'site_manager' | 'contractor_dispute' | 'employee'
  subject_kind: 'employee' | 'worker'
  subject_name: string
  subject_code: string
  context: string | null
  work_date: string | null
  current_check_in_at: string | null
  current_check_out_at: string | null
  proposed_changes: Record<string, string>
  reason: string
  status: 'pending' | 'approved' | 'rejected'
  decision_note: string | null
  created_at: string
  decided_at: string | null
}

export const RAISED_BY: Record<Correction['raised_as'], string> = {
  employee: 'Employee regularisation',
  contractor_dispute: 'Contractor dispute',
  site_manager: 'Site manager correction',
}

export const loadCorrections = () =>
  authedFetch<{ items: Correction[]; total: number }>('/hrms/corrections?limit=100')

export const decideCorrection = (id: string, body: { approve: boolean; note: string | null }) =>
  authedFetch<Correction>(`/hrms/corrections/${id}/decision`, { method: 'POST', body })
