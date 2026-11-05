import { nowIso } from '../format'
import type { Db } from '../seed'
import { mutate, uid } from '../store'
import type { CallChannel, LeadStatus, Rating, SiteVisitStatus } from '../types'
import { logActivity, userName } from './activityService'
import { applyLeadPatch } from './leadService'

const touch = (db: Db, entityId: string) => {
  const l = db.leads.find((x) => x.id === entityId)
  if (l) l.activityAt = nowIso()
}

export type CallInput = {
  summary: string
  status?: LeadStatus
  rating?: Rating
  date: string
  startTime: string
  endTime?: string
  channel?: CallChannel
}

function durationSec(date: string, start: string, end?: string): number {
  if (!end) return 0
  const diff = new Date(`${date}T${end}`).getTime() - new Date(`${date}T${start}`).getTime()
  return Math.max(0, Math.round(diff / 1000))
}

/** Log a call: creates the CallLog, "Conversation logged", and status/rating side effects. */
export function logCall(actor: string, entityId: string, input: CallInput): void {
  mutate((db) => {
    const when = nowIso()
    db.calls.push({
      id: uid(db, 'c'),
      entityId,
      summary: input.summary,
      changeStatusTo: input.status,
      rating: input.rating,
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      durationSec: durationSec(input.date, input.startTime, input.endTime),
      loggedById: actor,
      loggedAt: when,
      channel: input.channel ?? 'Logs',
    })
    logActivity(db, {
      entityId,
      type: 'Calls Logged',
      actor,
      title: `Conversation logged by ${userName(db, actor)}`,
      body: input.summary,
    })
    applyLeadPatch(db, actor, entityId, {
      ...(input.status ? { status: input.status } : {}),
      ...(input.rating ? { rating: input.rating } : {}),
    })
    touch(db, entityId)
  })
}

export function addNote(actor: string, entityId: string, text: string): void {
  mutate((db) => {
    db.notes.push({ id: uid(db, 'n'), entityId, text, createdById: actor, createdAt: nowIso() })
    logActivity(db, {
      entityId,
      type: 'Notes',
      actor,
      title: `Note added by ${userName(db, actor)}`,
      body: text,
    })
    touch(db, entityId)
  })
}

export function addTask(
  actor: string,
  entityId: string,
  input: { title: string; dueAt: string; remarks?: string },
): void {
  mutate((db) => {
    db.tasks.push({ id: uid(db, 't'), entityId, createdById: actor, ...input })
    logActivity(db, {
      entityId,
      type: 'Tasks Activity',
      actor,
      title: `Task created by ${userName(db, actor)}`,
      body: input.title,
      chips: [`Due: ${input.dueAt}`],
    })
    touch(db, entityId)
  })
}

export function completeTask(actor: string, taskId: string): void {
  mutate((db) => {
    const task = db.tasks.find((t) => t.id === taskId)
    if (!task || task.completedAt) return
    task.completedAt = nowIso()
    logActivity(db, {
      entityId: task.entityId,
      type: 'Tasks Activity',
      actor,
      title: `Task completed by ${userName(db, actor)}`,
      body: task.remarks ? `Remarks: ${task.remarks}` : undefined,
      chips: [`Due: ${task.dueAt}`, `Completed: ${task.completedAt}`],
    })
    touch(db, task.entityId)
  })
}

export function addSiteVisit(
  actor: string,
  entityId: string,
  input: { scheduledAt: string; assignedToId: string; notes?: string },
): void {
  mutate((db) => {
    const status: SiteVisitStatus =
      new Date(input.scheduledAt) < new Date() ? 'Overdue' : 'Scheduled'
    db.siteVisits.push({ id: uid(db, 'sv'), entityId, status, ...input })
    logActivity(db, {
      entityId,
      type: 'Site Visits',
      actor,
      title: `Site visit scheduled by ${userName(db, actor)}`,
    })
    touch(db, entityId)
  })
}

export function setSiteVisitStatus(actor: string, id: string, status: SiteVisitStatus): void {
  mutate((db) => {
    const sv = db.siteVisits.find((s) => s.id === id)
    if (!sv) return
    sv.status = status
    logActivity(db, {
      entityId: sv.entityId,
      type: 'Site Visits',
      actor,
      title: `Site visit ${status.toLowerCase()} by ${userName(db, actor)}`,
    })
    const lead = db.leads.find((l) => l.id === sv.entityId)
    if (lead && status === 'Completed') lead.siteVisitCompletedCount += 1
    touch(db, sv.entityId)
  })
}

export function sendEmail(actor: string, entityId: string, subject: string, body: string): void {
  mutate((db) => {
    db.emails.push({ id: uid(db, 'e'), entityId, subject, body, sentAt: nowIso() })
    logActivity(db, {
      entityId,
      type: 'Profile Updates',
      actor,
      title: `Email sent by ${userName(db, actor)}`,
      body: subject,
    })
    touch(db, entityId)
  })
}

export function addCostSheet(
  entityId: string,
  input: { unit: string; baseRate: number; area: number; charges: number; discount: number },
): void {
  mutate((db) => {
    db.costSheets.push({ id: uid(db, 'cs'), entityId, createdAt: nowIso(), ...input })
  })
}

export function addLeadDocument(actor: string, entityId: string, fileName: string): void {
  mutate((db) => {
    db.leadDocuments.push({
      id: uid(db, 'ld'),
      entityId,
      fileName,
      uploadedById: actor,
      uploadedAt: nowIso(),
    })
  })
}

export function logWhatsapp(actor: string, entityId: string): void {
  mutate((db) => {
    logActivity(db, {
      entityId,
      type: 'Whatsapp Activity',
      actor,
      title: `WhatsApp message sent by ${userName(db, actor)}`,
    })
  })
}

/** Everything attached to one entity, for detail-page badges. */
export function entityCounts(db: Db, id: string) {
  const f = <T extends { entityId: string }>(a: T[]) => a.filter((x) => x.entityId === id).length
  const lead = db.leads.find((l) => l.id === id)
  return {
    reengaged: lead?.reEngagedCount ?? 0,
    costsheet: f(db.costSheets),
    sitevisits: f(db.siteVisits),
    tasks: f(db.tasks),
    notes: f(db.notes),
    calls: f(db.calls),
    emails: f(db.emails),
    documents: f(db.leadDocuments),
    opportunities: db.opportunities.filter((o) => o.leadId === id).length,
  }
}
