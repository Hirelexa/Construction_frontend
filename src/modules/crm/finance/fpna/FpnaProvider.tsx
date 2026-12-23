import { useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { fpna, rc4, addMonths } from '@shared/api/planning'
import { ProjectBoundary, QueryBoundary, useSpcfProject } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { FpnaCtx, fiscalYearOf, type FpnaState, type Scope } from './fpnaState'

const pad = (n: number) => String(n).padStart(2, '0')
const todayIso = () => new Date().toISOString().slice(0, 10)

/**
 * Resolves the project, reads the FP&A context once (fiscal calendar, currency, the permissions this
 * person holds for the project, and which source feeds exist) and keeps the fiscal year and scope in
 * the address so refresh, back and shared links keep the same view.
 */
const lastDayOf = (ym: string): string => {
  const [y, m] = ym.split('-').map(Number)
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export function FpnaProvider({ children }: { children: ReactNode }) {
  const project = useSpcfProject()
  return (
    <ProjectBoundary project={project}>
      {(id) => (
        <Inner projectId={id} projectName={project.status === 'ready' ? project.name : ''}>
          {children}
        </Inner>
      )}
    </ProjectBoundary>
  )
}

function Inner({
  projectId,
  projectName,
  children,
}: {
  projectId: string
  projectName: string
  children: ReactNode
}) {
  const q = useRc2Query(`fpna-context:${projectId}`, () => fpna.context(projectId))
  return (
    <QueryBoundary query={q} what="Financial planning" operations={['rc4GetContext']}>
      {(ctx) => (
        <Ready projectId={projectId} projectName={projectName} ctx={ctx}>
          {children}
        </Ready>
      )}
    </QueryBoundary>
  )
}

function Ready({
  projectId,
  projectName,
  ctx,
  children,
}: {
  projectId: string
  projectName: string
  ctx: rc4.Rc4Context
  children: ReactNode
}) {
  const [search, setSearch] = useSearchParams()
  const today = todayIso()
  const fy = Number(search.get('fy')) || fiscalYearOf(today, ctx.fiscal_start_month)
  // A link may name the organization scope, but only a role holding the organization grant gets it.
  const scope: Scope =
    search.get('scope') === 'organization' && ctx.permissions.includes('fpna_access:organization')
      ? 'organization'
      : 'project'
  const value = useMemo<FpnaState>(() => {
    const start = `${fy}-${pad(ctx.fiscal_start_month)}-01`
    const months = Array.from({ length: 12 }, (_, i) => addMonths(start.slice(0, 7), i))
    const perms = new Set(ctx.permissions)
    const set = (k: string, v: string | null) =>
      setSearch(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (v === null) next.delete(k)
          else next.set(k, v)
          return next
        },
        { replace: true },
      )
    return {
      projectId,
      projectName,
      ctx,
      can: (key) => perms.has(key),
      fy,
      setFy: (y) => set('fy', String(y)),
      fiscalStart: start,
      months,
      range: { start, end: lastDayOf(addMonths(start.slice(0, 7), 11)) },
      scope,
      setScope: (s) => set('scope', s === 'project' ? null : s),
      today,
    }
  }, [projectId, projectName, ctx, fy, scope, today, setSearch])
  return <FpnaCtx.Provider value={value}>{children}</FpnaCtx.Provider>
}
