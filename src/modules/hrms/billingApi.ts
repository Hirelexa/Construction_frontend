import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import type { PageResponse } from './hrmsApi'

/** Wage registers, contractor invoices, payments, reconciliation and labour cost. */

export type WageLine = {
  id: string
  worker_id: string
  worker_code: string | null
  worker_name: string | null
  approved_days: string
  approved_hours: string
  overtime_hours: string
  daily_rate: string | null
  gross_wages: string
  overtime_amount: string
  lawful_deductions: string
  net_wages: string
}
export type WageRegister = {
  id: string
  contractor_id: string
  project_id: string
  period_start: string
  period_end: string
  status: 'draft' | 'approved' | 'paid'
  approved_at: string | null
  worker_count: number
  gross_wages: string
  overtime_amount: string
  lawful_deductions: string
  net_wages: string
  lines: WageLine[] | null
}

export type InvoiceStatus =
  'submitted' | 'manpower_verified' | 'records_verified' | 'approved' | 'rejected' | 'paid'
export type Invoice = {
  id: string
  invoice_no: string
  contractor_id: string
  work_order_id: string
  period_start: string
  period_end: string
  amount: string
  tax: string
  retention: string
  deductions: string
  net_amount: string
  status: InvoiceStatus
  decision_note: string | null
  documents: string[]
  created_at: string
  muster_roll_ids: string[]
  paid_amount: string
  balance: string
}
export type InvoiceInput = {
  invoice_no: string
  work_order_id: string
  muster_roll_ids: string[]
  tax?: string
  retention?: string
  deductions?: string
  declared_amount?: string | null
}

export type PaymentMode = 'bank_transfer' | 'cheque' | 'cash' | 'upi'
export type Payment = {
  id: string
  invoice_id: string
  amount: string
  paid_on: string | null
  mode: PaymentMode
  reference: string | null
  status: string
  created_at: string
}
export type PaymentInput = {
  amount: string
  mode: PaymentMode
  reference?: string | null
  paid_on: string
}

export type Reconciliation = {
  uninvoiced_rolls: {
    muster_roll_id: string
    contractor_id: string | null
    work_order_id: string | null
    work_date: string
    total_wage: string | null
  }[]
  uninvoiced_total: string
  mismatched_invoices: {
    invoice_id: string
    invoice_no: string
    invoice_amount: string
    rolls_total: string
  }[]
}

export type LabourCostEntry = {
  id: string
  project_id: string
  work_order_id: string
  muster_roll_id: string
  period: string
  regular_wages: string
  overtime_wages: string
  total: string
  finance_ref: string | null
  posted_at: string | null
}
export type LabourCost = PageResponse<LabourCostEntry> & {
  sum_regular: string
  sum_overtime: string
  sum_total: string
}

const H = '/hrms'

export const listWageRegisters = () =>
  fetchEveryPage<PageResponse<WageRegister>>(`${H}/wage-registers`)
export const getWageRegister = (id: string) =>
  authedFetch<WageRegister>(`${H}/wage-registers/${id}`)
export const createWageRegister = (body: {
  contractor_id: string
  project_id: string
  period_start: string
  period_end: string
}) => authedFetch<WageRegister>(`${H}/wage-registers`, { method: 'POST', body })
export const updateWageLine = (
  registerId: string,
  lineId: string,
  body: { lawful_deductions: string; reason: string },
) =>
  authedFetch<WageRegister>(`${H}/wage-registers/${registerId}/lines/${lineId}`, {
    method: 'PATCH',
    body,
  })
export const approveWageRegister = (id: string) =>
  authedFetch<WageRegister>(`${H}/wage-registers/${id}/approve`, { method: 'POST', body: {} })

export const listInvoices = () => fetchEveryPage<PageResponse<Invoice>>(`${H}/invoices`)
export const submitInvoice = (body: InvoiceInput) =>
  authedFetch<Invoice>(`${H}/invoices`, { method: 'POST', body })
export const invoiceAction = (
  id: string,
  action: 'verify-manpower' | 'verify-records' | 'approve',
) => authedFetch<Invoice>(`${H}/invoices/${id}/${action}`, { method: 'POST', body: {} })
export const rejectInvoice = (id: string, reason: string) =>
  authedFetch<Invoice>(`${H}/invoices/${id}/reject`, { method: 'POST', body: { reason } })

export const listPayments = () => fetchEveryPage<PageResponse<Payment>>(`${H}/payments`)
export const addPayment = (invoiceId: string, body: PaymentInput) =>
  authedFetch<Payment>(`${H}/invoices/${invoiceId}/payments`, { method: 'POST', body })

export const getReconciliation = () => authedFetch<Reconciliation>(`${H}/billing/reconciliation`)
export const getLabourCost = () => fetchEveryPage<LabourCost>(`${H}/labour-cost`)
