import { parseRupees } from '@shared/utils/format'
import {
  MAX_CITY,
  parsePropertyTypes,
  parseTimeline,
  parseYesNo,
  sortTypes,
  type PropertyType,
  type PurchaseTimeline,
} from '@shared/utils/leadPreferences'
import { daysBetween, nowIso } from '../format'
import type { Db } from '../db'
import { IMPORT_SOURCE } from '../importSource'
import {
  isLive,
  pushArchive,
  pushConvert,
  pushCreate,
  pushImport,
  pushNotes,
  pushPatch,
} from '../liveLeads'
import { mutate, uid } from '../store'
import type { Lead, LeadStatus, Opportunity, OpportunityStage } from '../types'
import { logActivity, userName } from './activityService'

/** Due now or overdue: the rule of the follow-up alert and of the server's `follow_up_due`. */
export const followUpDue = (lead: Pick<Lead, 'nextFollowUpAt'>): boolean =>
  Boolean(lead.nextFollowUpAt) && new Date(lead.nextFollowUpAt!) <= new Date()

export type LeadRow = Lead & {
  name: string
  ownerName: string
  createdByName: string
  notesCount: number
  callCount: number
  latestNote?: string
  latestNoteAt?: string
  latestCall?: string
  oppCount: number
  oppOwnerName?: string
  oppCreatedAt?: string
  oppStatus?: string
}

const cache = new WeakMap<Db, LeadRow[]>()

/** Lead rows with counts/latest values joined in (memoised per db snapshot). */
export function listLeadRows(db: Db): LeadRow[] {
  const hit = cache.get(db)
  if (hit) return hit
  const notes = new Map<string, typeof db.notes>()
  db.notes.forEach((n) => notes.set(n.entityId, [...(notes.get(n.entityId) ?? []), n]))
  const calls = new Map<string, typeof db.calls>()
  db.calls.forEach((c) => calls.set(c.entityId, [...(calls.get(c.entityId) ?? []), c]))
  const opps = new Map<string, Opportunity[]>()
  db.opportunities.forEach((o) => opps.set(o.leadId, [...(opps.get(o.leadId) ?? []), o]))

  const rows = db.leads.map((l): LeadRow => {
    const ln = (notes.get(l.id) ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    const lc = (calls.get(l.id) ?? []).sort((a, b) => b.loggedAt.localeCompare(a.loggedAt))
    const lo = opps.get(l.id) ?? []
    const first = lo[0]
    const dup = l.duplicateCount ? ` (${l.duplicateCount})` : ''
    return {
      ...l,
      name: `${l.firstName}${l.lastName ? ` ${l.lastName}` : ''}${dup}`,
      ownerName: l.leadOwnerId ? userName(db, l.leadOwnerId) : '',
      createdByName: l.createdById ? userName(db, l.createdById) : '',
      notesCount: Math.max(ln.length, l.notesTotal ?? 0),
      callCount: lc.length,
      latestNote: ln[0]?.text ?? l.latestNote,
      latestNoteAt: ln[0]?.createdAt ?? l.latestNoteAt,
      latestCall: lc[0]?.summary,
      oppCount: lo.length,
      oppOwnerName: first ? userName(db, first.ownerId) : undefined,
      oppCreatedAt: first?.createdAt,
      oppStatus: first?.status,
    }
  })
  cache.set(db, rows)
  return rows
}

export const getLead = (db: Db, id: string): Lead | undefined => db.leads.find((l) => l.id === id)

export const leadFullName = (l: Lead): string =>
  `${l.firstName}${l.lastName ? ` ${l.lastName}` : ''}`

export type NewLeadInput = {
  firstName: string
  lastName?: string
  mobile: string
  countryCode?: string
  email?: string
  source: string
  subSource: string
  /** The channel partner who brought the lead, and the name to show for it until a reload. */
  partnerId?: string
  partnerName?: string
  campaign?: string
  ownerId?: string
  description?: string
  budget?: number
  propertyTypes?: PropertyType[]
  purchaseTimeline?: PurchaseTimeline
  city?: string
  nri?: boolean
}

export function createLead(actor: string, input: NewLeadInput, source = input.source): Lead {
  if (isLive()) void pushCreate({ ...input, source })
  return mutate((db) => {
    const now = nowIso()
    const lead: Lead = {
      id: uid(db, 'l'),
      leadId: `P01L${String(3466 + db.leads.length - 3328).padStart(4, '0')}`,
      firstName: input.firstName,
      lastName: input.lastName ?? '',
      email: input.email ?? '',
      countryCode: input.countryCode ?? '+91',
      mobile: input.mobile,
      secondaryNumbers: [],
      source,
      subSource: input.subSource,
      partnerId: input.partnerId,
      partnerName: input.partnerName,
      campaign: input.campaign ?? '',
      sourceUpdatedAt: now,
      leadOwnerId: input.ownerId || undefined,
      status: 'Not Contacted',
      qualificationStatus: 'Qualification Pending',
      labels: [],
      isFavourite: false,
      createdById: actor,
      createdAt: now,
      assignedAt: input.ownerId ? now : undefined,
      description: input.description ?? '',
      budget: input.budget,
      propertyTypes: sortTypes(input.propertyTypes ?? []),
      purchaseTimeline: input.purchaseTimeline,
      city: input.city?.trim() || undefined,
      nri: input.nri ?? false,
      ad: {},
      activityAt: now,
      siteVisitCompletedCount: 0,
      profile: {},
      reEngagedCount: 0,
      ivrMissed: false,
      emailReplied: false,
      duplicateCount: 0,
    }
    db.leads.unshift(lead)
    logActivity(db, {
      entityId: lead.id,
      type: 'Profile Updates',
      actor: 'System',
      title: `System added the lead ${lead.firstName}`,
      body: lead.description ? `Description: ${lead.description}` : undefined,
    })
    return lead
  })
}

/** Where each import column is: the template's order (firstName, lastName, mobile, ...). */
const COL = { budget: 7, bhk: 8, timeline: 9, city: 10, nri: 11 } as const

/** Rows (counted from 2, like a spreadsheet) whose cell in `column` fails `bad`. */
const rowsWhere = (rows: readonly string[][], column: number, bad: (cell: string) => boolean) =>
  rows.slice(1).flatMap((r, i) => (bad(r[column] ?? '') ? [i + 2] : []))

/** Rows (counted from 2, like a spreadsheet) whose budget cell cannot be read. */
export const unreadableBudgets = (rows: readonly string[][]): number[] =>
  rowsWhere(rows, COL.budget, (c) => Number.isNaN(parseRupees(c)))

/**
 * What would stop the server taking these rows, one sentence per column, so the import drawer can
 * say so before anything is sent. Empty when the file is fine.
 */
export function importProblems(rows: readonly string[][]): string[] {
  const at = (bad: number[]) => `${bad.slice(0, 5).join(', ')}${bad.length > 5 ? ' and more' : ''}`
  const checks: [number[], string, string][] = [
    [unreadableBudgets(rows), 'budget', 'Write it like 95 L, 1.4 Cr or 9500000'],
    [
      rowsWhere(rows, COL.bhk, (c) => parsePropertyTypes(c) === undefined),
      'property type',
      'Write it like 3 BHK, 2/3 BHK, Villa or Plot',
    ],
    [
      rowsWhere(rows, COL.timeline, (c) => parseTimeline(c) === undefined),
      'timeline',
      'Write it like immediately, 3 months or later',
    ],
    [
      rowsWhere(rows, COL.city, (c) => c.trim().length > MAX_CITY),
      'city',
      `Keep it to ${MAX_CITY} characters`,
    ],
    [rowsWhere(rows, COL.nri, (c) => parseYesNo(c) === undefined), 'NRI', 'Write yes or no'],
  ]
  return checks
    .filter(([bad]) => bad.length > 0)
    .map(
      ([bad, what, hint]) =>
        `The ${what} on row ${at(bad)} cannot be read. ${hint}, or leave it empty.`,
    )
}

/** Rows (first = header, in the template's order) -> leads. Returns the number imported. */
/** `listId` (live server only): also put the imported leads in that list. */
export function importLeadRows(actor: string, rows: string[][], listId?: string): number {
  if (isLive()) {
    void pushImport(rows, listId)
    return rows.slice(1).filter(([firstName, , mobile]) => firstName && mobile).length
  }
  let count = 0
  rows.slice(1).forEach((row) => {
    const [firstName, lastName, mobile, email, channel, campaign, notes, budget] = row
    if (!firstName || !mobile) return
    createLead(actor, {
      firstName,
      lastName,
      mobile,
      email,
      source: channel || IMPORT_SOURCE,
      subSource: channel ? '' : 'CSV Import',
      campaign: campaign || undefined,
      description: notes ?? '',
      budget: parseRupees(budget ?? '') || undefined,
      propertyTypes: parsePropertyTypes(row[COL.bhk] ?? '') ?? [],
      purchaseTimeline: parseTimeline(row[COL.timeline] ?? '') ?? undefined,
      city: row[COL.city]?.trim() || undefined,
      nri: parseYesNo(row[COL.nri] ?? '') ?? false,
    })
    count += 1
  })
  return count
}

type LeadPatch = Partial<
  Pick<
    Lead,
    | 'status'
    | 'rating'
    | 'labels'
    | 'leadOwnerId'
    | 'qualificationStatus'
    | 'source'
    | 'subSource'
    | 'partnerId'
    | 'partnerName'
    | 'campaign'
    | 'email'
    | 'mobile'
    | 'countryCode'
    | 'secondaryNumbers'
    | 'isFavourite'
    | 'profile'
    | 'firstName'
    | 'lastName'
    | 'age'
    | 'annualIncome'
    | 'budget'
    | 'propertyTypes'
    | 'purchaseTimeline'
    | 'city'
    | 'nri'
    | 'company'
    | 'designation'
    | 'referralName'
    | 'cpAccompaniedCustomer'
  >
>

/** Apply a patch to one lead inside an open transaction, writing the matching activities. */
export function applyLeadPatch(db: Db, actor: string, id: string, patch: LeadPatch): void {
  const lead = db.leads.find((l) => l.id === id)
  if (!lead) return
  const who = userName(db, actor)
  const log = (title: string, type: 'Status Changes' | 'Profile Updates', chips?: string[]) =>
    logActivity(db, { entityId: id, type, actor, title, chips })

  if (patch.status && patch.status !== lead.status) {
    log(`Lead status changed from ${lead.status} to ${patch.status} by ${who}`, 'Status Changes', [
      lead.status,
      patch.status,
    ])
  }
  if (patch.rating && patch.rating !== lead.rating) {
    log(`Lead Rating added as ${patch.rating} by ${who}`, 'Profile Updates')
  }
  if (patch.labels && patch.labels.join() !== lead.labels.join()) {
    log(`Lead label(s) added as ${patch.labels.join(', ') || 'none'} by ${who}`, 'Profile Updates')
  }
  if ('leadOwnerId' in patch && patch.leadOwnerId !== lead.leadOwnerId) {
    log(`Lead owner updated to ${userName(db, patch.leadOwnerId)} by ${who}`, 'Profile Updates')
    lead.assignedAt = nowIso()
  }
  if (patch.source !== undefined || patch.subSource !== undefined || patch.campaign !== undefined) {
    const changed =
      (patch.source ?? lead.source) !== lead.source ||
      (patch.subSource ?? lead.subSource) !== lead.subSource ||
      (patch.campaign ?? lead.campaign) !== lead.campaign
    if (changed) {
      log(`Source updated by ${who}`, 'Profile Updates')
      lead.sourceUpdatedAt = nowIso()
    }
  }
  for (const key of [
    'qualificationStatus',
    'email',
    'mobile',
    'profile',
    'secondaryNumbers',
  ] as const) {
    if (key in patch && JSON.stringify(patch[key]) !== JSON.stringify(lead[key])) {
      const label = {
        qualificationStatus: 'Qualification status',
        email: 'Email',
        mobile: 'Contact number',
        profile: 'Profile',
        secondaryNumbers: 'Secondary number',
      }[key]
      log(`${label} updated by ${who}`, 'Profile Updates')
    }
  }
  Object.assign(lead, patch)
  if (patch.status === 'Lost') lead.lostReason ??= 'Not interested'
  lead.activityAt = nowIso()
}

export function updateLead(actor: string, id: string, patch: LeadPatch): void {
  mutate((db) => applyLeadPatch(db, actor, id, patch))
  void pushPatch([id], patch)
}

export function toggleFavourite(id: string): void {
  let next: boolean | undefined
  mutate((db) => {
    const l = db.leads.find((x) => x.id === id)
    if (l) {
      l.isFavourite = !l.isFavourite
      next = l.isFavourite
    }
  })
  if (next !== undefined) void pushPatch([id], { isFavourite: next })
}

export function deleteLeads(ids: readonly string[]): void {
  // Delete is archive: the server keeps the row, because other records point at a lead.
  void pushArchive(ids)
  mutate((db) => {
    const set = new Set(ids)
    db.leads = db.leads.filter((l) => !set.has(l.id))
    db.opportunities = db.opportunities.filter((o) => !set.has(o.leadId))
  })
}

/** Deactivate is the same as delete: the lead leaves the lists, the server keeps it and its history. */
export const deactivateLeads = deleteLeads

export function bulkPatchLeads(actor: string, ids: readonly string[], patch: LeadPatch): void {
  mutate((db) => ids.forEach((id) => applyLeadPatch(db, actor, id, patch)))
  void pushPatch(ids, patch)
}

/** Bulk "write an activity only" actions (email, drip, AI call, transfer…). */
export function bulkNote(actor: string, ids: readonly string[], title: string): void {
  void pushNotes(ids, title)
  mutate((db) =>
    ids.forEach((id) => logActivity(db, { entityId: id, type: 'Profile Updates', actor, title })),
  )
}

export function leadAgeDays(lead: Lead, now: string): number {
  return daysBetween(lead.createdAt, now)
}

export type ConvertInput = {
  ownerId: string
  stage: OpportunityStage
  preferredBudget: string
  configuration: string
  preferredLocation?: string
  remarks?: string
}

/** Convert lead -> opportunity; flips lead status and writes both timeline entries. */
export function convertLead(actor: string, leadId: string, input: ConvertInput): Opportunity {
  void pushConvert(leadId, input.ownerId, input.preferredBudget)
  return mutate((db) => {
    const lead = db.leads.find((l) => l.id === leadId)!
    const now = nowIso()
    const max = db.opportunities.reduce((m, o) => Math.max(m, Number(o.opportunityId.slice(4))), 0)
    const opp: Opportunity = {
      id: uid(db, 'o'),
      opportunityId: `P01O${String(max + 1).padStart(4, '0')}`,
      leadId,
      ownerId: input.ownerId,
      stage: input.stage,
      status: 'Open',
      preferredBudget: input.preferredBudget,
      configuration: input.configuration,
      preferredLocation: input.preferredLocation,
      remarks: input.remarks ?? '',
      createdById: actor,
      createdAt: now,
      assignedAt: now,
      isFavourite: false,
      reEngaged: false,
      labels: [],
      rating: lead.rating,
      activityAt: now,
    }
    db.opportunities.unshift(opp)
    applyLeadPatch(db, actor, leadId, { status: 'Converted to Opportunity' as LeadStatus })
    logActivity(db, {
      entityId: leadId,
      type: 'Opportunities Created',
      actor,
      title: `${userName(db, actor)} added opportunity to ${leadFullName(lead)}`,
    })
    logActivity(db, {
      entityId: leadId,
      type: 'Opportunities Created',
      actor,
      title: `Opportunity assigned to ${userName(db, input.ownerId)} by ${userName(db, actor)}`,
    })
    return opp
  })
}
