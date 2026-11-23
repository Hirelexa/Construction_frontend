/**
 * The "New booking" form: its state, its rules and its cost sheet arithmetic. Nothing here talks to
 * the server, so every rule can be tested on its own.
 *
 * The server owns the price. The cost sheet on screen is a preview that is sent as a discount plus
 * charge lines, so the server's agreement value equals the grand total shown here.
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
export const PARKING_TYPES = ['No parking', 'Open parking', 'Covered parking'] as const
export const PAYMENT_MODES = ['CHEQUE', 'NEFT / RTGS', 'UPI', 'DEMAND DRAFT', 'CASH'] as const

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
  pan: string
  aadhaar: string
  mobile: string
  email: string
  landmark: string
  address: string
  city: string
  state: string
  postalCode: string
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
  parking: string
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
  signed: boolean
  notes: string
}

export const today = (): string => new Date().toISOString().slice(0, 10)

export const emptyApplicant = (): Applicant => ({
  salutation: '',
  fullName: '',
  dob: '',
  relation: '',
  relativeName: '',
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
  parking: PARKING_TYPES[0],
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
  signed: false,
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
  const parking = f.parking === PARKING_TYPES[0] ? 0 : round2(num(f.parkingAmount))
  const subtotal = round2(unitCost + parking)
  const gst = round2((subtotal * Math.min(num(f.gstRate), 100)) / 100)
  const grandTotal = round2(subtotal + gst)
  const aos = round2(grandTotal * AOS_SHARE)
  return {
    unitCost,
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

export type ChargeLine = { name: string; amount: string }

/** The discount and charge lines that make the server's agreement value equal the grand total. */
export function priceInputs(f: BookingForm): { discount: string; lines: ChargeLine[] } {
  const c = costSheet(f)
  const discount = Math.max(0, round2(num(f.listPrice) - c.unitCost))
  const lines: ChargeLine[] = []
  if (c.parking > 0)
    lines.push({ name: `Car parking (${f.parking.toLowerCase()})`, amount: wire(c.parking) })
  if (c.gst > 0) lines.push({ name: `GST (${f.gstRate.trim()}%)`, amount: wire(c.gst) })
  return { discount: wire(discount), lines }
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
  }
  if (a.email.trim() && !EMAIL.test(a.email.trim())) e.email = 'Enter a valid email'
  if (a.pan.trim() && !PAN.test(a.pan.trim().toUpperCase())) e.pan = 'PAN looks like ABCDE1234F'
  if (a.aadhaar.trim() && !/^\d{12}$/.test(a.aadhaar.replace(/\s/g, ''))) {
    e.aadhaar = 'Aadhaar has 12 digits'
  }
  if (a.dob && ageOf(a.dob) === '') e.dob = 'Date of birth cannot be in the future'
  return e
}

/** Problems per step. A step with no entry is complete. */
export function validate(f: BookingForm): Record<StepId, Errors> {
  const lead: Errors = {}
  if (!f.projectId) lead.projectId = 'Select a project'
  if (!f.leadId) lead.leadId = 'Select a lead'
  if (!f.unitId) lead.unitId = 'Select a unit'

  const applicants: Errors = {}
  const first = applicantErrors(f.applicants[0], true)
  for (const [k, v] of Object.entries(first)) applicants[`a0.${k}`] = v
  if (f.second) {
    for (const [k, v] of Object.entries(applicantErrors(f.applicants[1], false))) {
      applicants[`a1.${k}`] = v
    }
  }

  const cost: Errors = {}
  const list = num(f.listPrice)
  if (num(f.unitCost) <= 0) cost.unitCost = 'Enter the unit cost'
  else if (list > 0 && num(f.unitCost) > list) {
    cost.unitCost = 'The unit cost cannot be more than the unit’s listed price'
  }
  for (const key of ['unitCost', 'parkingAmount', 'corpusFund', 'cautionDeposit'] as const) {
    if (!isAmount(f[key])) cost[key] = 'Enter an amount'
  }
  if (f.parking !== PARKING_TYPES[0] && num(f.parkingAmount) <= 0) {
    cost.parkingAmount = 'Enter the parking amount'
  }
  if (!/^\d+(\.\d+)?$/.test(f.gstRate.trim()) || num(f.gstRate) > 100) {
    cost.gstRate = 'Enter a rate from 0 to 100'
  }

  const payment: Errors = {}
  if (!isAmount(f.amount)) payment.amount = 'Enter an amount'
  else if (num(f.amount) > costSheet(f).grandTotal && costSheet(f).grandTotal > 0) {
    payment.amount = 'The booking amount cannot be more than the grand total'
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

export const TERMS: readonly string[] = [
  'We seek to purchase an Apartment/Flat/Unit of the description aforementioned, in accordance with such terms and conditions as may be applicable in the Agreements/Deed to be executed between the customers and Bonsai Housing in the event the Sale of the Apartment/Unit/Flat is confirmed by Bonsai Housing.',
  'I/We certify that the above information is true and correct and agree to abide by the condition stated herein.',
  'I/We have gone through all the material which has been given to us by Bonsai Housing with regard to the Apartment/Unit/Flat which we propose to purchase.',
  'I/We have understood the contents of all the material which have been made available as well as inspected the location and thereafter made the booking of the Apartment/Unit/Flat.',
  'I/We understand that the confirmation of the Apartment/Unit/Flat by Bonsai Housing is subject to realization of the cheque issued by me/us towards booking advance. I/We understand that Bonsai Housing will also provide us with a receipt for the booking advance.',
  `I/We understand that the balance towards the Agreement of Sale (AOS) amount is to be paid within ${AOS_DAYS} days of the booking date.`,
]
