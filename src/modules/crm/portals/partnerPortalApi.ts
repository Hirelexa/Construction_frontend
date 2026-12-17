/**
 * The Channel Partner portal's connection to the backend (`/partner-portal/...`). Every call is
 * about the signed-in partner only: the server finds the partner from the login, so nothing here
 * sends a partner id. Amounts arrive as decimal strings and are converted only to be shown.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { downloadBlob } from '@shared/utils/download'

export type PortalProject = {
  project_id: string
  project_name: string
  is_active: boolean
  rate_percent: string | null
}

export type PortalMe = {
  id: string
  partner_code: string
  name: string
  company_name: string | null
  email: string | null
  phone_e164: string | null
  status: 'pending' | 'active' | 'suspended' | 'terminated'
  pan_last4: string | null
  bank: {
    bank_name: string | null
    account_holder: string
    account_last4: string
    ifsc: string
  } | null
  projects: PortalProject[]
}

export type PortalSummary = {
  leads: number
  site_visit_leads: number
  booked_leads: number
  bookings: number
  booking_value: string
  commission: { status: string; count: number; net_payable: string }[]
  paid_net: string
  outstanding_net: string
}

export type PortalLead = {
  id: string
  lead_number: number
  name: string
  phone_masked: string | null
  project_id: string
  project_name: string | null
  /** Where the lead stands for the partner, not the company's internal stage. */
  stage: 'Submitted' | 'Visited' | 'Booked' | 'Rejected'
  site_visit_count: number
  booked: boolean
  created_at: string
}

export type PortalCommission = {
  id: string
  project_id: string
  project_name: string | null
  booking_id: string | null
  booking_number: number | null
  buyer_name: string | null
  unit_number: string | null
  gross_amount: string
  gst_amount: string
  tds_amount: string
  net_payable: string
  status: string
  paid_at: string | null
  created_at: string
}

export type PortalPage<T> = { items: T[]; total: number; limit: number; offset: number }

export const PORTAL_ROWS = 20

const query = (page: number) => `?limit=${PORTAL_ROWS}&offset=${(page - 1) * PORTAL_ROWS}`

export const loadPortalMe = () => authedFetch<PortalMe>('/partner-portal/me')
export const loadPortalSummary = () => authedFetch<PortalSummary>('/partner-portal/summary')
export const loadPortalLeads = (page: number) =>
  authedFetch<PortalPage<PortalLead>>(`/partner-portal/leads${query(page)}`)
export const loadPortalCommissions = (page: number) =>
  authedFetch<PortalPage<PortalCommission>>(`/partner-portal/commissions${query(page)}`)

export type PortalProjectAvailability = {
  project_id: string
  project_name: string
  available: number
  released: number
  unit_types: { unit_type: string; available: number; released: number }[]
}

export const loadPortalProjects = () =>
  authedFetch<PortalProjectAvailability[]>('/partner-portal/projects')

export type NewPortalLead = { project_id: string; name: string; phone: string; note?: string }

/** Register a customer. The server credits the signed-in partner; a duplicate answers 409. */
export const registerPortalLead = (lead: NewPortalLead) =>
  authedFetch<{ lead_number: string }>('/partner-portal/leads', { method: 'POST', body: lead })

/** The commission statement as CSV, downloaded through the browser. The server audits it. */
export async function downloadStatement(): Promise<void> {
  const blob = await authedFetch<Blob>('/partner-portal/commissions/export', {
    responseAs: 'blob',
  })
  if (typeof URL.createObjectURL !== 'function') return
  downloadBlob('commission-statement.csv', blob)
}
