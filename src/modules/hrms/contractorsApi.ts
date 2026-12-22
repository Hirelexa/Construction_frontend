import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import type { PageResponse } from './hrmsApi'

/** The expanded contractor master. PAN and the bank account number are never returned: the list
 * carries the last four, and a person with the reveal permission can ask for the full value. */

export type ContractorType = 'contractor' | 'subcontractor' | 'supplier' | 'labour_supplier'
export type ContractorFull = {
  id: string
  name: string
  trade: string
  contact_person: string | null
  phone: string | null
  registration_no: string | null
  status: 'active' | 'inactive'
  contractor_code: string | null
  company_name: string | null
  contractor_type: ContractorType | null
  email: string | null
  address: string | null
  pan_last4: string | null
  gstin: string | null
  registration_valid_to: string | null
  bank_beneficiary: string | null
  bank_name: string | null
  bank_ifsc: string | null
  bank_account_last4: string | null
  authorised_representative: string | null
  escalation_contact: string | null
}
export type ContractorInput = {
  name?: string
  trade?: string
  company_name?: string | null
  contractor_type?: ContractorType | null
  contractor_code?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  pan?: string | null
  gstin?: string | null
  bank_beneficiary?: string | null
  bank_name?: string | null
  bank_ifsc?: string | null
  bank_account?: string | null
  status?: 'active' | 'inactive'
}

const CONTRACTORS = '/hrms/labour/contractors'

export const listContractorsFull = () =>
  fetchEveryPage<PageResponse<ContractorFull>>(`${CONTRACTORS}`)
export const createContractorFull = (body: ContractorInput & { name: string; trade: string }) =>
  authedFetch<ContractorFull>(CONTRACTORS, { method: 'POST', body })
export const updateContractorFull = (id: string, body: ContractorInput) =>
  authedFetch<ContractorFull>(`${CONTRACTORS}/${id}`, { method: 'PATCH', body })
export const revealContractorField = (id: string, field: 'pan' | 'bank_account') =>
  authedFetch<{ field: string; value: string }>(`${CONTRACTORS}/${id}/reveal`, {
    method: 'POST',
    body: { field },
  })

export type ContractorUser = {
  account_id: string
  name: string
  email: string
  role: string
  status: 'active' | 'revoked'
}

export const listContractorUsers = (contractorId: string) =>
  authedFetch<ContractorUser[]>(`/hrms/workforce/contractors/${contractorId}/users`)
export const removeContractorUser = (contractorId: string, accountId: string) =>
  authedFetch<void>(`/hrms/workforce/contractors/${contractorId}/users/${accountId}`, {
    method: 'DELETE',
  })

/** Invite someone to act for this contractor: an HRMS "Contractor" role invitation. */
export async function inviteContractorUser(
  contractorId: string,
  body: { email: string; name: string },
): Promise<void> {
  const roles = await authedFetch<{ id: string; name: string }[]>(
    '/admin/module-roles?module_id=hrms',
  )
  const role = roles.find((r) => r.name === 'Contractor')
  if (!role) throw new Error('The HRMS Contractor role is not set up for this company.')
  await authedFetch('/admin/invitations', {
    method: 'POST',
    body: {
      email: body.email,
      name: body.name,
      target_type: 'module',
      target_module_id: 'hrms',
      module_role_id: role.id,
      contractor_id: contractorId,
    },
  })
}
