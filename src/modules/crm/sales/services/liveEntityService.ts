/**
 * Notes, calls, follow-up tasks and site visits on a lead.
 *
 * For a lead that lives on the server, each of these is sent to the server first, and the screens
 * then show what the server holds (so a failed save shows an error and leaves nothing behind, and a
 * reload shows the same thing). Without a server (the demo data, and the tests) they are kept in
 * the in-memory store, as before.
 */
import {
  addActivityApi,
  createSiteVisitApi,
  completeFollowUpApi,
  deleteLeadDocumentApi,
  listLeadDocumentsApi,
  sendLeadEmailApi,
  taskText,
  isServerId,
  loadLeadTimeline,
  loadSiteVisits,
  serverUser,
  setSiteVisitOutcomeApi,
  uploadLeadDocumentApi,
} from '../leadsApi'
import { createCostSheetApi, loadLeadCostSheetsApi } from '../salesApi'
import { isLive, liveProjectId, pushPatch } from '../liveLeads'
import { getDb, mutate } from '../store'
import type { SiteVisit, SiteVisitStatus } from '../types'
import {
  addNote,
  addSiteVisit,
  addTask,
  completeTask,
  logCall,
  setSiteVisitStatus,
  type CallInput,
} from './entityService'

/** The project to talk to, when this lead is one the server holds. */
const serverProject = (leadId: string): string | null =>
  isLive() && isServerId(leadId) ? liveProjectId() : null

/** Replace this lead's timeline, notes, calls, tasks and site visits with the server's. */
export async function hydrateLead(leadId: string): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) return
  const [timeline, visits, costSheets, documents] = await Promise.all([
    loadLeadTimeline(projectId, leadId),
    loadSiteVisits(projectId, leadId).catch(() => null), // a role without site visits still sees the rest
    loadLeadCostSheetsApi(projectId, leadId).catch(() => null),
    listLeadDocumentsApi(projectId, leadId).catch(() => null),
  ])
  mutate((db) => {
    const others = <T extends { entityId: string }>(rows: T[]): T[] =>
      rows.filter((r) => r.entityId !== leadId)
    db.activities = [...others(db.activities), ...timeline.activities]
    db.notes = [...others(db.notes), ...timeline.notes]
    db.calls = [...others(db.calls), ...timeline.calls]
    db.tasks = [...others(db.tasks), ...timeline.tasks]
    db.emails = [...others(db.emails), ...timeline.emails]
    if (visits) {
      db.siteVisits = [...others(db.siteVisits), ...visits]
      const lead = db.leads.find((l) => l.id === leadId)
      if (lead) {
        lead.siteVisitCompletedCount = visits.filter((v) => v.status === 'Completed').length
      }
    }
    if (costSheets) db.costSheets = [...others(db.costSheets), ...costSheets]
    if (documents) db.leadDocuments = [...others(db.leadDocuments), ...documents]
  })
}

export async function saveNote(actor: string, leadId: string, text: string): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) return addNote(actor, leadId, text)
  await addActivityApi(projectId, leadId, { type: 'note', detail: text })
  await hydrateLead(leadId)
}

/** The server keeps a call as text, so the times go into it. */
export function callDetail(input: CallInput): string {
  const span = input.endTime
    ? `${input.date} ${input.startTime}–${input.endTime}`
    : `${input.date} ${input.startTime}`
  return `${input.summary.trim()} (${span})`
}

export async function saveCall(actor: string, leadId: string, input: CallInput): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) return logCall(actor, leadId, input)
  await addActivityApi(projectId, leadId, { type: 'call', detail: callDetail(input) })
  // Only what the call changed: the form starts on the lead's own status and rating.
  const lead = getDb().leads.find((l) => l.id === leadId)
  const status = input.status && input.status !== lead?.status ? input.status : undefined
  const rating = input.rating && input.rating !== lead?.rating ? input.rating : undefined
  if (status || rating) {
    await pushPatch([leadId], {
      ...(status ? { status } : {}),
      ...(rating ? { rating } : {}),
    })
  }
  await hydrateLead(leadId)
}

export async function saveTask(
  actor: string,
  leadId: string,
  input: { title: string; dueAt: string; remarks?: string },
): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) return addTask(actor, leadId, input)
  await addActivityApi(projectId, leadId, {
    type: 'follow_up',
    detail: taskText(input.title, input.remarks),
    follow_up_at: new Date(input.dueAt).toISOString(),
  })
  await hydrateLead(leadId)
}

/** Mark a task done: on the server for a lead it holds, in the in-memory store otherwise. */
export async function finishTask(actor: string, taskId: string): Promise<void> {
  const task = getDb().tasks.find((t) => t.id === taskId)
  if (!task) return
  const projectId = serverProject(task.entityId)
  if (!projectId) return completeTask(actor, taskId)
  await completeFollowUpApi(projectId, task.entityId, taskId)
  await hydrateLead(task.entityId)
}

export async function saveSiteVisit(
  actor: string,
  leadId: string,
  input: { scheduledAt: string; assignedToId: string; notes?: string },
): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) return addSiteVisit(actor, leadId, input)
  await createSiteVisitApi(projectId, {
    leadId,
    scheduledAt: input.scheduledAt,
    hostId: serverUser(input.assignedToId),
  })
  await hydrateLead(leadId)
}

export async function changeVisitStatus(
  actor: string,
  visit: SiteVisit,
  status: SiteVisitStatus,
): Promise<void> {
  const projectId = serverProject(visit.entityId)
  if (!projectId || visit.version === undefined) return setSiteVisitStatus(actor, visit.id, status)
  await setSiteVisitOutcomeApi(projectId, { id: visit.id, version: visit.version }, status)
  await hydrateLead(visit.entityId)
}

/** Whether a lead's notes, calls, tasks and visits are kept on the server. */
export const keptOnServer = (leadId: string): boolean => serverProject(leadId) !== null

export async function saveEmail(leadId: string, subject: string, body: string): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) throw new Error('Connect to a backend project to send emails.')
  await sendLeadEmailApi(projectId, leadId, { subject, body })
  await hydrateLead(leadId)
}

export async function uploadLeadDocument(leadId: string, file: File): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) throw new Error('Connect to a backend project to upload documents.')
  await uploadLeadDocumentApi(projectId, leadId, file)
  await hydrateLead(leadId)
}

export async function removeLeadDocument(leadId: string, documentId: string): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) throw new Error('Connect to a backend project to delete documents.')
  await deleteLeadDocumentApi(projectId, leadId, documentId)
  await hydrateLead(leadId)
}

export async function saveCostSheet(
  leadId: string,
  unitId: string,
  discountAmount?: string,
): Promise<void> {
  const projectId = serverProject(leadId)
  if (!projectId) throw new Error('Connect to a backend project to create a cost sheet.')
  await createCostSheetApi(projectId, { leadId, unitId, discountAmount })
  await hydrateLead(leadId)
}
