import { createContext, useContext, type ReactNode } from 'react'
import type { rc5 } from '@shared/api/planning'
import { getSessionUser, useSession } from '@shared/auth/session'
import { hasPermission } from '@shared/auth/useCan'
import { ProjectBoundary, useSpcfProject } from '@shared/planning'
import { actionPermission, context as loadContext, type DocKind } from './api'
import { useP5Query, type P5State } from './query'

export type Access = {
  projectId: string
  projectName: string
  /** rc5GetContext; null until it arrives (or when the server does not serve it). */
  ctx: rc5.Rc5Context | null
  ctxState: P5State<rc5.Rc5Context>
  /** The person's role holds `key` and, once the context is in, the server lists it as effective for this project. */
  can: (key: string) => boolean
  canAny: (keys: readonly string[]) => boolean
  /**
   * Whether one action may be offered on one record: the server lists it in `record.actions`, the person holds its exact key
   * (x-action-permissions) and, for a decision, did not prepare the record. `reason` says why not, for a disabled control.
   */
  canAction: (
    kind: DocKind | 'beneficiary',
    record: { actions: readonly string[]; created_by?: string },
    action: string,
  ) => { ok: boolean; reason: string | null }
}

const Ctx = createContext<Access | null>(null)

/** Decisions a maker may never take on their own record; the server enforces this as well. */
export const DECISIONS = new Set(['approve', 'reject', 'return', 'verify'])
/** Actions that need the open review's approval_id. */
export const NEEDS_APPROVAL_ID = new Set(['approve', 'reject', 'return', 'cancel', 'reverse'])
/** Actions that need an effective date (reversal of a posted document). */
export const NEEDS_EFFECTIVE_ON = new Set(['reverse', 'request_reversal'])

export function ProcurementProvider({ children }: { children: ReactNode }) {
  const project = useSpcfProject()
  return (
    <ProjectBoundary project={project}>
      {(projectId) => (
        <Loaded projectId={projectId} projectName={project.status === 'ready' ? project.name : ''}>
          {children}
        </Loaded>
      )}
    </ProjectBoundary>
  )
}

function Loaded({ projectId, projectName, children }: { projectId: string; projectName: string; children: ReactNode }) {
  const session = useSession()
  const ctxState = useP5Query(`ctx:${projectId}`, (signal) => loadContext(projectId, { signal }))
  const ctx = ctxState.status === 'ready' ? ctxState.data : null
  const can = (key: string) =>
    Boolean(key) && hasPermission(session, key) && (!ctx || ctx.permissions.includes(key))
  const canAny = (keys: readonly string[]) => keys.some(can)
  const canAction: Access['canAction'] = (kind, record, action) => {
    if (!record.actions.includes(action)) return { ok: false, reason: 'Not available in this state' }
    const key = actionPermission(kind, action)
    if (!key) return { ok: false, reason: 'This action is not part of the contract' }
    if (!can(key)) return { ok: false, reason: 'Your role does not include this action' }
    const me = getSessionUser()?.id
    if (DECISIONS.has(action) && me && record.created_by === me)
      return { ok: false, reason: 'You prepared this; another person must decide' }
    return { ok: true, reason: null }
  }
  return (
    <Ctx.Provider value={{ projectId, projectName, ctx, ctxState, can, canAny, canAction }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAccess(): Access {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAccess outside ProcurementProvider')
  return v
}

/** The department note for a limited person: totals and lines are only those the server shows them. */
export function DepartmentScopeNote() {
  const { ctx } = useAccess()
  if (!ctx || ctx.department_scope === 'all') return null
  return (
    <p role="note" className="mb-3 rounded-control bg-info-soft px-3 py-2 text-caption">
      {ctx.department_scope === 'none'
        ? 'You are not assigned to any department here, so no financial figures are shown.'
        : `Showing only ${ctx.departments.map((d) => d.label).join(', ') || 'your departments'}. Totals cover what you can see; a document that would reveal other departments is withheld.`}
    </p>
  )
}
