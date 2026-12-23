import { useCallback, useState } from 'react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  certificates,
  everyPage,
  isPending,
  isStaleVersion,
  type BillingAction,
  type BillingBatch,
  type Certificate,
} from '@shared/api/planning'
import type { PickOption } from '@shared/planning'
import { listTowerSchedule, loadTowers, towerTitle } from './milestonesApi'

/** What the billing screens share: plain words, which certificate is current, one command at a time. */
export type BatchAction = BillingAction['action']
export type BatchStatus = BillingBatch['status']

export const ACTION_LABEL: Record<BatchAction, string> = {
  submit: 'Submit for approval',
  approve: 'Approve',
  return: 'Send back',
  reject: 'Reject',
  issue: 'Issue invoices',
}
export const ACTION_DONE: Record<BatchAction, string> = {
  submit: 'Batch submitted for approval',
  approve: 'Approval recorded',
  return: 'Batch sent back',
  reject: 'Batch rejected',
  issue: 'Invoices issued',
}
export const STATUS_LABEL: Record<BatchStatus, string> = {
  draft: 'Draft',
  submitted: 'Waiting for approval',
  returned: 'Sent back',
  approved: 'Approved',
  issuing: 'Issuing',
  partial: 'Partly issued',
  issued: 'Issued',
  failed: 'Failed',
  rejected: 'Rejected',
}
export const statusTone = (s: BatchStatus): 'success' | 'danger' | 'warning' | 'info' =>
  s === 'issued'
    ? 'success'
    : s === 'partial' || s === 'failed' || s === 'rejected'
      ? 'danger'
      : s === 'returned'
        ? 'warning'
        : 'info'

// --- certificates ---------------------------------------------------------------------------------

/** The latest version of each certified subject. A revision or a revocation is a new version. */
const latestVersions = (all: readonly Certificate[]): Map<string, Certificate> => {
  const out = new Map<string, Certificate>()
  for (const c of all) {
    const seen = out.get(c.subject_key)
    if (!seen || c.version > seen.version) out.set(c.subject_key, c)
  }
  return out
}

/** IDs of the certificates that can release billing: certified, and not replaced or revoked since. */
export const billableIds = (all: readonly Certificate[]): Set<string> =>
  new Set(
    [...latestVersions(all).values()].filter((c) => c.status === 'certified').map((c) => c.id),
  )

/** The towers whose construction stages the certificates name. */
export const certifiedTowers = (all: readonly Certificate[]): string[] =>
  [
    ...new Set(
      all.flatMap((c) =>
        c.scope.kind === 'tower' && c.milestone_id ? (c.scope.tower_id ?? []) : [],
      ),
    ),
  ].sort()

/**
 * Names of those stages by milestone ID ("Plinth done, Tower A"): a certificate carries only the
 * ID. Without access to the schedule there are no names and the reference is shown.
 */
export async function stageNames(
  projectId: string,
  towerIds: readonly string[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  if (towerIds.length === 0) return names
  const towers = await loadTowers(projectId).catch(() => [])
  await Promise.all(
    towerIds.map(async (id) => {
      const report = await listTowerSchedule(projectId, id).catch(() => null)
      const tower = towers.find((t) => t.id === id)
      for (const m of report?.items ?? [])
        names.set(m.id, tower ? `${m.name}, ${towerTitle(tower.name)}` : m.name)
    }),
  )
  return names
}

export const certificateName = (c: Certificate, stages: ReadonlyMap<string, string>): string =>
  c.reference ?? (c.milestone_id && stages.get(c.milestone_id)) ?? 'Certificate'

const allCertificates = async (projectId: string): Promise<Certificate[]> =>
  (await everyPage((cursor, limit) => certificates.list(projectId, { cursor, limit }))).items

export const billableCertificateOptions =
  (projectId: string) =>
  async (q: string): Promise<PickOption[]> => {
    const all = await allCertificates(projectId)
    const billable = billableIds(all)
    const stages = await stageNames(projectId, certifiedTowers(all))
    const text = q.trim().toLowerCase()
    return all
      .filter((c) => billable.has(c.id))
      .map((c) => ({
        id: c.id,
        label: `${certificateName(c, stages)} · v${c.version}`,
        hint: `${c.scope.kind} · certified ${c.certified_on}`,
        meta: {
          version: c.version,
          kind: c.scope.kind,
          tower_id: c.scope.tower_id ?? '',
          unit_id: c.scope.unit_id ?? '',
        },
      }))
      .filter((o) => `${o.label} ${o.hint}`.toLowerCase().includes(text))
  }

/** The certificate a link names, or why it cannot be billed from. */
export async function certificateFromLink(
  projectId: string,
  id: string,
): Promise<{ certificate: Certificate; problem: null } | { certificate: null; problem: string }> {
  const all = await allCertificates(projectId)
  const found = all.find((c) => c.id === id)
  if (!found)
    return {
      certificate: null,
      problem:
        'The certificate in this link was not found in this project. Choose a certificate below.',
    }
  if (found.status === 'revoked')
    return {
      certificate: null,
      problem:
        'The certificate in this link was revoked, so it releases no billing. The Certificates tab shows the invoices to review.',
    }
  const latest = latestVersions(all).get(found.subject_key)
  if (latest && latest.id !== found.id)
    return {
      certificate: null,
      problem:
        latest.status === 'revoked'
          ? 'The certificate in this link has since been revoked, so it releases no billing.'
          : `The certificate in this link was replaced by version ${latest.version}. Choose the current version below.`,
    }
  return { certificate: found, problem: null }
}

// --- commands -------------------------------------------------------------------------------------

export type Problem = { kind: 'pending' | 'stale' | 'no-workflow' | 'other'; message: string }

const problemOf = (e: unknown): Problem => ({
  kind: isPending(e)
    ? 'pending'
    : isStaleVersion(e)
      ? 'stale'
      : e instanceof ApiError && e.code === 'approval_unavailable'
        ? 'no-workflow'
        : 'other',
  message: errorMessage(e),
})

/** Runs one command at a time and keeps why the last one was refused. */
export function useCommand() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setProblem(null)
    try {
      await fn()
    } catch (e) {
      setProblem(problemOf(e))
    } finally {
      setBusy(false)
    }
  }
  const clear = useCallback(() => setProblem(null), [])
  return { busy, problem, run, clear }
}
