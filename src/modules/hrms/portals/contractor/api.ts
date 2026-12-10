import { authedFetch } from '@shared/auth/authedFetch'

export type ContractorDashboard = {
  workers: number
  active_workers: number
  deployed_workers: number
  projects: number
  submitted_attendance: number
}

export type ContractorProfile = {
  id: string
  name: string
  trade: string
  contact_person: string | null
  phone: string | null
  status: string
}

export const contractorDisplayName = (profile: ContractorProfile) =>
  profile.contact_person?.trim() || profile.name

export type ContractorTrade = {
  id: string
  code: string
  name: string
  skill_category: string | null
}

export type ContractorWorker = {
  id: string
  worker_code: string
  contractor_id: string
  full_name: string
  mobile: string | null
  trade_id: string | null
  trade_name: string
  custom_trade_name?: string | null
  skill_level: string | null
  experience_years: number | null
  status: string
  created_at: string
}

export type ContractorAttendance = {
  id: string
  attendance_code: string
  work_date: string
  project_id: string
  work_site_id: string
  contractor_id: string
  worker_id: string
  status: string
  regular_hours: string
  overtime_hours: string
  source: string
  state: string
}

export type ContractorDispute = {
  id: string
  target_attendance_id: string | null
  proposed_changes: Record<string, unknown>
  reason: string
  evidence_key: string | null
  status: string
  created_at: string
}

export type Page<T> = { items: T[]; total: number; limit: number; offset: number }

export const loadContractorDashboard = () =>
  authedFetch<ContractorDashboard>('/hrms/contractor/dashboard')
export const loadContractorProfiles = () =>
  authedFetch<ContractorProfile[]>('/hrms/contractor/profile')
export const updateContractorProfile = (body: {
  contractor_id: string
  contact_person?: string | null
  phone?: string | null
}) =>
  authedFetch<ContractorProfile>('/hrms/contractor/profile', {
    method: 'PATCH',
    body,
  })
export const loadContractorTrades = () =>
  authedFetch<ContractorTrade[]>('/hrms/contractor/trades')
export const loadContractorWorkers = (contractorId?: string) =>
  authedFetch<Page<ContractorWorker>>(
    `/hrms/contractor/workers?limit=100${contractorId ? `&contractor_id=${encodeURIComponent(contractorId)}` : ''}`,
  )
export const registerContractorWorker = (body: {
  contractor_id: string
  full_name: string
  trade_id: string | null
  custom_trade_name: string | null
  skill_level: string
  mobile: string | null
}) =>
  authedFetch<ContractorWorker>('/hrms/contractor/workers', {
    method: 'POST',
    body,
  })
export const loadContractorAttendance = () =>
  authedFetch<Page<ContractorAttendance>>('/hrms/contractor/attendance?limit=100')
export const loadContractorDisputes = () =>
  authedFetch<Page<ContractorDispute>>('/hrms/contractor/disputes?limit=100')
export const createContractorDispute = (body: {
  target_attendance_id: string
  proposed_changes: Partial<Record<'check_in_at' | 'check_out_at', string>>
  reason: string
}) =>
  authedFetch<ContractorDispute>('/hrms/contractor/disputes', {
    method: 'POST',
    body,
  })
