/**
 * The Owners screens' connection to the backend (see the backend's docs/OWNERS_REQUIREMENTS.md).
 *
 * The wire shapes are kept as the server sends them (snake_case), because most of them go back to
 * the server in edit forms. Money arrives as strings so nothing is rounded on the wire; `money()`
 * turns it into a number for display only.
 *
 * Extended booking fields are **absent** (not empty) unless the person holds
 * `owners:view_extended`, and filtering or sorting by one is refused. The screens gate on the same
 * permission, but the server is the authority.
 */
import { ApiError } from '@shared/api/client'
import { allPages } from '@shared/api/projects'
import { authedFetch } from '@shared/auth/authedFetch'

/** Permission keys as the session holds them (`module:action`). */
export const PERM = {
  view: 'owners:view',
  extended: 'owners:view_extended',
  edit: 'owners:edit',
  verifyKyc: 'owners:verify_kyc',
  revealPan: 'owners:reveal_pan',
  contracts: 'owners:contracts',
  templates: 'owners:manage_templates',
  /** The "manager" action of the requirements is the template permission on the server. */
  erase: 'owners:manage_templates',
  notify: 'owners:notify',
  /** Making a booking is a Sales action; the server accepts either of these two. */
  book: 'inventory:book',
  bookAlt: 'sales:edit',
  /** Recording the booking amount as a receipt is a Finance action. */
  payments: 'finance:payments',
} as const

export type ExportFormat = 'csv' | 'xlsx'

export type KycStatus = 'pending' | 'submitted' | 'verified' | 'rejected'
export type BookingStatus = 'booked' | 'registered' | 'cancelled'
export type PartyRole = 'primary' | 'co_owner'
export type LoanStatus = 'not_applied' | 'applied' | 'sanctioned' | 'disbursed'
export type ScanStatus = 'pending' | 'clean' | 'infected'
export type DocType =
  | 'kyc_pan'
  | 'kyc_aadhaar_masked'
  | 'kyc_address_proof'
  | 'kyc_photo'
  | 'kyc_passport'
  | 'kyc_other'
  | 'agreement_signed'
  | 'sale_deed'
  | 'payment_proof'
  | 'other'

export type Keyset<T> = { items: T[]; next_cursor: string | null }

// --- customers ---------------------------------------------------------------------------------

export type RelationType = 'son_of' | 'daughter_of' | 'wife_of' | 'husband_of'

export type Customer = {
  id: string
  salutation: string | null
  full_name: string
  /** "Son of ..." and the relative's name, as the booking form takes them. */
  relation_type: RelationType | null
  relative_name: string | null
  /** Printed in the Agreement of Sale. */
  occupation?: string | null
  email: string | null
  phone: string | null
  alternate_phone: string | null
  date_of_birth: string | null
  address_line: string | null
  landmark: string | null
  city: string | null
  state: string | null
  postal_code: string | null
  country_code: string
  is_nri: boolean
  has_pan: boolean
  pan_last4: string | null
  aadhaar_last4: string | null
  kyc_status: KycStatus
  kyc_reviewed_by: string | null
  kyc_reviewed_at: string | null
  kyc_note: string | null
  source_lead_id: string | null
  archived: boolean
  /** Personal data erased: the record stays (bookings point at it) but is read-only. */
  erased: boolean
  units_owned: number
  version: number
  created_at: string
  updated_at: string
}

export type CustomerListItem = Customer & { document_count: number; unit_numbers: string[] }

export type OwnedUnit = {
  booking_id: string
  project_id: string
  booking_number: number
  booking_status: BookingStatus
  role: PartyRole
  share_percent: string | null
  unit_number: string
  tower: string
  floor: number
  unit_type: string
  agreement_value: string
  booked_on: string
}

export type Doc = {
  id: string
  customer_id: string | null
  booking_id: string | null
  contract_id: string | null
  doc_type: DocType
  file_name: string
  content_type: string
  size_bytes: number
  scan_status: ScanStatus
  uploaded_by: string | null
  replaced: boolean
  created_at: string
}

/** `documents` holds the first 100 only; `GET /documents` pages through all of them. */
export type CustomerDetail = Customer & { units: OwnedUnit[]; documents: Doc[] }

export type CustomerStats = {
  total: number
  kyc_pending: number
  kyc_submitted: number
  kyc_verified: number
  kyc_rejected: number
  nri: number
  multi_unit: number
}

export type CustomerFilters = {
  projectId?: string
  towerId?: string
  kyc?: KycStatus[]
  nri?: boolean
  minUnits?: number
  q?: string
  includeArchived?: boolean
}

/** Editable customer fields, as `POST /customers` and `PATCH /customers/{id}` take them. */
export type CustomerInput = {
  salutation?: string | null
  full_name?: string
  relation_type?: RelationType | null
  relative_name?: string | null
  occupation?: string | null
  email?: string | null
  phone?: string | null
  alternate_phone?: string | null
  date_of_birth?: string | null
  address_line?: string | null
  landmark?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  is_nri?: boolean
  pan?: string | null
  aadhaar_last4?: string | null
  /** Set when the customer is made from a lead. */
  source_lead_id?: string | null
}

/** One entry of a `possible_duplicates` refusal. */
export type PossibleMatch = {
  customer_id: string
  full_name: string
  phone: string | null
  email: string | null
  kyc_status: KycStatus
  matched_on: string[]
}

/** The existing customer of a `duplicate_pan` refusal. */
export type PanOwner = { customer_id: string; full_name: string; pan_last4: string | null }

export type CustomerAction =
  'submit_kyc' | 'verify_kyc' | 'reject_kyc' | 'archive' | 'restore' | 'reveal_pan' | 'erase'

// --- bookings ----------------------------------------------------------------------------------

export type UnitRef = {
  id: string
  number: string
  tower_id: string
  tower: string
  floor: number
  unit_type: string
  saleable_area: string
}

export type OwnerBooking = {
  id: string
  project_id: string
  booking_number: number
  status: BookingStatus
  booked_on: string
  registered_on: string | null
  unit: UnitRef
  buyer_name: string
  buyer_phone: string | null
  primary_customer_id: string | null
  co_owners: string[]
  agreement_value: string
  /** The money received on the booking so far (recorded payments). */
  amount_paid: string
  sales_person: string | null
  kyc_status: KycStatus
  /** The Agreement of Sale is due by this date; overdue once it passes with no agreement date. */
  aos_due_on?: string | null
  aos_overdue?: boolean
}

export type ExtendedFields = {
  agreement_no: string | null
  agreement_date: string | null
  registration_no: string | null
  stamp_duty: string | null
  loan_status: LoanStatus
  loan_bank: string | null
  loan_sanctioned_amount: string | null
  corpus_fund: string | null
  maintenance_deposit: string | null
  caution_deposit: string | null
  relationship_manager_id: string | null
  relationship_manager: string | null
  possession_date: string | null
  /** The bays allotted to the flat. Parking can be sold with no bay allotted yet. */
  parking_slots: string[]
  /** What was sold with the flat (the booking's entitlement); null when no parking was sold. */
  parking_type: string | null
  parking_level: string | null
  parking_size: string | null
  parking_bays: number | null
  parking_amount: string | null
  /** Read from the booking's lead; not editable here. */
  lead_source: string | null
  lead_sub_source: string | null
  /** The stage of the lead's opportunity in Sales. */
  stage: string | null
}

/** A list row: the extended keys are there only for people with `owners:view_extended`. */
export type BookingRow = OwnerBooking & Partial<ExtendedFields>

export type BookingStats = {
  total: number
  by_status: Record<string, number>
  by_tower: Record<string, number>
  by_loan_status?: Record<string, number> | null
  /** How many bookings have a signed agreement ("agreement_signed") and a sale deed on file. */
  by_document?: Record<string, number> | null
}

export type Party = {
  customer_id: string
  full_name: string
  phone: string | null
  email: string | null
  kyc_status: KycStatus
  pan_last4: string | null
  role: PartyRole
  share_percent: string | null
}

export type PartyInput = { customer_id: string; role: PartyRole; share_percent?: string | null }

export type Contract = {
  id: string
  booking_id: string
  template_id: string
  template_name: string
  template_version: number
  generation: number
  signed: boolean
  signed_document_id: string | null
  generated_by: string | null
  generated_at: string
}

export type ContractDetail = Contract & {
  rendered_body: string
  placeholder_values: Record<string, string>
}

/** `version` is 0 while the details have never been saved. */
export type Details = ExtendedFields & { version: number }

/** What `PATCH .../details` takes: the stored facts, not the ones read from elsewhere. */
export type DetailsInput = Partial<
  Omit<
    ExtendedFields,
    'relationship_manager' | 'parking_slots' | 'lead_source' | 'lead_sub_source' | 'stage'
  >
>

export type BookingDetail = {
  booking: OwnerBooking
  parties: Party[]
  contracts: Contract[]
  /** The first 100 only; `GET /documents` pages through all of them. */
  documents: Doc[]
  /** Absent without `owners:view_extended`. */
  details?: Details
}

export type BookingFilters = {
  status?: BookingStatus[]
  towerId?: string[]
  floor?: number[]
  kyc?: KycStatus[]
  loan?: LoanStatus[]
  /** The relationship managers (CRM executives) of the bookings: extended data. */
  crm?: string[]
  /** Only bookings with this document on file. */
  document?: ('agreement_signed' | 'sale_deed')[]
  customerId?: string
  q?: string
  sort?: string
}

// --- templates ---------------------------------------------------------------------------------

export type Template = {
  id: string
  project_id: string
  name: string
  version: number
  is_active: boolean
  created_at: string
}

export type TemplateDetail = Template & { body: string }

// --- helpers -----------------------------------------------------------------------------------

export const errorMessage = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.'

/** The message plus any field messages (a 422 says which field is wrong), for forms. */
export const errorText = (error: unknown): string =>
  error instanceof ApiError
    ? [error.message, ...error.details].join(' ')
    : 'Something went wrong. Try again.'

export const isApiError = (error: unknown, code: string): error is ApiError =>
  error instanceof ApiError && error.code === code

/** Why an upload was refused, in words a person can act on. */
export function uploadErrorMessage(error: unknown, fileName: string): string {
  if (error instanceof ApiError && (error.status === 413 || error.code === 'payload_too_large')) {
    return `${fileName} is larger than 10 MB. Scan it at a lower resolution or split it, then upload again.`
  }
  if (error instanceof ApiError && (error.status === 411 || error.code === 'length_required')) {
    return `${fileName} was not accepted because the browser did not send its size. Try again; if it keeps happening, use another browser.`
  }
  return `${fileName}: ${errorMessage(error)}`
}

/** A money string from the server as a number, for display. */
export const money = (value: string | null | undefined): number | null =>
  value === null || value === undefined || value === '' ? null : Number(value)

export const DEFAULT_SORT = '-booked_on'

type Param = [string, string | number | boolean | readonly string[] | null | undefined]

/** Query string with repeated keys for lists, in a fixed order. Empty values are left out. */
function query(params: Param[]): string {
  const search = new URLSearchParams()
  for (const [key, value] of params) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) value.forEach((v: string) => search.append(key, v))
    else search.append(key, String(value))
  }
  const text = search.toString()
  return text ? `?${text}` : ''
}

const customerParams = (f: CustomerFilters): Param[] => [
  ['project_id', f.projectId],
  ['tower_id', f.towerId],
  ['kyc_status', f.kyc],
  ['is_nri', f.nri],
  ['min_units', f.minUnits],
  ['q', f.q?.trim()],
  ['include_archived', f.includeArchived || undefined],
]

const bookingParams = (f: BookingFilters, withSort = true): Param[] => [
  ['status', f.status],
  ['tower_id', f.towerId],
  ['floor', f.floor?.map(String)],
  ['kyc_status', f.kyc],
  ['loan_status', f.loan],
  ['crm_executive_id', f.crm],
  ['document', f.document],
  ['customer_id', f.customerId],
  ['q', f.q?.trim()],
  ['sort', withSort && f.sort !== DEFAULT_SORT ? f.sort : undefined],
]

/** Sorts that read extended data: the server refuses them without `owners:view_extended`. */
export const EXTENDED_SORTS = [
  'agreement_date',
  'loan_status',
  'possession_date',
  'registration_no',
]

const UPLOAD_TIMEOUT_MS = 120_000

function fileForm(file: File, fields: Record<string, string | undefined> = {}): FormData {
  const form = new FormData()
  form.append('file', file)
  for (const [key, value] of Object.entries(fields)) if (value) form.append(key, value)
  return form
}

/** A fresh key for `Idempotency-Key` (8 to 60 letters, digits, `-` or `_`). */
export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`
}

// --- customers ---------------------------------------------------------------------------------

export const listCustomers = (f: CustomerFilters, cursor: string | null, limit: number) =>
  authedFetch<Keyset<CustomerListItem>>(
    `/customers${query([...customerParams(f), ['cursor', cursor], ['limit', limit]])}`,
  )

export const customerStats = (f: CustomerFilters) =>
  authedFetch<CustomerStats>(`/customers/stats${query(customerParams(f))}`)

export const exportCustomers = (f: CustomerFilters, format: ExportFormat) =>
  authedFetch<Blob>(`/customers/export${query([...customerParams(f), ['format', format]])}`, {
    responseAs: 'blob',
  })

export const getCustomer = (id: string) => authedFetch<CustomerDetail>(`/customers/${id}`)

/**
 * Create a customer. Send the same `idempotencyKey` again (with `allowDuplicates`) after a
 * `possible_duplicates` refusal: a retry of a request that already succeeded returns its result.
 */
export const createCustomer = (
  input: CustomerInput & { full_name: string },
  idempotencyKey: string,
  allowDuplicates = false,
) =>
  authedFetch<Customer>('/customers', {
    method: 'POST',
    body: { ...input, allow_duplicates: allowDuplicates },
    headers: { 'Idempotency-Key': idempotencyKey },
  })

export const updateCustomer = (id: string, input: CustomerInput, version: number) =>
  authedFetch<Customer>(`/customers/${id}`, { method: 'PATCH', body: { ...input, version } })

export const customerAction = (
  id: string,
  action: CustomerAction,
  options: { note?: string; version?: number } = {},
) =>
  authedFetch<{ customer: Customer; pan?: string | null }>(`/customers/${id}/actions`, {
    method: 'POST',
    body: { action, ...options },
  })

export const possibleMatches = (error: ApiError): PossibleMatch[] =>
  error.rawDetails.filter((d): d is PossibleMatch => typeof d.customer_id === 'string')

export const panOwner = (error: ApiError): PanOwner | null =>
  (error.rawDetails.find((d) => typeof d.customer_id === 'string') as PanOwner | undefined) ?? null

// --- bookings ----------------------------------------------------------------------------------

const projectPath = (projectId: string) => `/projects/${projectId}`

export const listBookings = (
  projectId: string,
  f: BookingFilters,
  cursor: string | null,
  limit: number,
) =>
  authedFetch<Keyset<BookingRow>>(
    `${projectPath(projectId)}/owner-bookings${query([
      ...bookingParams(f),
      ['cursor', cursor],
      ['limit', limit],
    ])}`,
  )

/** Counts ignore the sort, so it is not sent (an extended sort would be refused for nothing). */
export const bookingStats = (projectId: string, f: BookingFilters) =>
  authedFetch<BookingStats>(
    `${projectPath(projectId)}/owner-bookings/stats${query(bookingParams(f, false))}`,
  )

export const exportBookings = (projectId: string, f: BookingFilters, format: ExportFormat) =>
  authedFetch<Blob>(
    `${projectPath(projectId)}/owner-bookings/export${query([
      ...bookingParams(f),
      ['format', format],
    ])}`,
    { responseAs: 'blob' },
  )

// --- overdue and due units -----------------------------------------------------------------------

export type DuesKind = 'overdue' | 'due'

export type DuesRow = {
  booking_id: string
  booking_number: number
  unit_number: string
  tower: string
  floor: number
  owner_name: string
  invoices: number
  outstanding: string
  oldest_due: string
  /** 0 for a unit that is only due, not yet late. */
  days_overdue: number
}

export type DuesPage = { items: DuesRow[]; total: number; page: number; rows: number }

export const listDues = (
  projectId: string,
  kind: DuesKind,
  q: string,
  towerId: string,
  page: number,
  rows: number,
) =>
  authedFetch<DuesPage>(
    `${projectPath(projectId)}/owner-dues${query([
      ['kind', kind],
      ['q', q.trim()],
      ['tower_id', towerId ? [towerId] : undefined],
      ['page', page],
      ['rows', rows],
    ])}`,
  )

// --- communication with owners -------------------------------------------------------------------

export type CommChannel = 'email' | 'whatsapp' | 'call'
export type CommTab = 'all' | 'not_replied' | 'not_opened' | 'opened' | 'replied' | 'bounced'
export type CommStatus = 'sent' | 'opened' | 'replied' | 'bounced'

export type Communication = {
  id: string
  booking_id: string
  booking_number: number
  unit_number: string
  tower: string
  owner_name: string
  channel: CommChannel
  subject: string
  status: CommStatus
  sent_by_name: string | null
  sent_at: string
  opened_at: string | null
  replied_at: string | null
  bounced_at: string | null
}

export type CommReport = {
  stats: {
    sent: number
    not_replied: number
    replied: number
    opened: number
    bounced: number
    /** Percent of what was sent; null when nothing was sent. */
    reply_rate: string | null
    open_rate: string | null
    bounce_rate: string | null
    avg_response_seconds: number | null
  }
  counts: Record<CommTab, number>
  items: Communication[]
  total: number
  page: number
  rows: number
}

export type CommFilters = {
  channel: CommChannel
  tab: CommTab
  q: string
  towerId: string
  sentBy: string
  from: string
  to: string
}

const commParams = (f: CommFilters): Param[] => [
  ['channel', f.channel],
  ['tab', f.tab],
  ['q', f.q.trim()],
  ['tower_id', f.towerId ? [f.towerId] : undefined],
  ['sent_by', f.sentBy],
  ['date_from', f.from],
  ['date_to', f.to],
]

export const listCommunications = (projectId: string, f: CommFilters, page: number, rows: number) =>
  authedFetch<CommReport>(
    `${projectPath(projectId)}/owner-communications${query([
      ...commParams(f),
      ['page', page],
      ['rows', rows],
    ])}`,
  )

export const exportCommunications = (projectId: string, f: CommFilters, format: ExportFormat) =>
  authedFetch<Blob>(
    `${projectPath(projectId)}/owner-communications/export${query([
      ...commParams(f),
      ['format', format],
    ])}`,
    { responseAs: 'blob' },
  )

export const listSenders = (projectId: string) =>
  authedFetch<{ id: string; name: string }[]>(
    `${projectPath(projectId)}/owner-communications/senders`,
  )

export const logCommunication = (
  projectId: string,
  bookingId: string,
  body: { channel: CommChannel; subject: string },
) =>
  authedFetch<Communication>(`${projectPath(projectId)}/bookings/${bookingId}/communications`, {
    method: 'POST',
    body,
  })

export const recordCommunication = (
  projectId: string,
  id: string,
  status: 'opened' | 'replied' | 'bounced',
) =>
  authedFetch<Communication>(`${projectPath(projectId)}/owner-communications/${id}`, {
    method: 'PATCH',
    body: { status },
  })

export const getBookingDetail = (projectId: string, bookingId: string) =>
  authedFetch<BookingDetail>(`${projectPath(projectId)}/bookings/${bookingId}/owner-details`)

export const replaceParties = (projectId: string, bookingId: string, parties: PartyInput[]) =>
  authedFetch<Party[]>(`${projectPath(projectId)}/bookings/${bookingId}/parties`, {
    method: 'PUT',
    body: { parties },
  })

export const updateDetails = (
  projectId: string,
  bookingId: string,
  input: DetailsInput,
  version: number,
) =>
  authedFetch<Details>(`${projectPath(projectId)}/bookings/${bookingId}/details`, {
    method: 'PATCH',
    body: { ...input, version },
  })

/** Towers of the project, for the tower filter. Read from Inventory, so it needs `inventory:view`. */
export const loadTowers = async (projectId: string) =>
  (
    await authedFetch<{ towers: { id: string; name: string; sort_order: number }[] }>(
      `${projectPath(projectId)}/structure`,
    )
  ).towers

// --- new booking -------------------------------------------------------------------------------
// A booking is made in the Sales module (`POST /projects/{id}/bookings`) from a lead and a unit
// that is open for booking. The same request carries the applicants, the cost sheet, the booking
// amount and the terms, and the server saves them together; Owners then shows the booking like
// any other.

export type LeadPick = {
  id: string
  lead_number: string
  first_name: string
  last_name: string
  phone: string | null
  email: string | null
}

export type BookableUnit = {
  id: string
  number: string
  tower_name: string
  unit_type_name: string
  floor: number
  saleable_area: string
  carpet_area: string
  /** The agreement value before any discount, as the server sends it. */
  price: string
}

export type ProjectPick = { id: string; name: string }

export const listProjects = () => allPages<ProjectPick>('/projects')

export const findLeads = async (projectId: string, q: string, limit = 50) =>
  (
    await authedFetch<{ items: LeadPick[] }>(
      `${projectPath(projectId)}/leads${query([
        ['q', q.trim()],
        ['limit', limit],
      ])}`,
    )
  ).items

/** Units that can be booked now: open ones. Held units are taken through Inventory. */
export const findBookableUnits = async (projectId: string, q: string, limit = 50) =>
  (
    await authedFetch<{ items: BookableUnit[] }>(
      `${projectPath(projectId)}/units${query([
        ['status', ['open']],
        ['q', q.trim()],
        ['limit', limit],
      ])}`,
    )
  ).items

/** One applicant of the booking form, as `POST /bookings` takes it. The first is the primary buyer. */
export type ApplicantBody = {
  full_name: string
  /** Use this existing customer; nothing on it is changed and the other fields are not sent. */
  customer_id?: string
  salutation?: string
  relation_type?: RelationType
  relative_name?: string
  occupation?: string
  date_of_birth?: string
  pan?: string
  /** Only the last four digits of the Aadhaar number ever leave the form. */
  aadhaar_last4?: string
  phone?: string
  email?: string
  address_line?: string
  landmark?: string
  city?: string
  state?: string
  postal_code?: string
}

export type PaymentMode = 'cash' | 'cheque' | 'bank_transfer' | 'upi' | 'card' | 'demand_draft'

/** The booking form's request: the booking and everything around it, saved in one transaction. */
export type NewBookingBody = {
  unit_id: string
  lead_id: string
  booked_on?: string
  /** Only without a `payment` section (a role that may not record payments). */
  token_amount?: string
  charge_lines?: { name: string; amount: string }[]
  /** Exact parking bays chosen for the flat; the server prices them. */
  parking_slot_ids?: string[]
  applicants?: ApplicantBody[]
  cost?: {
    unit_cost?: string
    gst_rate?: string
    parking?: {
      type: BayType
      level: ParkingLevel
      /** The bay's size, printed in the Agreement of Sale (for example "9 x 18 ft"). */
      size?: string
      slots: number
      amount: string
    }
    /** A package from the project's parking price list; the server takes its price from there. */
    parking_option_id?: string
    corpus_fund?: string
    caution_deposit?: string
  }
  payment?: {
    amount: string
    mode: PaymentMode
    reference?: string
    instrument_date?: string
    received_on: string
    drawee_bank?: string
  }
  terms?: { accepted: boolean; signed: boolean; signatures: Signatory[]; notes?: string }
}

/** The parking the printed form sells: a basement level and a bay type. */
export type ParkingLevel = 'B1' | 'B2'
export type BayType = 'side_by_side' | 'back_to_back'

/** The signature boxes of the printed booking form, in print order. */
export type Signatory =
  'applicant_1' | 'applicant_2' | 'sales' | 'customer_support' | 'finance' | 'management'

/** Who ticked a signature box, and when. */
export type Signature = { by: string; name: string; at: string }

/** The booking form's terms for a project, and the AOS rules they describe. */
export type BookingTerms = {
  terms: string[]
  custom: boolean
  aos_days: number
  aos_share_percent: number
  cancellation_charge: string
}

export const getBookingTerms = (projectId: string) =>
  authedFetch<BookingTerms>(`${projectPath(projectId)}/bookings/terms`)

/** The sales side of a booking: what the sign-offs and the cancel need (its version, its boxes). */
export type SalesBooking = {
  id: string
  version: number
  status: BookingStatus
  aos_due_on: string | null
  parking_type: string | null
  parking_level: string | null
  signatures: Partial<Record<Signatory, Signature>>
  terms_snapshot: string[] | null
  cancellation_charge: string | null
  cancel_reason: string | null
}

export const getSalesBooking = (projectId: string, bookingId: string) =>
  authedFetch<SalesBooking>(`${projectPath(projectId)}/bookings/${bookingId}`)

/** Tick (or clear) one signature box. Needs the booking's current version. */
export const signBooking = (
  projectId: string,
  b: Pick<SalesBooking, 'id' | 'version'>,
  role: Signatory,
  signed: boolean,
) =>
  authedFetch<SalesBooking>(`${projectPath(projectId)}/bookings/actions`, {
    method: 'POST',
    body: { action: 'sign', booking_id: b.id, version: b.version, role, signed },
  })

/** Cancel a booking, optionally levying a cancellation charge (a missed AOS). */
export const cancelBooking = (
  projectId: string,
  b: Pick<SalesBooking, 'id' | 'version'>,
  reason: string,
  charge: string | null,
) =>
  authedFetch<SalesBooking>(`${projectPath(projectId)}/bookings/actions`, {
    method: 'POST',
    body: {
      action: 'cancel',
      booking_id: b.id,
      version: b.version,
      reason,
      ...(charge ? { cancellation_charge: charge } : {}),
    },
  })

/**
 * Makes the booking, its buyers, its deposits and its receipt in one request. `idempotencyKey`
 * must stay the same for a retry of the same request, so a timeout never makes a second booking;
 * the server answers a retry with the first one. A new applicant whose phone or email matches an
 * existing customer is a 409 `possible_duplicates` and nothing is created.
 */
export const createBooking = (projectId: string, body: NewBookingBody, idempotencyKey: string) =>
  authedFetch<{ id: string; booking_number: string | number }>(
    `${projectPath(projectId)}/bookings`,
    { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body },
  )

// --- booking drafts ----------------------------------------------------------------------------
// One unfinished form per person and project, kept by the server. Saving it holds the unit.

export type BookingDraft = {
  lead_id: string | null
  unit_id: string | null
  /** Whatever the screen saved. The server removes any `pan` and `aadhaar` keys from it. */
  form: Record<string, unknown>
  /** False when the hold ended (holds expire): the unit may have been taken since. */
  unit_held: boolean
  hold_expires_at: string | null
  updated_at: string
}

export const getBookingDraft = async (projectId: string) =>
  (await authedFetch<BookingDraft | null>(`${projectPath(projectId)}/booking-drafts/mine`)) ?? null

/** Saves the draft and holds its unit; a unit that cannot be held is a 409 and nothing changes. */
export const saveBookingDraft = (
  projectId: string,
  draft: { lead_id: string | null; unit_id: string | null; form: Record<string, unknown> },
) =>
  authedFetch<BookingDraft>(`${projectPath(projectId)}/booking-drafts/mine`, {
    method: 'PUT',
    body: draft,
  })

/** Discards the draft and gives its unit back. */
export const discardBookingDraft = (projectId: string) =>
  authedFetch<void>(`${projectPath(projectId)}/booking-drafts/mine`, { method: 'DELETE' })

// --- documents ---------------------------------------------------------------------------------

export type DocOwner = { customerId: string } | { bookingId: string }

/** A customer's or a booking's documents, newest first, a page at a time. */
export const listDocuments = (owner: DocOwner, cursor: string | null, limit: number) =>
  authedFetch<Keyset<Doc>>(
    `/documents${query([
      ['customer_id', 'customerId' in owner ? owner.customerId : undefined],
      ['booking_id', 'bookingId' in owner ? owner.bookingId : undefined],
      ['cursor', cursor],
      ['limit', limit],
    ])}`,
  )

export const uploadDocument = (owner: DocOwner, docType: DocType, file: File) =>
  authedFetch<Doc>('/documents', {
    method: 'POST',
    body: fileForm(file, {
      doc_type: docType,
      customer_id: 'customerId' in owner ? owner.customerId : undefined,
      booking_id: 'bookingId' in owner ? owner.bookingId : undefined,
    }),
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })

export const replaceDocument = (id: string, file: File) =>
  authedFetch<Doc>(`/documents/${id}/replace`, {
    method: 'POST',
    body: fileForm(file),
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })

export const deleteDocument = (id: string) =>
  authedFetch<void>(`/documents/${id}`, { method: 'DELETE' })

/** The file. Refused with 409 `document_not_ready` until the virus scan has passed. */
export const downloadDocument = (id: string) =>
  authedFetch<Blob>(`/documents/${id}/download`, {
    responseAs: 'blob',
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })

// --- contracts ---------------------------------------------------------------------------------

/** Every version of every template of the project, newest first within a name. */
export const listTemplates = (projectId: string) =>
  authedFetch<Template[]>(
    `/contract-templates${query([
      ['project_id', projectId],
      ['all_versions', true],
    ])}`,
  )

export const getTemplate = (id: string) => authedFetch<TemplateDetail>(`/contract-templates/${id}`)

/** The placeholders a template may use, as the server knows them. */
export const getPlaceholders = async () =>
  (await authedFetch<{ placeholders: string[] }>('/contract-templates/placeholders')).placeholders

/** Saves a new version and makes it the active one. Unknown placeholders are a 422. */
export const saveTemplate = (projectId: string, name: string, body: string) =>
  authedFetch<TemplateDetail>('/contract-templates', {
    method: 'POST',
    body: { project_id: projectId, name, body },
  })

export const switchOffTemplate = (id: string) =>
  authedFetch<Template>(`/contract-templates/${id}`, {
    method: 'PATCH',
    body: { is_active: false },
  })

/** The placeholders a 422 says are unknown. */
export const unknownPlaceholders = (error: ApiError): string[] =>
  error.rawDetails.flatMap((d) =>
    Array.isArray(d.unknown) ? d.unknown.filter((x): x is string => typeof x === 'string') : [],
  )

export const generateContract = (projectId: string, bookingId: string, templateId?: string) =>
  authedFetch<ContractDetail>(`${projectPath(projectId)}/bookings/${bookingId}/contracts`, {
    method: 'POST',
    body: templateId ? { template_id: templateId } : {},
  })

export const getContract = (id: string) => authedFetch<ContractDetail>(`/contracts/${id}`)

export const contractPdf = (id: string, copies = 2) =>
  authedFetch<Blob>(`/contracts/${id}/document?copies=${copies}`, { responseAs: 'blob' })

export const attachSignedCopy = (id: string, file: File) =>
  authedFetch<Doc>(`/contracts/${id}/signed-copy`, {
    method: 'POST',
    body: fileForm(file),
    timeoutMs: UPLOAD_TIMEOUT_MS,
  })
