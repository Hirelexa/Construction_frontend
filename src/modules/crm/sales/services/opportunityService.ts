import type { Db } from '../db'
import { getDb, mutate } from '../store'
import { nowIso } from '../format'
import type { Lead, Opportunity } from '../types'
import { logActivity, userName } from './activityService'
import { pushOpportunityPatch, pushPatch } from '../liveLeads'
import { leadFullName, listLeadRows, type LeadRow } from './leadService'

export type OppRow = Opportunity & {
  name: string
  ownerName: string
  createdByName: string
  mobile: string
  source: string
  subSource: string
  campaign: string
  tasksCount: number
  notesCount: number
  latestNote?: string
  latestNoteAt?: string
  latestCall?: string
  description: string
  siteVisitCompletedCount: number
  cpAccompaniedCustomer?: string
}

const cache = new WeakMap<Db, OppRow[]>()

export function listOpportunityRows(db: Db): OppRow[] {
  const hit = cache.get(db)
  if (hit) return hit
  const leads = new Map<string, LeadRow>(listLeadRows(db).map((l) => [l.id, l]))
  const tasks = new Map<string, number>()
  db.tasks.forEach((t) => tasks.set(t.entityId, (tasks.get(t.entityId) ?? 0) + 1))
  const rows = db.opportunities.map((o): OppRow => {
    const l = leads.get(o.leadId)!
    return {
      ...o,
      name: leadFullName(l),
      ownerName: userName(db, o.ownerId),
      createdByName: userName(db, o.createdById),
      mobile: `${l.countryCode} ${l.mobile}`,
      source: l.source,
      subSource: l.subSource,
      campaign: l.campaign,
      tasksCount: tasks.get(o.leadId) ?? 0,
      notesCount: l.notesCount,
      latestNote: l.latestNote,
      latestNoteAt: l.latestNoteAt,
      latestCall: l.latestCall,
      description: l.description,
      siteVisitCompletedCount: l.siteVisitCompletedCount,
      cpAccompaniedCustomer: l.cpAccompaniedCustomer,
      referralName: o.referralName,
    }
  })
  cache.set(db, rows)
  return rows
}

export const getOpportunity = (db: Db, id: string): Opportunity | undefined =>
  db.opportunities.find((o) => o.id === id)

type OppPatch = Partial<
  Pick<
    Opportunity,
    | 'ownerId'
    | 'stage'
    | 'status'
    | 'preferredBudget'
    | 'configuration'
    | 'preferredLocation'
    | 'remarks'
    | 'isFavourite'
    | 'labels'
    | 'rating'
    | 'lostReason'
  >
>

function applyOppPatch(db: Db, actor: string, id: string, patch: OppPatch) {
  const opp = db.opportunities.find((o) => o.id === id)
  if (!opp) return
  const who = userName(db, actor)
  if (patch.ownerId && patch.ownerId !== opp.ownerId) {
    opp.assignedAt = nowIso()
    logActivity(db, {
      entityId: opp.leadId,
      type: 'Opportunities Created',
      actor,
      title: `Opportunity assigned to ${userName(db, patch.ownerId)} by ${who}`,
    })
  }
  if (patch.stage && patch.stage !== opp.stage) {
    logActivity(db, {
      entityId: opp.leadId,
      type: 'Status Changes',
      actor,
      title: `Opportunity stage changed from ${opp.stage} to ${patch.stage} by ${who}`,
      chips: [opp.stage, patch.stage],
    })
  }
  if (patch.status && patch.status !== opp.status) {
    logActivity(db, {
      entityId: opp.leadId,
      type: 'Status Changes',
      actor,
      title: `Opportunity status changed from ${opp.status} to ${patch.status} by ${who}`,
      chips: [opp.status, patch.status],
    })
    if (patch.status === 'Lost') opp.lostReason ??= 'Not interested'
  }
  Object.assign(opp, patch)
  opp.activityAt = nowIso()
}

export function updateOpportunity(actor: string, id: string, patch: OppPatch): void {
  mutate((db) => applyOppPatch(db, actor, id, patch))
  void pushOpportunityPatch([id], patch)
}

export function bulkPatchOpportunities(
  actor: string,
  ids: readonly string[],
  patch: OppPatch,
): void {
  mutate((db) => ids.forEach((id) => applyOppPatch(db, actor, id, patch)))
  void pushOpportunityPatch(ids, patch)
}

/** Source/campaign live on the lead; opportunities mirror them. */
export function bulkPatchOppLeads(
  ids: readonly string[],
  patch: Partial<Pick<Lead, 'source' | 'subSource' | 'campaign'>>,
): void {
  const leadIds = [
    ...new Set(
      getDb()
        .opportunities.filter((o) => ids.includes(o.id))
        .map((o) => o.leadId),
    ),
  ]
  mutate((db) => {
    const wanted = new Set(leadIds)
    db.leads
      .filter((l) => wanted.has(l.id))
      .forEach((l) => Object.assign(l, patch, { sourceUpdatedAt: nowIso() }))
  })
  // The source and campaign are the lead's, so the change is saved on the server's lead.
  void pushPatch(leadIds, patch)
}

export function moveStage(actor: string, id: string, stage: Opportunity['stage']): void {
  updateOpportunity(actor, id, { stage })
}
