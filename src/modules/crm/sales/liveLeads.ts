/**
 * Keeps the Sales store's leads in step with the backend. `useLiveLeads` loads them when the project
 * changes; `liveSync` runs a server change and then loads again, so a change the server refused is
 * undone on screen. When the selected project has no backend twin the demo data stays as it was.
 */
import { useEffect, useState } from 'react'
import { ApiError } from '@shared/api/client'
import { getProjectId, useProject } from '@shared/project/project'
import {
  addNoteApi,
  createLeadApi,
  importCsv,
  isServerId,
  leadAction,
  loadLiveLeads,
  patchLeadFields,
  type CreateLeadBody,
  type FieldPatch,
} from './leadsApi'
import {
  convertLeadApi,
  createBookingApi,
  loadLiveSales,
  opportunityAction,
  stageId,
} from './salesApi'
import type { Lead, Opportunity } from './types'
import { getLiveFor, replaceLeads, replaceSales, setLiveFor } from './store'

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
export async function liveSync(change: (projectId: string) => Promise<unknown>): Promise<void> {
  if (!live) return
  try {
    await change(live.projectId)
  } catch (error) {
    console.error(error instanceof ApiError ? error.message : error)
  }
  try {
    await reloadLive()
  } catch (error) {
    console.error(error)
  }
}

export type LiveState = 'loading' | 'live' | 'demo' | 'error'

export function useLiveLeads(): LiveState {
  const project = useProject()
  const [state, setState] = useState<LiveState>('loading')

  useEffect(() => {
    let current = true
    void (async () => {
      try {
        const fresh = await loadLiveLeads(project.name)
        if (!current) return
        if (fresh) {
          live = { projectId: fresh.projectId, name: project.name }
          setLiveFor(getProjectId())
          replaceLeads(fresh.leads, fresh.owners)
          await loadSales(fresh.projectId)
          setState('live')
        } else {
          live = null
          if (getLiveFor()) setLiveFor(null)
          setState('demo')
        }
      } catch {
        if (!current) return
        live = null
        setState('error')
      }
    })()
    return () => {
      current = false
    }
  }, [project.name])

  return state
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
      const owner = patch.leadOwnerId && isServerId(patch.leadOwnerId) ? patch.leadOwnerId : null
      await leadAction(projectId, { action: 'assign', lead_ids: server, owner_id: owner })
    }
    if (patch.isFavourite !== undefined) {
      await leadAction(projectId, {
        action: patch.isFavourite ? 'favourite' : 'unfavourite',
        lead_ids: server,
      })
    }
    const fields: FieldPatch = {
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
    }
    const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined))
    if (Object.keys(defined).length > 0) {
      for (const id of server) await patchLeadFields(projectId, id, defined as FieldPatch)
    }
  })
}

export const pushCreate = (input: CreateLeadBody) =>
  liveSync((projectId) => createLeadApi(projectId, input))

export const pushArchive = (ids: readonly string[]) =>
  liveSync((projectId) =>
    leadAction(projectId, { action: 'archive', lead_ids: ids.filter(isServerId) }),
  )

export const pushImport = (rows: string[][]) => liveSync((projectId) => importCsv(projectId, rows))

export const pushNotes = (ids: readonly string[], text: string) =>
  liveSync(async (projectId) => {
    for (const id of ids.filter(isServerId)) await addNoteApi(projectId, id, text)
  })

export const pushConvert = (leadId: string, ownerId: string, budget: string) =>
  liveSync((projectId) =>
    convertLeadApi(projectId, leadId, { ownerId: isServerId(ownerId) ? ownerId : '', budget }),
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
      const owner = patch.ownerId && isServerId(patch.ownerId) ? patch.ownerId : null
      await opportunityAction(projectId, {
        action: 'assign',
        opportunity_ids: server,
        owner_id: owner,
      })
    }
  })
}
