import type { Allocation, MappingDraft, PaymentProof, SubmissionCreate } from './rc2.generated'
import { monthFromRc2, monthToRc2 } from './dates'

/** Adapters between the RC2 wire shapes and the legacy (runtime) routes. Pure and unit tested. */

// --- legacy sales targets (YYYY-MM) <-> RC2 first-of-month dates ---------------------------------
export type LegacyTargetCell = {
  tower_id: string
  month: string
  target_units: number
  avg_price: string | null
}
export type Rc2TargetCell = {
  tower_id: string
  month: string
  target_units: number
  avg_price: string | null
}
export const targetCellFromLegacy = (c: LegacyTargetCell): Rc2TargetCell => ({
  ...c,
  month: monthToRc2(c.month),
})
export const targetCellToLegacy = (c: Rc2TargetCell): LegacyTargetCell => ({
  ...c,
  month: monthFromRc2(c.month),
})

// --- payment plan lines ---------------------------------------------------------------------------
export type LegacyTrigger = MappingDraft['trigger']
export const LEGACY_TRIGGERS: readonly LegacyTrigger[] = [
  'on_booking',
  'on_agreement',
  'on_registration',
  'on_date',
  'on_stage',
]
export type LegacyMilestone = {
  seq: number
  name?: string
  percent: string
  due_in_days: number
  trigger: LegacyTrigger
}
/** sequence→seq, percentage→percent, offset_days→due_in_days. Possession is never aliased. */
export const mappingToLegacy = (m: MappingDraft): LegacyMilestone => ({
  seq: m.sequence,
  percent: m.percentage,
  due_in_days: m.offset_days,
  trigger: m.trigger,
})
export const mappingFromLegacy = (
  m: LegacyMilestone,
  ctx: Pick<MappingDraft, 'payment_plan_id' | 'plan_version' | 'scope' | 'certificate_policy'>,
): MappingDraft => ({
  ...ctx,
  sequence: m.seq,
  percentage: m.percent,
  offset_days: m.due_in_days,
  trigger: m.trigger,
})

export type PlanLineIssue = { line?: number; message: string }
/** 1..30 lines, positive 2dp percentages totalling 100, unique names, 0..365 days. */
export function validatePlanLines(
  lines: readonly { name: string; percent: string; due_in_days: number }[],
): PlanLineIssue[] {
  const issues: PlanLineIssue[] = []
  if (lines.length < 1 || lines.length > 30) issues.push({ message: 'A plan has 1 to 30 lines.' })
  const seen = new Set<string>()
  let total = 0n
  lines.forEach((l, i) => {
    const key = l.name.trim().toLowerCase()
    if (!key) issues.push({ line: i, message: 'Name is required.' })
    else if (seen.has(key)) issues.push({ line: i, message: 'Names must be unique.' })
    seen.add(key)
    const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(l.percent.trim())
    if (!m) issues.push({ line: i, message: 'Percentage needs up to two decimals.' })
    else {
      const basis = BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0') || '0')
      if (basis <= 0n) issues.push({ line: i, message: 'Percentage must be above zero.' })
      total += basis
    }
    if (!Number.isInteger(l.due_in_days) || l.due_in_days < 0 || l.due_in_days > 365)
      issues.push({ line: i, message: 'Due days run from 0 to 365.' })
  })
  if (total !== 10000n) issues.push({ message: 'Percentages must total exactly 100.' })
  return issues
}

// --- payments ------------------------------------------------------------------------------------
export const PAYMENT_MODES = [
  'cash',
  'cheque',
  'bank_transfer',
  'upi',
  'card',
  'demand_draft',
  'home_loan',
] as const
export type PaymentMode = (typeof PAYMENT_MODES)[number]
export const MAX_ALLOCATIONS = 50
export const isPaymentMode = (v: string): v is PaymentMode =>
  (PAYMENT_MODES as readonly string[]).includes(v)

export type LegacyPaymentCreate = {
  booking_id: string
  amount: string
  mode: PaymentMode
  received_on: string
  reference?: string
  instrument_date?: string
  bank_account_id?: string
  payer_name?: string
  drawee_bank?: string
  note?: string
  allocations?: Allocation[]
  auto_allocate?: boolean
}
/** Which fields a mode needs, for the conditional form. */
export const modeFields = (mode: PaymentMode) => ({
  reference: mode !== 'cash',
  instrumentDate: mode === 'cheque' || mode === 'demand_draft',
  draweeBank: mode === 'cheque' || mode === 'demand_draft',
})

const clean = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(
    Object.entries(o).filter(
      ([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0),
    ),
  ) as T

/** Evidence → PaymentCreate: proof_id is dropped and empty optionals omitted. Never both allocations and auto_allocate. */
export function submissionToPaymentCreate(s: PaymentProof): LegacyPaymentCreate {
  const { proof_id: _proof, ...rest } = s
  void _proof
  const trimmed = Object.fromEntries(
    Object.entries(rest).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]),
  ) as unknown as LegacyPaymentCreate
  if (trimmed.allocations?.length && trimmed.auto_allocate)
    throw new Error('Use explicit allocations or auto_allocate, not both.')
  if ((trimmed.allocations?.length ?? 0) > MAX_ALLOCATIONS)
    throw new Error(`At most ${MAX_ALLOCATIONS} allocations.`)
  return clean(trimmed)
}
export const isLinkedPayment = (s: SubmissionCreate): boolean => 'payment_id' in s

export type PaymentRowLike = {
  recon_state: string
  allocated_amount: string
  unallocated: string
  status: string
}
/** PaymentRow → RC2 Submission vocabulary. match_suggested is never clearance. */
export const paymentRowToSubmissionView = (r: PaymentRowLike) => ({
  reconciliation: r.recon_state,
  allocated: r.allocated_amount,
  unallocated: r.unallocated,
  payment_status: r.status,
  cleared: r.recon_state === 'reconciled',
})

/** Reason rules for legacy /payments/actions bounce, void and RC2 return/reject etc. */
export const reasonValid = (reason: string): boolean => {
  const t = reason.trim()
  return t.length >= 3 && t.length <= 300
}
