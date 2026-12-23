import { authedFetch } from '@shared/auth/authedFetch'
import { ApiError } from '@shared/api/client'

/** Existing (legacy) reads the follow-up, loan and refund screens combine with the RC2 records. */
export type Settlement = {
  id: string
  booking_id: string
  received_amount: string
  forfeited_amount: string
  refund_amount: string
  refunded_amount: string
  reason: string
  decided_at: string
}

/** A booking's cancellation settlement, or null when it has none (the server answers 404). */
export async function getSettlement(
  projectId: string,
  bookingId: string,
): Promise<Settlement | null> {
  try {
    return await authedFetch<Settlement>(`/projects/${projectId}/bookings/${bookingId}/settlement`)
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null
    throw e
  }
}

/** What a cancelled booking keeps and why. The server works out the refund and refuses a booking
 * that is not cancelled, or one that already has a settlement. */
export const createSettlement = (
  projectId: string,
  bookingId: string,
  body: { forfeited_amount: string; reason: string },
) =>
  authedFetch<Settlement>(`/projects/${projectId}/bookings/${bookingId}/settlement`, {
    method: 'POST',
    body,
  })

export type PaymentLite = {
  id: string
  receipt_number: string
  amount: string
  allocated_amount: string
  mode: string
  reference: string | null
  received_on: string
  status: string
}

export async function bookingPayments(
  projectId: string,
  bookingId: string,
): Promise<PaymentLite[]> {
  const r = await authedFetch<{ payments?: PaymentLite[] }>(
    `/projects/${projectId}/bookings/${bookingId}/finance`,
  )
  return r.payments ?? []
}

export type ReminderLog = {
  id: string
  booking_id: string | null
  invoice_id: string | null
  channel: string
  stage: string
  status: string
  sent_at: string
}

export async function reminderLogs(projectId: string): Promise<ReminderLog[]> {
  const r = await authedFetch<ReminderLog[] | { items: ReminderLog[] }>(
    `/projects/${projectId}/payment-reminders/logs`,
  )
  return Array.isArray(r) ? r : r.items
}

export type DisbursalPack = {
  demand_letter_id: string
  letter_number: string
  milestone_name: string
  amount_due: string
  due_date: string
  checklist: unknown[]
}

export type OpenInvoice = {
  id: string
  invoice_number: string
  milestone_name: string | null
  due_date: string
  balance: string
  status: string
}

/** A booking's demands that still have a balance (for loan splits). */
export async function openInvoices(projectId: string, bookingId: string): Promise<OpenInvoice[]> {
  const r = await authedFetch<{ invoices?: OpenInvoice[] }>(
    `/projects/${projectId}/bookings/${bookingId}/finance`,
  )
  return (r.invoices ?? []).filter((i) => i.status !== 'paid' && i.status !== 'void')
}

export type BankLine = {
  id: string
  txn_date: string
  description: string
  reference: string | null
  debit: string
  credit: string
  state: string
}

/** Statement lines of one account and month (bank-side view used to reconcile a payout). */
export async function bankLines(
  projectId: string,
  accountId: string,
  month: string,
): Promise<BankLine[]> {
  const r = await authedFetch<{ lines: BankLine[] }>(
    `/projects/${projectId}/bank-accounts/${accountId}/reconciliation?month=${encodeURIComponent(`${month}-01`)}`,
  )
  return r.lines
}
