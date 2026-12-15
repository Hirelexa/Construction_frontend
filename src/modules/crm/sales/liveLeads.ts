/**
 * Keeps the Sales store's leads in step with the backend. `useLiveLeads` loads them when the project
 * changes; `liveSync` runs a server change and then loads again, so a change the server refused is
 * undone on screen. When the selected project has no backend twin the demo data stays as it was.
 */
import { useEffect, useState } from 'react'
import { ApiError } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useProject } from '@shared/project/project'
import {
  addNoteApi,
  createLeadApi,
  importCsv,
  isServerId,
  findSourceIds,
  leadAction,
  loadLiveLeads,
  loadPeople,
  serverUser,
  patchLeadFields,
  type CreateLeadBody,
  type FieldPatch,
  type ImportReport,
} from './leadsApi'
import {
  convertLeadApi,
  createBookingApi,
  loadLiveSales,
  opportunityAction,
  stageId,
} from './salesApi'
import type { Lead, Opportunity } from './types'
import { replaceLeads, replaceSales } from './store'

let live: { projectId: string; name: string } | null = null

export const isLive = (): boolean => live !== null
export const liveProjectId = (): string | null => live?.projectId ?? null

export async function reloadLive(): Promise<void> {
  if (!live) return
  const fresh = await loadLiveLeads(live.name)
  if (!fresh) return
  replaceLeads(fresh.leads, fresh.owners)
  await loadSales(fresh.projectId)
}

/** Opportunities and bookings. A server without the sales API leaves them empty. */
async function loadSales(projectId: string): Promise<void> {
  try {
    const sales = await loadLiveSales(projectId)
    replaceSales(sales.opportunities, sales.bookings, sales.owners)
  } catch (error) {
    console.error(error)
    replaceSales([], [])
  }
}

/** Run a server change, then show the server's version of the leads (also when it fails). */
export async function liveSync(
  change: (projectId: string) => Promise<unknown>,
  rethrow = false,
): Promise<void> {
  if (!live) return
  let caught: unknown = null
  try {
    await change(live.projectId)
  } catch (error) {
    caught = error
    console.error(error instanceof ApiError ? error.message : error)
  }
  try {
    await reloadLive()
  } catch (error) {
    console.error(error)
  }
  if (caught && rethrow) throw caught
}

export type LiveState = 'loading' | 'live' | 'no-project' | 'error'

export function useLiveLeads(): LiveState {
  const project = useProject()
  const [state, setState] = useState<LiveState>('loading')

  useEffect(() => {
    let current = true
    void (async () => {
      try {
        const people = await loadPeople()
        const fresh = await loadLiveLeads(project.name)
        if (!current) return
        if (fresh) {
          live = { projectId: fresh.projectId, name: project.name }
          const everyone = [...(people.me ? [people.me] : []), ...people.users, ...fresh.owners]
          replaceLeads(fresh.leads, everyone)
          await loadSales(fresh.projectId)
          setState('live')
        } else {
          live = null
          replaceLeads([], people.me ? [people.me] : [])
          replaceSales([], [])
          setState('no-project')
        }
      } catch {
        if (!current) return
        live = null
        replaceLeads([], [])
        replaceSales([], [])
        setState('error')
      }
    })()
    return () => {
      current = false
    }
  }, [project.name])

  return state
}

/**
 * Lightweight project/people binding for screens (like Pre-Sales) that paginate leads on the
 * server (`limit=20`) instead of fetching every lead in batches of 100.
 */
export function useLiveProject(): { state: LiveState; projectId: string | null; meId: string | null } {
  const project = useProject()
  const [state, setState] = useState<LiveState>('loading')
  const [projectId, setProjectId] = useState<string | null>(null)
  const [meId, setMeId] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    setState('loading')
    void (async () => {
      try {
        const [people, pid] = await Promise.all([loadPeople(), findProjectId(project.name)])
        if (!current) return
        setMeId(people.me ? (serverUser(people.me.id) ?? null) : null)
        if (pid) {
          live = { projectId: pid, name: project.name }
          setProjectId(pid)
          replaceLeads([], [...(people.me ? [people.me] : []), ...people.users])
          setState('live')
        } else {
          live = null
          setProjectId(null)
          replaceLeads([], people.me ? [people.me] : [])
          setState('no-project')
        }
      } catch {
        if (!current) return
        live = null
        setProjectId(null)
        setMeId(null)
        replaceLeads([], [])
        setState('error')
      }
    })()
    return () => {
      current = false
    }
  }, [project.name])

  return { state, projectId, meId }
}

/** Send an edit of one or many leads to the server, field by field and action by action. */
export function pushPatch(ids: readonly string[], patch: Partial<Lead>): Promise<void> {
  const server = ids.filter(isServerId)
  if (!isLive() || server.length === 0) return Promise.resolve()
  return liveSync(async (projectId) => {
    if (patch.status) {
      await leadAction(projectId, {
        action: 'set_status',
        lead_ids: server,
        status: patch.status,
        lost_reason: patch.status === 'Lost' ? (patch.lostReason ?? 'Not interested') : undefined,
      })
    }
    if ('leadOwnerId' in patch) {
      const mapped = serverUser(patch.leadOwnerId)
      const owner = mapped && isServerId(mapped) ? mapped : null
      await leadAction(projectId, { action: 'assign', lead_ids: server, owner_id: owner })
    }
    if (patch.isFavourite !== undefined) {
      await leadAction(projectId, {
        action: patch.isFavourite ? 'favourite' : 'unfavourite',
        lead_ids: server,
      })
    }
    // A changed source goes up by id, looked up once for however many leads there are.
    const sourceIds =
      patch.source !== undefined ? await findSourceIds(patch.source, patch.subSource ?? '') : null
    const fields: FieldPatch = {
      sourceId: sourceIds?.sourceId,
      subSourceId: sourceIds ? sourceIds.subSourceId : undefined,
      // A partner taken off is sent as null, so the server clears it too.
      partnerId: 'partnerId' in patch ? (patch.partnerId ?? null) : undefined,
      firstName: patch.firstName,
      lastName: patch.lastName,
      email: patch.email,
      mobile: patch.mobile,
      countryCode: patch.countryCode,
      campaign: patch.campaign,
      rating: patch.rating,
      qualificationStatus: patch.qualificationStatus,
      company: patch.company,
      designation: patch.designation,
      age: patch.age,
      annualIncome: patch.annualIncome,
      referralName: patch.referralName,
      labels: patch.labels,
      // A budget that was emptied is sent as null, so the server clears it too.
      budget: 'budget' in patch ? (patch.budget ?? null) : undefined,
      propertyTypes: patch.propertyTypes,
      purchaseTimeline: 'purchaseTimeline' in patch ? (patch.purchaseTimeline ?? null) : undefined,
      city: 'city' in patch ? (patch.city ?? '') : undefined,
      nri: patch.nri,
    }
    const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
    if (Object.keys(defined).length > 0) {
      for (const id of server) await patchLeadFields(projectId, id, defined as FieldPatch)
    }
  })
}

export const pushCreate = (input: CreateLeadBody, rethrow = false) =>
  liveSync((projectId) => createLeadApi(projectId, input), rethrow)

export const pushArchive = (ids: readonly string[]) =>
  liveSync((projectId) =>
    leadAction(projectId, { action: 'archive', lead_ids: ids.filter(isServerId) }),
  )

export const pushRestore = (ids: readonly string[]) =>
  liveSync((projectId) =>
    leadAction(projectId, { action: 'restore', lead_ids: ids.filter(isServerId) }),
  )

export async function pushImport(
  rows: string[][],
  listId?: string,
): Promise<ImportReport | null> {
  if (!live) return null
  let report: ImportReport | null = null
  await liveSync(async (projectId) => {
    report = await importCsv(projectId, rows, listId)
  }, true)
  return report
}

export const pushNotes = (ids: readonly string[], text: string) =>
  liveSync(async (projectId) => {
    for (const id of ids.filter(isServerId)) await addNoteApi(projectId, id, text)
  })

export const pushConvert = (leadId: string, ownerId: string, budget: string) =>
  liveSync((projectId) =>
    convertLeadApi(projectId, leadId, { ownerId: serverUser(ownerId) ?? '', budget }),
  )

export const pushBooking = (leadId: string, unitNumber: string) =>
  liveSync((projectId) => createBookingApi(projectId, leadId, unitNumber))

/** Send an opportunity edit to the server: a stage move, an owner, closing or reopening. */
export function pushOpportunityPatch(
  ids: readonly string[],
  patch: Partial<Opportunity>,
): Promise<void> {
  const server = ids.filter(isServerId)
  if (!isLive() || server.length === 0) return Promise.resolve()
  return liveSync(async (projectId) => {
    if (patch.status === 'Lost') {
      await opportunityAction(projectId, {
        action: 'close_lost',
        opportunity_ids: server,
        reason: patch.lostReason ?? 'Not interested',
      })
    } else if (patch.status === 'Open') {
      await opportunityAction(projectId, { action: 'reopen', opportunity_ids: server })
    }
    if (patch.stage) {
      const id = stageId(patch.stage)
      if (id)
        await opportunityAction(projectId, {
          action: 'move_stage',
          opportunity_ids: server,
          stage_id: id,
        })
    }
    if (patch.ownerId !== undefined) {
      const mapped = serverUser(patch.ownerId)
      const owner = mapped && isServerId(mapped) ? mapped : null
      await opportunityAction(projectId, {
        action: 'assign',
        opportunity_ids: server,
        owner_id: owner,
      })
    }
  })
}
