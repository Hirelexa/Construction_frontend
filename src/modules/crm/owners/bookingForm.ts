import type {
  ApplicantBody,
  BayType,
  BookableUnit,
  BookingDraft,
  LeadPick,
  NewBookingBody,
  ParkingLevel,
  PaymentMode,
  PossibleMatch,
  RelationType,
  Signatory,
} from './api'

/**
 * The "New booking" form: its state, its rules, its cost sheet arithmetic and the request it
 * becomes. Nothing here talks to the server, so every rule can be tested on its own.
 *
 * The server owns the price. The cost sheet on screen is only a preview: the request carries the
 * unit cost, the GST rate and the parking, and the server works out the discount, the charge lines
 * and the agreement value itself.
 */

export const STEPS = [
  { id: 'lead', label: 'Lead & unit' },
  { id: 'applicants', label: 'Applicants' },
  { id: 'cost', label: 'Cost sheet' },
  { id: 'payment', label: 'Booking payment' },
  { id: 'review', label: 'Review & terms' },
] as const

export type StepId = (typeof STEPS)[number]['id']

export const SALUTATIONS = ['Mr', 'Mrs', 'Ms', 'Dr'] as const
export const RELATIONS = ['Son of', 'Daughter of', 'Wife of', 'Husband of'] as const
/** The printed form sells parking by basement level and bay type. */
export const PARKING_TYPES = ['No parking', 'Side by side', 'Back to back'] as const
export const PARKING_LEVELS: readonly ParkingLevel[] = ['B1', 'B2']
/** The parking value of a form that picked one of the project's priced packages (B1, B1+B2 ...). */
export const PARKING_PACKAGE = 'Package'
/** The parking value of a form whose buyer picked exact bays; the server prices each bay. */
export const PARKING_BAYS = 'Chosen bays'
const BAY_WIRE: Record<string, BayType> = {
  'Side by side': 'side_by_side',
  'Back to back': 'back_to_back',
}

/** The six signature boxes of the printed form, in print order. */
export const SIGNATORIES: readonly { id: Signatory; label: string }[] = [
  { id: 'applicant_1', label: 'Applicant 1' },
  { id: 'applicant_2', label: 'Applicant 2' },
  { id: 'sales', label: 'Sales' },
  { id: 'customer_support', label: 'Customer Support' },
  { id: 'finance', label: 'Finance' },
  { id: 'management', label: 'Management' },
]
const SIGNATORY_IDS = new Set<string>(SIGNATORIES.map((s) => s.id))
export const PAYMENT_MODES = ['CHEQUE', 'NEFT / RTGS', 'UPI', 'DEMAND DRAFT', 'CASH'] as const

/** What the screen's choices are called on the wire. */
export const RELATION_WIRE: Record<string, RelationType> = {
  'Son of': 'son_of',
  'Daughter of': 'daughter_of',
  'Wife of': 'wife_of',
  'Husband of': 'husband_of',
}
export const MODE_WIRE: Record<(typeof PAYMENT_MODES)[number], PaymentMode> = {
  CHEQUE: 'cheque',
  'NEFT / RTGS': 'bank_transfer',
  UPI: 'upi',
  'DEMAND DRAFT': 'demand_draft',
  CASH: 'cash',
}

/** What the booking amount is checked against: the share of the grand total due as AOS. */
export const AOS_SHARE = 0.2
export const AOS_DAYS = 15
export const DEFAULT_GST = '5'

export type Applicant = {
  salutation: string
  fullName: string
  dob: string
  relation: string
  relativeName: string
  occupation: string
  pan: string
  aadhaar: string
  mobile: string
  email: string
  landmark: string
  address: string
  city: string
  state: string
  postalCode: string
  /** An existing customer chosen from the matches: the request then sends this id, not the details. */
  customerId?: string
  /** The applicant's photograph, uploaded as a KYC photo once the booking is made. Never drafted. */
  photo?: File | null
}

export type BookingForm = {
  projectId: string
  leadId: string
  unitId: string
  bookedOn: string
  applicants: [Applicant, Applicant]
  /** Whether the optional second applicant is switched on. */
  second: boolean
  superBuiltUp: string
  builtUp: string
  carpet: string
  /** The unit's listed price, which the server charges. The cost may only go down from it. */
  listPrice: string
  unitCost: string
  extraCharges: { reason: string; amount: string }[]
  parking: string
  /** The priced package chosen from the project's parking price list; the server sets its price. */
  parkingOptionId: string
  /** The exact bays picked in the flat's tower (only with `PARKING_BAYS`). */
  parkingBayIds: string[]
  parkingLevel: string
  /** The bay's size for the Agreement of Sale, for example "9 x 18 ft". */
  parkingSize: string
  slots: string
  parkingAmount: string
  gstRate: string
  corpusFund: string
  cautionDeposit: string
  amount: string
  mode: string
  chequeNo: string
  bank: string
  paymentDate: string
  accepted: boolean
  /** The signature boxes ticked now; the rest can be ticked later on the booking. */
  signatures: Signatory[]
  notes: string
}

export const today = (): string => new Date().toISOString().slice(0, 10)

export const emptyApplicant = (): Applicant => ({
  salutation: '',
  fullName: '',
  dob: '',
  relation: '',
  relativeName: '',
  occupation: '',
  pan: '',
  aadhaar: '',
  mobile: '',
  email: '',
  landmark: '',
  address: '',
  city: '',
  state: '',
  postalCode: '',
})

export const emptyForm = (projectId: string): BookingForm => ({
  projectId,
  leadId: '',
  unitId: '',
  bookedOn: today(),
  applicants: [emptyApplicant(), emptyApplicant()],
  second: false,
  superBuiltUp: '',
  builtUp: '',
  carpet: '',
  listPrice: '',
  unitCost: '',
  extraCharges: [],
  parking: PARKING_TYPES[0],
  parkingOptionId: '',
  parkingBayIds: [],
  parkingLevel: PARKING_LEVELS[0],
  parkingSize: '',
  slots: '1',
  parkingAmount: '',
  gstRate: DEFAULT_GST,
  corpusFund: '',
  cautionDeposit: '',
  amount: '',
  mode: PAYMENT_MODES[0],
  chequeNo: '',
  bank: '',
  paymentDate: today(),
  accepted: false,
  signatures: [],
  notes: '',
})

/** How a lead is named in lists and on the applicant: its name, or its number when it has none. */
export const leadName = (l: {
  first_name: string
  last_name: string
  lead_number: string
}): string => `${l.first_name} ${l.last_name}`.trim() || l.lead_number

// --- numbers -----------------------------------------------------------------------------------

/** A typed amount as a number; empty or unreadable is 0. */
export const num = (text: string): number => {
  const n = Number(text.replace(/,/g, '').trim())
  return Number.isFinite(n) && n > 0 ? n : 0
}

const isAmount = (text: string): boolean =>
  text.trim() === '' || /^\d+(\.\d{1,2})?$/.test(text.trim())

/** Rupees rounded to paise, so the screen and the server add up to the same figure. */
export const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100

/** A money string for the API: two decimals, no grouping. */
export const wire = (n: number): string => round2(n).toFixed(2)

export type CostSheet = {
  unitCost: number
  extraChargesTotal: number
  parking: number
  subtotal: number
  gst: number
  grandTotal: number
  corpusFund: number
  cautionDeposit: number
  aos: number
  /** The grand total less the booking amount, which is what is still due as AOS. */
  aosBalance: number
}

export function costSheet(f: BookingForm): CostSheet {
  const unitCost = round2(num(f.unitCost))
  const extraChargesTotal = round2(
    (f.extraCharges ?? []).reduce((sum, ch) => sum + Math.max(0, num(ch.amount)), 0),
  )
  const parking = f.parking === PARKING_TYPES[0] ? 0 : round2(num(f.parkingAmount))
  const subtotal = round2(unitCost + extraChargesTotal + parking)
  const gst = round2((subtotal * Math.min(num(f.gstRate), 100)) / 100)
  const grandTotal = round2(subtotal + gst)
  const aos = round2(grandTotal * AOS_SHARE)
  return {
    unitCost,
    extraChargesTotal,
    parking,
    subtotal,
    gst,
    grandTotal,
    corpusFund: round2(num(f.corpusFund)),
    cautionDeposit: round2(num(f.cautionDeposit)),
    aos,
    aosBalance: Math.max(0, round2(aos - num(f.amount))),
  }
}

/** The day the AOS is due: 15 days after the booking date, as day/month/year. */
export function aosDue(bookedOn: string): string {
  const d = new Date(`${bookedOn || today()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + AOS_DAYS)
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`
}

export function ageOf(dob: string, now = new Date()): string {
  if (!dob) return ''
  const born = new Date(`${dob}T00:00:00Z`)
  if (Number.isNaN(born.getTime()) || born > now) return ''
  let age = now.getUTCFullYear() - born.getUTCFullYear()
  const before =
    now.getUTCMonth() < born.getUTCMonth() ||
    (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
  if (before) age -= 1
  return String(age)
}

// --- what goes to the server -------------------------------------------------------------------

/** An Indian mobile as `+91XXXXXXXXXX`, or null when it is not one. */
export function normalizeMobile(text: string): string | null {
  const m = text.replace(/[\s()-]/g, '').match(/^(?:\+?91|0)?([6-9]\d{9})$/)
  return m ? `+91${m[1]}` : null
}

/** What the signed-in role may save through the booking request. */
export type Abilities = {
  /** `owners:edit`: the applicants (customers and buyers) and the corpus fund and caution deposit. */
  applicants: boolean
  /** `finance:payments`: the booking amount recorded as a receipt, with its mode and reference. */
  payments: boolean
}

export const ALL_ABILITIES: Abilities = { applicants: true, payments: true }

const text = (v: string): string | undefined => v.trim() || undefined

function applicantBody(a: Applicant): ApplicantBody {
  const full_name = a.fullName.trim()
  // An existing customer is used as it is: nothing else about the person is sent.
  if (a.customerId) return { full_name, customer_id: a.customerId }
  const aadhaar = a.aadhaar.replace(/\s/g, '')
  return {
    full_name,
    salutation: text(a.salutation),
    relation_type: RELATION_WIRE[a.relation],
    relative_name: text(a.relativeName),
    occupation: text(a.occupation),
    date_of_birth: text(a.dob),
    pan: text(a.pan.toUpperCase()),
    // Only the last four digits ever leave the form.
    aadhaar_last4: aadhaar.length === 12 ? aadhaar.slice(-4) : undefined,
    phone: normalizeMobile(a.mobile) ?? undefined,
    email: text(a.email),
    address_line: text(a.address.slice(0, 300)),
    landmark: text(a.landmark),
    city: text(a.city),
    state: text(a.state),
    postal_code: text(a.postalCode),
  }
}

/**
 * The one request that makes the booking. The server works out the discount, GST and totals, saves
 * the buyers and deposits and records the payment. A section the role may not save is left out:
 * without `owners:edit` there are no applicants or deposits, and without `finance:payments` the
 * booking amount goes as the token amount instead of a payment.
 */
export function bookingRequest(f: BookingForm, can: Abilities = ALL_ABILITIES): NewBookingBody {
  const c = costSheet(f)
  const body: NewBookingBody = { unit_id: f.unitId, lead_id: f.leadId }
  if (f.bookedOn) body.booked_on = f.bookedOn

  if (can.applicants) {
    body.applicants = (f.second ? f.applicants : [f.applicants[0]]).map(applicantBody)
  }

  body.cost = { unit_cost: wire(c.unitCost), gst_rate: wire(num(f.gstRate)) }
  const chargeLines = (f.extraCharges ?? [])
    .filter((ch) => ch.reason.trim() && num(ch.amount) > 0)
    .map((ch) => ({ name: ch.reason.trim(), amount: wire(num(ch.amount)) }))
  if (chargeLines.length > 0) body.charge_lines = chargeLines
  if (f.parking === PARKING_PACKAGE && f.parkingOptionId) {
    body.cost.parking_option_id = f.parkingOptionId
  } else if (f.parking === PARKING_BAYS) {
    // The bays go as they are; the server prices each one and adds them to the agreement value.
    if (f.parkingBayIds.length > 0) body.parking_slot_ids = f.parkingBayIds
  } else if (f.parking !== PARKING_TYPES[0]) {
    body.cost.parking = {
      type: BAY_WIRE[f.parking] ?? 'side_by_side',
      level: (PARKING_LEVELS as readonly string[]).includes(f.parkingLevel)
        ? (f.parkingLevel as ParkingLevel)
        : PARKING_LEVELS[0],
      ...(f.parkingSize.trim() ? { size: f.parkingSize.trim().slice(0, 40) } : {}),
      slots: Number(f.slots) || 1,
      amount: wire(c.parking),
    }
  }
  if (can.applicants) {
    if (c.corpusFund > 0) body.cost.corpus_fund = wire(c.corpusFund)
    if (c.cautionDeposit > 0) body.cost.caution_deposit = wire(c.cautionDeposit)
  }

  const amount = num(f.amount)
  if (amount > 0) {
    if (!can.payments) {
      body.token_amount = wire(amount)
    } else {
      const mode = MODE_WIRE[f.mode as (typeof PAYMENT_MODES)[number]] ?? 'cash'
      body.payment = { amount: wire(amount), mode, received_on: f.paymentDate }
      if (mode !== 'cash') {
        body.payment.reference = text(f.chequeNo)
        body.payment.drawee_bank = text(f.bank)
      }
      if (mode === 'cheque' || mode === 'demand_draft') body.payment.instrument_date = f.paymentDate
    }
  }

  // Applicant 2's box only counts when there is a second applicant.
  const signatures = f.signatures.filter((s) => s !== 'applicant_2' || f.second)
  body.terms = {
    accepted: f.accepted,
    signed: signatures.includes('applicant_1'),
    signatures,
    notes: text(f.notes),
  }
  return body
}

/**
 * The applicant a matching customer belongs to: the one with the same phone or email, otherwise the
 * first one that has not chosen a customer yet.
 */
export function applicantFor(f: BookingForm, match: PossibleMatch): 0 | 1 | null {
  const people: (0 | 1)[] = f.second ? [0, 1] : [0]
  const same = (i: 0 | 1) => {
    const a = f.applicants[i]
    const email = a.email.trim().toLowerCase()
    return (
      (match.phone !== null && normalizeMobile(a.mobile) === match.phone) ||
      (match.email !== null && email !== '' && email === match.email.toLowerCase())
    )
  }
  return (
    people.find((i) => !f.applicants[i].customerId && same(i)) ??
    people.find((i) => !f.applicants[i].customerId) ??
    null
  )
}

// --- drafts ------------------------------------------------------------------------------------
// The server keeps one draft per person and project. It stores `form` as it is sent, apart from
// PAN and Aadhaar keys, which it removes; the form never sends them in the first place.

const DRAFT_VERSION = 1

/** What goes in the draft's `form`: the fields and the lead and unit rows shown on step one. */
export function draftPayload(
  f: BookingForm,
  lead: LeadPick | null,
  unit: BookableUnit | null,
): Record<string, unknown> {
  const applicants = f.applicants.map((a) => {
    const kept: Partial<Applicant> = { ...a }
    delete kept.pan
    delete kept.aadhaar
    delete kept.photo
    return kept
  })
  return { version: DRAFT_VERSION, fields: { ...f, applicants }, lead, unit }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Copies the keys of `blank` that `from` holds with the same type, so a stale shape cannot leak in. */
function pick<T extends object>(blank: T, from: unknown): T {
  const out: Record<string, unknown> = { ...(blank as Record<string, unknown>) }
  if (isRecord(from)) {
    for (const [key, value] of Object.entries(blank)) {
      if (typeof from[key] === typeof value) out[key] = from[key]
    }
  }
  return out as T
}

/**
 * A saved draft as form state. A draft in a shape this screen did not save (or none of its fields)
 * still gives back its lead and unit, so the held unit is not lost.
 */
export function readDraft(
  draft: BookingDraft,
  projectId: string,
): { form: BookingForm; lead: LeadPick | null; unit: BookableUnit | null } {
  const { form: stored } = draft
  const fields = isRecord(stored.fields) ? stored.fields : {}
  const rows = fields.applicants
  if (stored.version !== DRAFT_VERSION || !Array.isArray(rows) || rows.length !== 2) {
    const form = emptyForm(projectId)
    return {
      form: { ...form, leadId: draft.lead_id ?? '', unitId: draft.unit_id ?? '' },
      lead: null,
      unit: null,
    }
  }
  const form: BookingForm = {
    ...pick(emptyForm(projectId), fields),
    applicants: rows.map((row) => {
      const a = pick(emptyApplicant(), row)
      const customerId = isRecord(row) && typeof row.customerId === 'string' ? row.customerId : ''
      // PAN and Aadhaar are never kept: they are asked for again.
      return { ...a, pan: '', aadhaar: '', ...(customerId ? { customerId } : {}) }
    }) as BookingForm['applicants'],
    leadId: draft.lead_id ?? '',
    unitId: draft.unit_id ?? '',
    projectId,
  }
  if (!(PAYMENT_MODES as readonly string[]).includes(form.mode)) form.mode = PAYMENT_MODES[0]
  const packaged = form.parking === PARKING_PACKAGE && form.parkingOptionId !== ''
  const baysPicked = form.parking === PARKING_BAYS && form.parkingBayIds.length > 0
  if (!packaged && !baysPicked && !(PARKING_TYPES as readonly string[]).includes(form.parking)) {
    form.parking = PARKING_TYPES[0]
    form.parkingOptionId = ''
    form.parkingBayIds = []
  }
  if (!(PARKING_LEVELS as readonly string[]).includes(form.parkingLevel)) {
    form.parkingLevel = PARKING_LEVELS[0]
  }
  form.signatures = Array.isArray(form.signatures)
    ? form.signatures.filter((s) => SIGNATORY_IDS.has(s))
    : []
  const row = (value: unknown, id: string) =>
    isRecord(value) && value.id === id ? (value as unknown) : null
  return {
    form,
    lead: row(stored.lead, form.leadId) as LeadPick | null,
    unit: row(stored.unit, form.unitId) as BookableUnit | null,
  }
}

// --- rules -------------------------------------------------------------------------------------

export type Errors = Partial<Record<string, string>>

const PAN = /^[A-Z]{5}\d{4}[A-Z]$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function applicantErrors(a: Applicant, required: boolean): Errors {
  const e: Errors = {}
  if (!a.fullName.trim()) e.fullName = 'Enter the full name'
  if (required || a.mobile.trim()) {
    if (normalizeMobile(a.mobile) === null) e.mobile = 'Enter a valid mobile number'
  } else if (!a.email.trim() && !a.customerId) {
    // The server makes a new customer only from a phone number or an email address.
    e.mobile = 'Enter a mobile number or an email'
  }
  if (a.email.trim() && !EMAIL.test(a.email.trim())) e.email = 'Enter a valid email'
  // PAN is mandatory on the printed form. An existing customer is used as it is.
  if (!a.customerId && !a.pan.trim()) e.pan = 'PAN is mandatory'
  else if (a.pan.trim() && !PAN.test(a.pan.trim().toUpperCase())) {
    e.pan = 'PAN looks like ABCDE1234F'
  }
  if (a.aadhaar.trim() && !/^\d{12}$/.test(a.aadhaar.replace(/\s/g, ''))) {
    e.aadhaar = 'Aadhaar has 12 digits'
  }
  if (a.dob && ageOf(a.dob) === '') e.dob = 'Date of birth cannot be in the future'
  return e
}

/** Problems per step. A step with no entry is complete. */
export function validate(f: BookingForm, can: Abilities = ALL_ABILITIES): Record<StepId, Errors> {
  const lead: Errors = {}
  if (!f.projectId) lead.projectId = 'Select a project'
  if (!f.leadId) lead.leadId = 'Select a lead'
  if (!f.unitId) lead.unitId = 'Select a unit'

  // Without `owners:edit` no applicant is sent (the buyer is the lead), so none is checked.
  const applicants: Errors = {}
  if (can.applicants) {
    const first = applicantErrors(f.applicants[0], true)
    for (const [k, v] of Object.entries(first)) applicants[`a0.${k}`] = v
    if (f.second) {
      for (const [k, v] of Object.entries(applicantErrors(f.applicants[1], false))) {
        applicants[`a1.${k}`] = v
      }
    }
  }

  const cost: Errors = {}
  const list = num(f.listPrice)
  if (num(f.unitCost) <= 0) cost.unitCost = 'Enter the unit cost'
  else if (list > 0 && num(f.unitCost) > list) {
    cost.unitCost = 'The unit cost cannot be more than the unit’s listed price'
  }
  // The deposits are only sent (and only shown) with `owners:edit`.
  const amounts = can.applicants
    ? (['unitCost', 'parkingAmount', 'corpusFund', 'cautionDeposit'] as const)
    : (['unitCost', 'parkingAmount'] as const)
  for (const key of amounts) {
    if (key === 'parkingAmount' && (f.parking === PARKING_PACKAGE || f.parking === PARKING_BAYS)) {
      continue // the list's price, or each bay's own
    }
    if (!isAmount(f[key])) cost[key] = 'Enter an amount'
  }
  if (f.parking === PARKING_PACKAGE) {
    if (!f.parkingOptionId) cost.parkingAmount = 'Choose a parking package'
  } else if (f.parking === PARKING_BAYS) {
    if (f.parkingBayIds.length === 0) cost.parkingAmount = 'Choose at least one bay'
  } else if (f.parking !== PARKING_TYPES[0]) {
    if (num(f.parkingAmount) <= 0) cost.parkingAmount = 'Enter the parking amount'
    const slots = Number(f.slots)
    if (!Number.isInteger(slots) || slots < 1 || slots > 20) cost.slots = 'Enter 1 to 20 slots'
    if (!(PARKING_LEVELS as readonly string[]).includes(f.parkingLevel)) {
      cost.parkingLevel = 'Choose B1 or B2'
    }
  }
  if (!/^\d+(\.\d{1,2})?$/.test(f.gstRate.trim()) || num(f.gstRate) > 100) {
    cost.gstRate = 'Enter a rate from 0 to 100'
  }
  for (const ch of f.extraCharges ?? []) {
    const hasReason = ch.reason.trim().length > 0
    const hasAmt = ch.amount.trim().length > 0
    if ((hasReason || hasAmt) && (!hasReason || !isAmount(ch.amount) || num(ch.amount) <= 0)) {
      cost.extraCharges = 'Enter a reason and a positive amount for each price addition'
      break
    }
  }

  const payment: Errors = {}
  if (!isAmount(f.amount)) payment.amount = 'Enter an amount'
  else if (num(f.amount) > costSheet(f).grandTotal && costSheet(f).grandTotal > 0) {
    payment.amount = 'The booking amount cannot be more than the grand total'
  }
  // The payment is recorded as a receipt, so it needs what a receipt needs. With no amount there is
  // no payment, and nothing more is asked.
  if (can.payments && isAmount(f.amount) && num(f.amount) > 0) {
    const mode = f.mode
    if (mode !== 'CASH' && !f.chequeNo.trim()) {
      payment.chequeNo =
        mode === 'CHEQUE'
          ? 'Enter the cheque number'
          : mode === 'DEMAND DRAFT'
            ? 'Enter the demand draft number'
            : 'Enter the reference number (UTR or transaction id)'
    }
    if (!f.paymentDate) {
      payment.paymentDate =
        mode === 'CHEQUE'
          ? 'Enter the date on the cheque'
          : mode === 'DEMAND DRAFT'
            ? 'Enter the date on the demand draft'
            : 'Enter the payment date'
    }
  }

  const review: Errors = {}
  if (!f.accepted) review.accepted = 'The customer must accept the terms and conditions'

  return { lead, applicants, cost, payment, review }
}

/** The first step that still has a problem, or null when the form can be submitted. */
export function firstBadStep(errors: Record<StepId, Errors>): number | null {
  const i = STEPS.findIndex((s) => Object.keys(errors[s.id]).length > 0)
  return i < 0 ? null : i
}

// --- terms -------------------------------------------------------------------------------------
// The terms and conditions come from the server (`getBookingTerms`): each project keeps its own
// (the printed form's, naming its permits), or the default terms with the AOS rules filled in.
