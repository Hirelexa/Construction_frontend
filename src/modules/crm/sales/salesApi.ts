/**
 * The Opportunities and Bookings screens' connection to the backend (`/projects/{id}/opportunities`,
 * `/bookings`, see the backend's docs/SALES_REQUIREMENTS.md). Rows are loaded with the leads and
 * mapped to the UI's types; every change goes to the server and everything is loaded again. Money
 * arrives as strings and is turned into a number once, for display. Booking form details, the list of
 * payments and cost items are not in the sales API (they belong to Owners and Finance), so they stay
 * empty; a booking only has the total paid.
 */
import { authedFetch } from '@shared/auth/authedFetch'
import { serverUser, uiUser } from './leadsApi'
import type { Booking, BookingStatus, CostSheet, Opportunity, OpportunityStage, User } from './types'

type ApiOpportunity = {
  id: string
  opportunity_number: string
  lead_id: string
  stage_id: string
  stage_name: string
  outcome: 'open' | 'won' | 'lost'
  owner_id: string | null
  owner_name: string | null
  expected_value: string | null
  created_at: string
}
type ApiPage<T> = { items: T[]; next_cursor: string | null }
type ApiBoard = { columns: { stage: { id: string; name: string; kind: string } }[] }
type ApiBooking = {
  id: string
  booking_number: string
  status: 'booked' | 'registered' | 'cancelled'
  booked_on: string
  unit_number: string
  tower_name: string
  lead_id: string
  buyer_name: string
  sales_executive_id: string | null
  agreement_value: string
  amount_paid: string
  booking_approval_status: 'pending' | 'approved' | 'rejected'
}

const MAX_PAGES = 20
// The server's stage names, in the words the screens use.
const UI_STAGE: Record<string, OpportunityStage> = {
  New: 'New',
  Contacted: 'Follow Up',
  'Site visit done': 'Site Visit',
  Negotiation: 'Negotiation',
  Booked: 'Booking',
}
const SERVER_STAGE: Record<OpportunityStage, string> = {
  New: 'New',
  'Follow Up': 'Contacted',
  'Site Visit': 'Site visit done',
  Negotiation: 'Negotiation',
  Booking: 'Booked',
}
// The API says "won"; people say "Booked" (client notes: never the generic CRM "Won").
const STATUS = { open: 'Open', won: 'Booked', lost: 'Lost' } as const
const APPROVAL_STATUS: Record<ApiBooking['booking_approval_status'], BookingStatus> = {
  pending: 'Approval Pending',
  approved: 'Booking Approved',
  rejected: 'Booking Rejected',
}
/** The approval only counts while a booking is 'booked': a registered one is past it. */
const bookingStatus = (b: ApiBooking): BookingStatus => {
  if (b.status === 'cancelled') return 'Booking Cancelled'
  if (b.status === 'registered') return 'Booking Approved'
  return APPROVAL_STATUS[b.booking_approval_status]
}

const stageIds = new Map<string, { id: string; kind: string }>()

const money = (value: string | null): number => (value ? Number(value) : 0)

async function pages<T>(path: string): Promise<T[]> {
  const rows: T[] = []
  let cursor = ''
  for (let i = 0; i < MAX_PAGES; i += 1) {
    const join = path.includes('?') ? '&' : '?'
    const page = await authedFetch<ApiPage<T>>(
      `${path}${join}limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    )
    rows.push(...page.items)
    if (!page.next_cursor) break
    cursor = page.next_cursor
  }
  return rows
}

export type LiveSales = { opportunities: Opportunity[]; bookings: Booking[]; owners: User[] }

/** Opportunities and bookings of a backend project. Also remembers the stage ids for moves. */
export async function loadLiveSales(projectId: string): Promise<LiveSales> {
  // The board only supplies the stage ids, so all three requests go out together.
  const [board, opps, bookings] = await Promise.all([
    authedFetch<ApiBoard>(`/projects/${projectId}/opportunities?view=board`),
    pages<ApiOpportunity>(`/projects/${projectId}/opportunities`),
    pages<ApiBooking>(`/projects/${projectId}/bookings`),
  ])
  stageIds.clear()
  for (const c of board.columns) stageIds.set(c.stage.name, { id: c.stage.id, kind: c.stage.kind })
  const owners = new Map<string, User>()
  for (const o of opps) {
    if (
      o.owner_id &&
      o.owner_name &&
      uiUser(o.owner_id) === o.owner_id &&
      !owners.has(o.owner_id)
    ) {
      const initials = o.owner_name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
      owners.set(o.owner_id, { id: o.owner_id, name: o.owner_name, initials, role: 'Sales' })
    }
  }
  return {
    opportunities: opps.map(mapOpportunity),
    bookings: bookings.map(mapBooking),
    owners: [...owners.values()],
  }
}

function mapOpportunity(o: ApiOpportunity): Opportunity {
  return {
    id: o.id,
    opportunityId: o.opportunity_number,
    leadId: o.lead_id,
    ownerId: uiUser(o.owner_id) ?? '',
    stage: UI_STAGE[o.stage_name] ?? (o.outcome === 'lost' ? 'Follow Up' : 'New'),
    status: STATUS[o.outcome],
    preferredBudget: o.expected_value ? `₹${Number(o.expected_value).toLocaleString('en-IN')}` : '',
    configuration: '',
    remarks: '',
    createdById: uiUser(o.owner_id) ?? '',
    createdAt: o.created_at,
    assignedAt: o.created_at,
    isFavourite: false,
    reEngaged: false,
    labels: [],
    activityAt: o.created_at,
  }
}

function mapBooking(b: ApiBooking): Booking {
  return {
    id: b.id,
    unitNumber: b.unit_number,
    tower: b.tower_name,
    floorNo: '',
    ownerName: b.buyer_name,
    tsc: money(b.agreement_value),
    amountPaid: money(b.amount_paid),
    salesUserId: uiUser(b.sales_executive_id),
    bookingId: b.booking_number,
    bookingDate: b.booked_on,
    status: bookingStatus(b),
    initiatedById: uiUser(b.sales_executive_id) ?? '',
    configuration: '',
    areaSqft: 0,
    leadId: b.lead_id,
    form: {
      type: 'Individual',
      fullName: b.buyer_name,
      dob: '',
      email: '',
      mobile: '',
      facing: '',
      corpusFund: 0,
      maintenanceDeposit: 0,
      declarationDate: '',
      place: '',
      jointPurchasers: [],
      bank: { bankName: '', loanAmount: 0, accountNo: '', ifsc: '', sanctionLetter: '' },
      costItems: [],
      payments: [],
    },
  }
}

const key = (): string => crypto.randomUUID().replace(/-/g, '')

/** Make the opportunity for a lead. A lead converts once: a second call is refused by the server. */
export async function convertLeadApi(
  projectId: string,
  leadId: string,
  input: { ownerId?: string; budget?: string },
): Promise<{ id: string }> {
  const digits = (input.budget ?? '').replace(/[^\d.]/g, '')
  return authedFetch<{ id: string }>(`/projects/${projectId}/leads/${leadId}/convert`, {
    method: 'POST',
    body: {
      owner_id: serverUser(input.ownerId) ?? null,
      expected_value: digits && !Number.isNaN(Number(digits)) ? digits : null,
    },
  })
}

type OppAction = {
  action: 'move_stage' | 'assign' | 'close_lost' | 'reopen'
  opportunity_ids: string[]
  stage_id?: string
  owner_id?: string | null
  reason?: string
}

export async function opportunityAction(projectId: string, body: OppAction): Promise<void> {
  if (body.opportunity_ids.length === 0) return
  await authedFetch(`/projects/${projectId}/opportunities/actions`, { method: 'POST', body })
}

/** The server stage id for a screen stage name (known after the first load). */
export function stageId(stage: OpportunityStage): string | undefined {
  return stageIds.get(SERVER_STAGE[stage])?.id
}

type UnitRow = { id: string; number: string }

/** Book a unit for an opportunity's lead. The unit is found by its number. */
export async function createBookingApi(
  projectId: string,
  leadId: string,
  unitNumber: string,
): Promise<void> {
  const units = await authedFetch<{ items: UnitRow[] }>(
    `/projects/${projectId}/units?q=${encodeURIComponent(unitNumber)}&limit=20`,
  )
  const unit = units.items.find((u) => u.number.toLowerCase() === unitNumber.toLowerCase())
  if (!unit) throw new Error(`Unit ${unitNumber} was not found in this project.`)
  await authedFetch(`/projects/${projectId}/bookings`, {
    method: 'POST',
    body: { unit_id: unit.id, lead_id: leadId },
    headers: { 'Idempotency-Key': key() },
  })
}

export type ApiCostSheetRow = {
  id: string
  sheet_number: string
  lead_id: string
  lead_name: string
  unit_id: string
  unit_number: string
  total_amount: string
  valid_until: string | null
  created_at: string
}

/** Every cost sheet of the project the user may see, newest first. */
export const loadCostSheetsApi = (projectId: string): Promise<ApiCostSheetRow[]> =>
  pages<ApiCostSheetRow>(`/projects/${projectId}/cost-sheets`)

export type OpenUnitOption = {
  id: string
  number: string
  price: string
}

export async function loadOpenUnitsApi(projectId: string): Promise<OpenUnitOption[]> {
  const page = await authedFetch<{ items: OpenUnitOption[] }>(
    `/projects/${projectId}/units?status=open&limit=100`,
  )
  return page.items
}

export async function loadLeadCostSheetsApi(
  projectId: string,
  leadId: string,
): Promise<CostSheet[]> {
  const rows = await pages<ApiCostSheetRow>(
    `/projects/${projectId}/cost-sheets?lead_id=${encodeURIComponent(leadId)}`,
  )
  return rows.map((r) => ({
    id: r.id,
    entityId: r.lead_id,
    unit: r.unit_number,
    baseRate: 0,
    area: 0,
    charges: 0,
    discount: 0,
    createdAt: r.created_at,
    sheetNumber: r.sheet_number,
    total: Number(r.total_amount),
  }))
}

export async function createCostSheetApi(
  projectId: string,
  input: { leadId: string; unitId: string; discountAmount?: string },
): Promise<void> {
  await authedFetch(`/projects/${projectId}/cost-sheets`, {
    method: 'POST',
    body: {
      lead_id: input.leadId,
      unit_id: input.unitId,
      discount_amount: input.discountAmount || '0',
    },
    headers: { 'Idempotency-Key': key() },
  })
}
