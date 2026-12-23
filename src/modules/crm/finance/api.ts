/**
 * The Finance pages' connection to the backend (`/projects/{id}/...`, see the backend's
 * docs/FINANCE_REQUIREMENTS.md). Money arrives as strings so nothing is rounded on the wire and is
 * turned into numbers here, once, for display. What a person types is sent as the typed text, so
 * the server keeps it exact. Totals, statuses and numbers are always the server's: the screen never
 * works them out.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import type { Signature } from '@shared/branding/signature'
import { downloadBlob } from '@shared/utils/download'

const n = (value: string): number => Number(value)
const base = (projectId: string) => `/projects/${projectId}`

function query(params: Record<string, string | number | boolean | undefined | null>): string {
  const q = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') q.set(key, String(value))
  }
  const text = q.toString()
  return text ? `?${text}` : ''
}

/** A fresh key for one attempt. The same key always gives the same record, so a retry is safe. */
export const newKey = (): string => crypto.randomUUID()

// --- invoices -----------------------------------------------------------------------------------

export type InvoiceStatus = 'open' | 'partly_paid' | 'paid' | 'overdue' | 'void'
export type InvoiceFilter = { status: 'all' | 'open' | 'overdue' | 'paid'; q: string }

type ApiInvoiceRow = {
  id: string
  invoice_number: string
  booking_id: string
  booking_number: number
  billed_to_name: string
  /** The flat of the booking; older servers leave it out. */
  unit_number?: string | null
  milestone_name: string | null
  issued_on: string
  due_date: string
  total_amount: string
  received_amount: string
  balance: string
  percent_paid: string
  status: InvoiceStatus
}
export type InvoiceRow = {
  id: string
  number: string
  bookingId: string
  bookingNumber: number
  buyer: string
  /** The flat the invoice is for. */
  unit: string | null
  milestone: string | null
  issuedOn: string
  dueOn: string
  total: number
  received: number
  balance: number
  percentPaid: number
  status: InvoiceStatus
}
const toInvoice = (r: ApiInvoiceRow): InvoiceRow => ({
  id: r.id,
  number: r.invoice_number,
  bookingId: r.booking_id,
  bookingNumber: r.booking_number,
  buyer: r.billed_to_name,
  unit: r.unit_number ?? null,
  milestone: r.milestone_name,
  issuedOn: r.issued_on,
  dueOn: r.due_date,
  total: n(r.total_amount),
  received: n(r.received_amount),
  balance: n(r.balance),
  percentPaid: n(r.percent_paid),
  status: r.status,
})

export const INVOICE_PAGE = 20

export async function loadInvoices(
  projectId: string,
  filter: InvoiceFilter,
  cursor?: string,
): Promise<{ items: InvoiceRow[]; next: string | null }> {
  const page = await authedFetch<{ items: ApiInvoiceRow[]; next_cursor: string | null }>(
    `${base(projectId)}/invoices${query({
      status: filter.status,
      q: filter.q.trim(),
      cursor,
      limit: INVOICE_PAGE,
    })}`,
  )
  return { items: page.items.map(toInvoice), next: page.next_cursor }
}

export type InvoiceStats = {
  invoiced: number
  received: number
  pending: number
  overdue: number
  count: number
  overdueCount: number
  /** Receipts not yet applied to any invoice (project-wide). */
  unapplied: number
}

export async function loadInvoiceStats(
  projectId: string,
  filter: InvoiceFilter,
): Promise<InvoiceStats> {
  const s = await authedFetch<{
    invoiced: string
    received: string
    pending: string
    overdue: string
    invoice_count: number
    overdue_count: number
    unapplied?: string
  }>(`${base(projectId)}/invoices/stats${query({ status: filter.status, q: filter.q.trim() })}`)
  return {
    invoiced: n(s.invoiced),
    received: n(s.received),
    pending: n(s.pending),
    overdue: n(s.overdue),
    count: s.invoice_count,
    overdueCount: s.overdue_count,
    unapplied: n(s.unapplied ?? '0'),
  }
}

export type PaymentMode =
  'cash' | 'cheque' | 'bank_transfer' | 'upi' | 'card' | 'demand_draft' | 'home_loan'
export type ReconState = 'reconciled' | 'match_suggested' | 'unmatched'

export const MODE_LABEL: Record<PaymentMode, string> = {
  bank_transfer: 'Bank transfer (NEFT/RTGS)',
  upi: 'UPI',
  cheque: 'Cheque',
  cash: 'Cash',
  card: 'Card',
  demand_draft: 'Demand draft',
  home_loan: 'Home loan',
}

type ApiInvoiceDetail = ApiInvoiceRow & {
  milestone_id?: string | null
  billed_to_address: string | null
  agreement_value: string
  share_percent: string | null
  taxable_amount: string
  tax_percent: string
  tax_amount: string
  void_reason: string | null
  /** Paid by the buyer and not used by any invoice yet; older servers leave it out. */
  advance_available?: string
  timeline: {
    allocation_id: string
    payment_id: string
    receipt_number: string
    amount: string
    mode: PaymentMode
    reference: string | null
    received_on: string
    recon_state: ReconState
  }[]
  reminders: { id: string; channel: string; sent_at: string; note: string | null }[]
}
export type InvoiceDetail = InvoiceRow & {
  /** Empty for an invoice raised by hand. */
  milestoneId: string | null
  address: string | null
  agreementValue: number
  sharePercent: number | null
  taxable: number
  taxPercent: number
  tax: number
  voidReason: string | null
  /** What the buyer has paid that no invoice has used yet. */
  advance: number
  timeline: {
    id: string
    paymentId: string
    receipt: string
    amount: number
    mode: PaymentMode
    reference: string | null
    on: string
    recon: ReconState
  }[]
  reminders: { id: string; channel: string; at: string; note: string | null }[]
}
const toDetail = (d: ApiInvoiceDetail): InvoiceDetail => ({
  ...toInvoice(d),
  milestoneId: d.milestone_id ?? null,
  address: d.billed_to_address,
  agreementValue: n(d.agreement_value),
  sharePercent: d.share_percent === null ? null : n(d.share_percent),
  taxable: n(d.taxable_amount),
  taxPercent: n(d.tax_percent),
  tax: n(d.tax_amount),
  voidReason: d.void_reason,
  advance: n(d.advance_available ?? '0'),
  timeline: d.timeline.map((t) => ({
    id: t.allocation_id,
    paymentId: t.payment_id,
    receipt: t.receipt_number,
    amount: n(t.amount),
    mode: t.mode,
    reference: t.reference,
    on: t.received_on,
    recon: t.recon_state,
  })),
  reminders: d.reminders.map((r) => ({
    id: r.id,
    channel: r.channel,
    at: r.sent_at,
    note: r.note,
  })),
})

export async function loadInvoice(projectId: string, id: string): Promise<InvoiceDetail> {
  return toDetail(await authedFetch<ApiInvoiceDetail>(`${base(projectId)}/invoices/${id}`))
}

export type NewInvoice = {
  bookingId: string
  /** A milestone of the booking's schedule; leave empty for an ad hoc invoice. */
  milestoneId?: string
  /** Ad hoc only. */
  amount?: string
  description?: string
  dueOn?: string
  taxPercent?: string
}

export async function raiseInvoice(
  projectId: string,
  input: NewInvoice,
  key: string,
): Promise<InvoiceDetail> {
  const adHoc = !input.milestoneId
  return toDetail(
    await authedFetch<ApiInvoiceDetail>(`${base(projectId)}/invoices`, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: {
        booking_id: input.bookingId,
        milestone_id: input.milestoneId || undefined,
        amount: adHoc ? input.amount?.trim() : undefined,
        description: adHoc ? input.description?.trim() || undefined : undefined,
        due_date: input.dueOn || undefined,
        tax_percent: input.taxPercent?.trim() || undefined,
      },
    }),
  )
}

/** What an administrator may correct on an invoice, as typed. */
export type InvoiceEdit = {
  buyer?: string
  address?: string
  /** Only on an invoice raised by hand. */
  description?: string
  amount?: string
  taxPercent?: string
  dueOn?: string
}

/** Correct an invoice. Only what is given changes. Administrators only. */
export const updateInvoice = (projectId: string, invoiceId: string, edit: InvoiceEdit) =>
  authedFetch<void>(`${base(projectId)}/invoices/${invoiceId}`, {
    method: 'PATCH',
    body: {
      billed_to_name: edit.buyer?.trim(),
      billed_to_address: edit.address?.trim(),
      description: edit.description?.trim(),
      amount: edit.amount?.trim(),
      tax_percent: edit.taxPercent?.trim(),
      due_date: edit.dueOn,
    },
  })

/** Delete an invoice that never had a payment. Administrators only. */
export const deleteInvoice = (projectId: string, invoiceId: string, reason: string) =>
  authedFetch<void>(`${base(projectId)}/invoices/${invoiceId}${query({ reason: reason.trim() })}`, {
    method: 'DELETE',
  })

/** Pay the invoice from the buyer's advance, up to its balance. Raising an invoice never does. */
export const applyAdvance = async (projectId: string, invoiceId: string): Promise<InvoiceDetail> =>
  toDetail(
    await authedFetch<ApiInvoiceDetail>(`${base(projectId)}/invoices/${invoiceId}/apply-advance`, {
      method: 'POST',
    }),
  )

type ActionResult = { action: string; changed: number; skipped: number }

export async function voidInvoice(
  projectId: string,
  invoiceId: string,
  reason: string,
): Promise<ActionResult> {
  return authedFetch<ActionResult>(`${base(projectId)}/invoices/actions`, {
    method: 'POST',
    body: { action: 'void', invoice_ids: [invoiceId], reason: reason.trim() },
  })
}

/**
 * The invoice's demand letter in the company's format (a PDF). The server refuses (422) until the
 * project's collection account is set in the project settings.
 */
export const demandLetter = (projectId: string, invoiceId: string) =>
  authedFetch<Blob>(`${base(projectId)}/invoices/${invoiceId}/demand-letter`, {
    responseAs: 'blob',
  })

/** Download the buyer's receipt for one payment (a PDF the server makes). */
export async function downloadReceipt(
  projectId: string,
  payment: { id: string; receipt: string },
): Promise<void> {
  const pdf = await authedFetch<Blob>(`${base(projectId)}/payments/${payment.id}/receipt`, {
    responseAs: 'blob',
  })
  downloadBlob(`Receipt ${payment.receipt.replace(/\//g, '-')}.pdf`, pdf)
}

export type DemandLetterHtmlOut = {
  html: string
  word_filename: string
  buyer_email: string | null
  subject: string
}

export const demandLetterHtml = (projectId: string, invoiceId: string) =>
  authedFetch<DemandLetterHtmlOut>(`${base(projectId)}/invoices/${invoiceId}/demand-letter/html`)

/** The signature for demand letters and invoices. A document is never refused for its signature. */
export const loadSignature = (projectId: string): Promise<Signature | null> =>
  authedFetch<Signature | null>(`${base(projectId)}/signature`).catch(() => null)

export const sendDemandLetterEmail = (
  projectId: string,
  invoiceId: string,
  toEmail?: string,
) =>
  authedFetch<{ sent_to: string }>(
    `${base(projectId)}/invoices/${invoiceId}/demand-letter/email${
      toEmail ? `?to_email=${encodeURIComponent(toEmail)}` : ''
    }`,
    { method: 'POST' },
  )

export async function sendReminder(projectId: string, invoiceId: string): Promise<ActionResult> {
  return authedFetch<ActionResult>(`${base(projectId)}/invoices/actions`, {
    method: 'POST',
    body: { action: 'send_reminder', invoice_ids: [invoiceId], channel: 'manual' },
  })
}

// --- payments -----------------------------------------------------------------------------------

export type NewPayment = {
  bookingId: string
  /** What the person typed, sent as it is. */
  amount: string
  mode: PaymentMode
  reference: string
  instrumentDate?: string
  receivedOn: string
  bankAccountId?: string
  /** Pay this invoice. Without it the oldest due invoices are paid first. */
  invoiceId?: string
  note?: string
}

export type PaymentReceipt = {
  id: string
  receipt: string
  amount: number
  allocated: number
  unallocated: number
}

export async function recordPayment(
  projectId: string,
  input: NewPayment,
  key: string,
): Promise<PaymentReceipt> {
  const r = await authedFetch<{
    id: string
    receipt_number: string
    amount: string
    allocated_amount: string
    unallocated: string
  }>(`${base(projectId)}/payments`, {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      booking_id: input.bookingId,
      amount: input.amount.trim(),
      mode: input.mode,
      reference: input.reference.trim() || undefined,
      instrument_date: input.instrumentDate || undefined,
      received_on: input.receivedOn,
      bank_account_id: input.bankAccountId || undefined,
      note: input.note?.trim() || undefined,
      allocations: input.invoiceId
        ? [{ invoice_id: input.invoiceId, amount: input.amount.trim() }]
        : [],
      auto_allocate: !input.invoiceId,
    },
  })
  return {
    id: r.id,
    receipt: r.receipt_number,
    amount: n(r.amount),
    allocated: n(r.allocated_amount),
    unallocated: n(r.unallocated),
  }
}

// --- receipts not yet applied to an invoice ---------------------------------------------------------

export type UnappliedReceipt = {
  id: string
  receiptNumber: string
  bookingId: string
  bookingNumber: number
  payer: string
  amount: number
  /** The part of the receipt no invoice has been paid from yet. */
  unapplied: number
  mode: string
  reference: string | null
  receivedOn: string
}

export const UNAPPLIED_PAGE = 20

/** Recorded receipts with money still unapplied, newest first, for the whole project. */
export async function loadUnappliedReceipts(
  projectId: string,
  cursor?: string,
): Promise<{ items: UnappliedReceipt[]; next: string | null }> {
  const page = await authedFetch<{
    items: {
      id: string
      receipt_number: string
      booking_id: string
      booking_number: number
      payer_name: string
      amount: string
      unallocated: string
      mode: string
      reference: string | null
      received_on: string
    }[]
    next_cursor: string | null
  }>(
    `${base(projectId)}/payments${query({
      unallocated: 'true',
      status: 'recorded',
      cursor,
      limit: UNAPPLIED_PAGE,
    })}`,
  )
  return {
    items: page.items.map((p) => ({
      id: p.id,
      receiptNumber: p.receipt_number,
      bookingId: p.booking_id,
      bookingNumber: p.booking_number,
      payer: p.payer_name,
      amount: n(p.amount),
      unapplied: n(p.unallocated),
      mode: p.mode,
      reference: p.reference,
      receivedOn: p.received_on,
    })),
    next: page.next_cursor,
  }
}

// --- a booking's money, plans and the picker -------------------------------------------------------

export type BookingPick = {
  id: string
  number: number
  buyer: string
  unit: string
  status: string
  agreementValue: number
}

/** `findBookings` answers with this many at most; the search finds the others. */
export const BOOKINGS_SHOWN = 8

export async function findBookings(projectId: string, q: string): Promise<BookingPick[]> {
  const rows = await authedFetch<
    {
      id: string
      booking_number: number
      buyer_name: string
      unit_number: string
      status: string
      agreement_value: string
    }[]
  >(`${base(projectId)}/finance/bookings${query({ q: q.trim(), limit: BOOKINGS_SHOWN })}`)
  return rows.map((b) => ({
    id: b.id,
    number: b.booking_number,
    buyer: b.buyer_name,
    unit: b.unit_number,
    status: b.status,
    agreementValue: n(b.agreement_value),
  }))
}

type ApiMilestone = {
  id: string
  seq: number
  name: string
  percent: string
  amount: string
  trigger: string
  due_in_days: number
  due_date: string | null
  completed_at: string | null
  invoice_id: string | null
  expected_on?: string | null
}
export type BookingMilestone = {
  id: string
  seq: number
  name: string
  percent: number
  amount: number
  trigger: string
  dueOn: string | null
  completed: boolean
  invoiceId: string | null
  /** A construction stage's estimated end date, from its plan. */
  expectedOn?: string | null
}
const toMilestone = (m: ApiMilestone): BookingMilestone => ({
  id: m.id,
  seq: m.seq,
  name: m.name,
  percent: n(m.percent),
  amount: n(m.amount),
  trigger: m.trigger,
  dueOn: m.due_date,
  completed: m.completed_at !== null,
  invoiceId: m.invoice_id,
  expectedOn: m.expected_on ?? null,
})

/** What one payment paid of one invoice. */
export type PaidInvoice = {
  invoiceId: string
  number: string
  milestone: string | null
  amount: number
}

export type BookingPaymentRow = {
  id: string
  receiptNumber: string
  payerName: string
  amount: number
  allocatedAmount: number
  unallocated: number
  mode: string
  reference: string | null
  receivedOn: string
  status: string
  /** The invoices this payment paid; empty while it is all an advance. */
  paid: PaidInvoice[]
}

export type BookingFinance = {
  id: string
  number: number
  buyer: string
  status: string
  agreementValue: number
  invoiced: number
  received: number
  pending: number
  overdue: number
  advance: number
  milestones: BookingMilestone[]
  invoices: InvoiceRow[]
  payments: BookingPaymentRow[]
}

export async function loadBookingFinance(
  projectId: string,
  bookingId: string,
): Promise<BookingFinance> {
  const b = await authedFetch<{
    booking_id: string
    booking_number: number
    buyer_name: string
    status: string
    agreement_value: string
    invoiced: string
    received: string
    pending: string
    overdue: string
    advance: string
    milestones: ApiMilestone[]
    invoices: ApiInvoiceRow[]
    payments?: {
      id: string
      receipt_number: string
      payer_name: string
      amount: string
      allocated_amount: string
      unallocated: string
      mode: string
      reference: string | null
      received_on: string
      status: string
      /** Older servers leave it out. */
      paid?: {
        invoice_id: string
        invoice_number: string
        milestone_name: string | null
        amount: string
      }[]
    }[]
  }>(`${base(projectId)}/bookings/${bookingId}/finance`)
  return {
    id: b.booking_id,
    number: b.booking_number,
    buyer: b.buyer_name,
    status: b.status,
    agreementValue: n(b.agreement_value),
    invoiced: n(b.invoiced),
    received: n(b.received),
    pending: n(b.pending),
    overdue: n(b.overdue),
    advance: n(b.advance),
    milestones: b.milestones.map(toMilestone),
    invoices: b.invoices.map(toInvoice),
    payments: (b.payments ?? []).map((p) => ({
      id: p.id,
      receiptNumber: p.receipt_number,
      payerName: p.payer_name,
      amount: n(p.amount),
      allocatedAmount: n(p.allocated_amount),
      unallocated: n(p.unallocated),
      mode: p.mode,
      reference: p.reference,
      receivedOn: p.received_on,
      status: p.status,
      paid: (p.paid ?? []).map((i) => ({
        invoiceId: i.invoice_id,
        number: i.invoice_number,
        milestone: i.milestone_name,
        amount: n(i.amount),
      })),
    })),
  }
}

export type PlanStage = {
  id: string
  seq: number
  name: string
  percent: number
  trigger: string
  dueInDays: number
  /** A construction stage's estimated end date, and the day it was completed. */
  expectedOn: string | null
  completedOn: string | null
}

export type Plan = {
  id: string
  name: string
  isDefault: boolean
  isActive: boolean
  /** The tower that follows this plan; its bookings pick it by themselves. */
  towerId: string | null
  milestones: PlanStage[]
}

export async function loadPlans(projectId: string): Promise<Plan[]> {
  const plans = await authedFetch<
    {
      id: string
      name: string
      is_default: boolean
      is_active: boolean
      tower_id?: string | null
      milestones: {
        id: string
        seq: number
        name: string
        percent: string
        trigger: string
        due_in_days: number
        expected_on?: string | null
        completed_on?: string | null
      }[]
    }[]
  >(`${base(projectId)}/payment-plans`)
  return plans.map((p) => ({
    id: p.id,
    name: p.name,
    isDefault: p.is_default,
    isActive: p.is_active,
    towerId: p.tower_id ?? null,
    milestones: p.milestones.map((m) => ({
      id: m.id,
      seq: m.seq,
      name: m.name,
      percent: n(m.percent),
      trigger: m.trigger,
      dueInDays: m.due_in_days,
      expectedOn: m.expected_on ?? null,
      completedOn: m.completed_on ?? null,
    })),
  }))
}

/**
 * Create a payment plan, or change one (its name, default, on/off and instalments). A booking that
 * already follows a plan keeps its own copy, so changing a plan never changes a booking's schedule.
 */
export async function savePlan(
  projectId: string,
  planId: string | null,
  body: Record<string, unknown>,
  isActive = true,
): Promise<void> {
  await authedFetch(
    planId ? `${base(projectId)}/payment-plans/${planId}` : `${base(projectId)}/payment-plans`,
    { method: planId ? 'PATCH' : 'POST', body: planId ? { ...body, is_active: isActive } : body },
  )
}

export async function applyPlan(
  projectId: string,
  bookingId: string,
  planId?: string,
): Promise<void> {
  await authedFetch(`${base(projectId)}/bookings/${bookingId}/payment-plan`, {
    method: 'POST',
    body: { plan_id: planId },
  })
}

/** The project's towers, for a plan that one tower follows. */
export const loadPlanTowers = async (projectId: string) =>
  (await authedFetch<{ towers: { id: string; name: string }[] }>(`${base(projectId)}/structure`))
    .towers

/**
 * A construction stage of a plan is reached (for a tower's plan, the tower's stage). Every live
 * booking on the plan is billed for it, and bookings made later are billed at once.
 */
export const completeStage = (projectId: string, planId: string, seq: number, on?: string) =>
  authedFetch<ActionResult>(`${base(projectId)}/payment-plans/${planId}/stages/${seq}/complete`, {
    method: 'POST',
    body: on ? { completed_on: on } : {},
  })

/** Complete a construction-stage milestone: the server raises its invoice. */
export async function completeMilestone(
  projectId: string,
  milestoneId: string,
): Promise<ActionResult> {
  return authedFetch<ActionResult>(`${base(projectId)}/milestones/actions`, {
    method: 'POST',
    body: { action: 'complete', milestone_ids: [milestoneId] },
  })
}

// --- expenses, investments, accounts --------------------------------------------------------------

export type Head = { id: string; name: string; kind: string; isSystem: boolean }

export async function loadHeads(projectId: string): Promise<Head[]> {
  const rows = await authedFetch<
    { id: string; name: string; kind: string; is_system: boolean; is_active: boolean }[]
  >(`${base(projectId)}/expense-heads`)
  return rows
    .filter((h) => h.is_active)
    .map((h) => ({ id: h.id, name: h.name, kind: h.kind, isSystem: h.is_system }))
}

export type BankAccount = {
  id: string
  name: string
  bank: string
  last4: string
  type: string
  isActive: boolean
}

export async function loadBankAccounts(projectId: string): Promise<BankAccount[]> {
  const rows = await authedFetch<
    {
      id: string
      name: string
      bank_name: string
      account_last4: string
      account_type: string
      is_active: boolean
    }[]
  >(`${base(projectId)}/bank-accounts`)
  return rows.map((a) => ({
    id: a.id,
    name: a.name,
    bank: a.bank_name,
    last4: a.account_last4,
    type: a.account_type,
    isActive: a.is_active,
  }))
}

export type NewExpense = {
  headId: string
  amount: string
  date: string
  payee: string
  reference?: string
  note?: string
  bankAccountId?: string
}

export async function createExpense(
  projectId: string,
  input: NewExpense,
  key: string,
): Promise<void> {
  await authedFetch(`${base(projectId)}/expenses`, {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      head_id: input.headId,
      amount: input.amount.trim(),
      expense_date: input.date,
      payee: input.payee.trim(),
      reference: input.reference?.trim() || undefined,
      note: input.note?.trim() || undefined,
      bank_account_id: input.bankAccountId || undefined,
    },
  })
}

export type NewInvestment = {
  kind: 'equity' | 'loan'
  source: string
  amount: string
  date: string
  interestRate?: string
  note?: string
}

export async function createInvestment(
  projectId: string,
  input: NewInvestment,
  key: string,
): Promise<void> {
  await authedFetch(`${base(projectId)}/investments`, {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: {
      kind: input.kind,
      source_name: input.source.trim(),
      amount: input.amount.trim(),
      invested_on: input.date,
      interest_rate: input.kind === 'loan' ? input.interestRate?.trim() || undefined : undefined,
      note: input.note?.trim() || undefined,
    },
  })
}

// --- cash flow and profit and loss ---------------------------------------------------------------

export type Granularity = 'month' | 'quarter'
export type CashFlow = {
  from: string
  /** Exclusive. */
  to: string
  equity: number
  loans: number
  invested: number
  inflow: number
  outflow: number
  cashInHand: number
  series: {
    period: string
    invested: number
    inflow: number
    outflow: number
    net: number
    cashInHand: number
  }[]
  byHead: { head: string; amount: number }[]
  /** Where the money in came from: the milestone each payment paid, and the rest. */
  bySource: { head: string; amount: number }[]
  /** All that is still unpaid on open invoices: the Dashboard's "Receivable, open invoices". */
  expected: number
}

export async function loadCashFlow(projectId: string, granularity: Granularity): Promise<CashFlow> {
  const c = await authedFetch<{
    date_from: string
    date_to: string
    equity: string
    loans: string
    invested: string
    inflow: string
    outflow: string
    cash_in_hand: string
    series: {
      period: string
      invested: string
      inflow: string
      outflow: string
      net: string
      cash_in_hand: string
    }[]
    outflow_by_head: { head: string; amount: string }[]
    /** Older servers leave it out. */
    inflow_by_source?: { head: string; amount: string }[]
    expected_inflow: { period: string; amount: string }[]
    /** Older servers leave it out. */
    open_invoices_total?: string
  }>(`${base(projectId)}/cash-flow${query({ granularity })}`)
  return {
    from: c.date_from,
    to: c.date_to,
    equity: n(c.equity),
    loans: n(c.loans),
    invested: n(c.invested),
    inflow: n(c.inflow),
    outflow: n(c.outflow),
    cashInHand: n(c.cash_in_hand),
    series: c.series.map((p) => ({
      period: p.period,
      invested: n(p.invested),
      inflow: n(p.inflow),
      outflow: n(p.outflow),
      net: n(p.net),
      cashInHand: n(p.cash_in_hand),
    })),
    byHead: c.outflow_by_head.map((h) => ({ head: h.head, amount: n(h.amount) })),
    bySource: (c.inflow_by_source ?? []).map((h) => ({ head: h.head, amount: n(h.amount) })),
    expected: c.open_invoices_total
      ? n(c.open_invoices_total)
      : c.expected_inflow.reduce((sum, e) => sum + n(e.amount), 0),
  }
}

export type ProfitLoss = {
  from: string
  to: string
  revenue: number
  otherIncome: number
  totalCosts: number
  profit: number
  steps: { label: string; amount: number; kind: 'revenue' | 'income' | 'cost' | 'profit' }[]
  completion: number | null
}

export async function loadProfitLoss(projectId: string): Promise<ProfitLoss> {
  const p = await authedFetch<{
    date_from: string
    date_to: string
    revenue: string
    other_income: string
    total_costs: string
    profit: string
    waterfall: { label: string; amount: string; kind: 'revenue' | 'income' | 'cost' | 'profit' }[]
    completion_percent: string | null
  }>(`${base(projectId)}/profit-loss`)
  return {
    from: p.date_from,
    to: p.date_to,
    revenue: n(p.revenue),
    otherIncome: n(p.other_income),
    totalCosts: n(p.total_costs),
    profit: n(p.profit),
    steps: p.waterfall.map((s) => ({ label: s.label, amount: n(s.amount), kind: s.kind })),
    completion: p.completion_percent === null ? null : n(p.completion_percent),
  }
}

// --- reconciliation --------------------------------------------------------------------------------

export type ReconTab = 'to_review' | 'matched' | 'all'
export type Suggestion = {
  matchId: string
  kind: 'payment' | 'expense' | 'adjustment'
  label: string
  confidence: number | null
}
export type StatementLine = {
  id: string
  date: string
  description: string
  reference: string | null
  /** Positive for money in, negative for money out. */
  amount: number
  state: 'matched' | 'to_review'
  matchId: string | null
  matchedLabel: string | null
  suggestion: Suggestion | null
}
export type BookItem = {
  kind: 'payment' | 'expense'
  id: string
  date: string
  title: string
  reference: string | null
  amount: number
}
export type Reconciliation = {
  account: BankAccount
  summary: {
    month: string
    status: 'open' | 'closed'
    totalLines: number
    matchedLines: number
    toReviewLines: number
    bookBalance: number
    bankBalance: number
    uncleared: number
    unpresented: number
    difference: number
    explained: boolean
    canClose: boolean
  }
  lines: StatementLine[]
  uncleared: BookItem[]
  unpresented: BookItem[]
}

type ApiBookItem = {
  kind: 'payment' | 'expense'
  id: string
  date: string
  title: string
  reference: string | null
  amount: string
}
const toBookItem = (b: ApiBookItem): BookItem => ({ ...b, amount: n(b.amount) })

export async function loadReconciliation(
  projectId: string,
  accountId: string,
  month: string,
  tab: ReconTab,
): Promise<Reconciliation> {
  const r = await authedFetch<{
    account: {
      id: string
      name: string
      bank_name: string
      account_last4: string
      account_type: string
      is_active: boolean
    }
    summary: {
      month: string
      status: 'open' | 'closed'
      total_lines: number
      matched_lines: number
      to_review_lines: number
      book_balance: string
      bank_balance: string
      uncleared_deposits: string
      unpresented_payments: string
      difference: string
      explained: boolean
      can_close: boolean
    }
    lines: {
      id: string
      txn_date: string
      description: string
      reference: string | null
      debit: string
      credit: string
      state: 'matched' | 'to_review'
      match_id: string | null
      matched_label: string | null
      suggestion: {
        match_id: string
        kind: Suggestion['kind']
        label: string
        confidence: number | null
      } | null
    }[]
    uncleared_deposits: ApiBookItem[]
    unpresented_payments: ApiBookItem[]
  }>(`${base(projectId)}/bank-accounts/${accountId}/reconciliation${query({ month, tab })}`)
  const a = r.account
  return {
    account: {
      id: a.id,
      name: a.name,
      bank: a.bank_name,
      last4: a.account_last4,
      type: a.account_type,
      isActive: a.is_active,
    },
    summary: {
      month: r.summary.month,
      status: r.summary.status,
      totalLines: r.summary.total_lines,
      matchedLines: r.summary.matched_lines,
      toReviewLines: r.summary.to_review_lines,
      bookBalance: n(r.summary.book_balance),
      bankBalance: n(r.summary.bank_balance),
      uncleared: n(r.summary.uncleared_deposits),
      unpresented: n(r.summary.unpresented_payments),
      difference: n(r.summary.difference),
      explained: r.summary.explained,
      canClose: r.summary.can_close,
    },
    lines: r.lines.map((l) => ({
      id: l.id,
      date: l.txn_date,
      description: l.description,
      reference: l.reference,
      amount: n(l.credit) - n(l.debit),
      state: l.state,
      matchId: l.match_id,
      matchedLabel: l.matched_label,
      suggestion: l.suggestion
        ? {
            matchId: l.suggestion.match_id,
            kind: l.suggestion.kind,
            label: l.suggestion.label,
            confidence: l.suggestion.confidence,
          }
        : null,
    })),
    uncleared: r.uncleared_deposits.map(toBookItem),
    unpresented: r.unpresented_payments.map(toBookItem),
  }
}

export type StatementReport = {
  dryRun: boolean
  ok: boolean
  totalRows: number
  newLines: number
  duplicateLines: number
  errors: { row: number; message: string }[]
}

export const MAX_STATEMENT_BYTES = 5 * 1024 * 1024

/** Check (`dryRun`) or add a CSV bank statement. The file is the request body. */
export async function uploadStatement(
  projectId: string,
  accountId: string,
  file: File,
  dryRun: boolean,
): Promise<StatementReport> {
  const r = await authedFetch<{
    dry_run: boolean
    ok: boolean
    total_rows: number
    new_lines: number
    duplicate_lines: number
    errors: { row: number; message: string }[]
  }>(
    `${base(projectId)}/bank-statements${query({ bank_account_id: accountId, dry_run: dryRun })}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'text/csv', 'X-File-Name': encodeURIComponent(file.name) },
      body: file,
      timeoutMs: 60_000,
    },
  )
  return {
    dryRun: r.dry_run,
    ok: r.ok,
    totalRows: r.total_rows,
    newLines: r.new_lines,
    duplicateLines: r.duplicate_lines,
    errors: r.errors,
  }
}

export type ReconAction =
  | { action: 'auto_match'; bankAccountId: string; month: string }
  | { action: 'confirm' | 'reject' | 'unmatch'; matchId: string }
  | { action: 'record_interest' | 'record_charges'; lineId: string }

export async function reconAction(
  projectId: string,
  input: ReconAction,
): Promise<{ confirmed: number; suggested: number; detail: string | null }> {
  const body =
    input.action === 'auto_match'
      ? { action: input.action, bank_account_id: input.bankAccountId, month: input.month }
      : 'lineId' in input
        ? { action: input.action, line_id: input.lineId }
        : { action: input.action, match_id: input.matchId }
  return authedFetch(`${base(projectId)}/reconciliation/actions`, { method: 'POST', body })
}

export async function periodAction(
  projectId: string,
  input: { action: 'close' | 'reopen'; accountId: string; month: string; reason?: string },
): Promise<void> {
  await authedFetch(`${base(projectId)}/reconciliation/periods/actions`, {
    method: 'POST',
    body: {
      action: input.action,
      bank_account_id: input.accountId,
      month: input.month,
      reason: input.reason?.trim() || undefined,
    },
  })
}

/** How far construction has got on a date: the figure revenue is worked out from. */
export async function createCompletion(
  projectId: string,
  input: { asOf: string; percent: string; note?: string },
): Promise<void> {
  await authedFetch(`${base(projectId)}/completion-snapshots`, {
    method: 'POST',
    body: {
      as_of: input.asOf,
      percent_complete: input.percent.trim(),
      note: input.note?.trim() || undefined,
    },
  })
}

export type NewBankAccount = {
  name: string
  bank: string
  last4: string
  type: 'current' | 'escrow' | 'savings'
  openingBalance: string
  openingDate: string
}

export async function createBankAccount(projectId: string, input: NewBankAccount): Promise<void> {
  await authedFetch(`${base(projectId)}/bank-accounts`, {
    method: 'POST',
    body: {
      name: input.name.trim(),
      bank_name: input.bank.trim(),
      account_last4: input.last4.trim(),
      account_type: input.type,
      opening_balance: input.openingBalance.trim() || '0',
      opening_date: input.openingDate,
    },
  })
}
