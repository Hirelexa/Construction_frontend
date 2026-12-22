import { useMemo } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { authedFetch } from '@shared/auth/authedFetch'
import { fetchEveryPage } from '@shared/api/pagination'
import { isModuleEnabled } from '@shared/auth/access'
import { useSession } from '@shared/auth/session'
import { hasAdminPermission } from '@shared/auth/useCan'
import { getUnreadCount } from '@shared/notifications/notificationsApi'
import { useProject } from '@shared/project/project'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import {
  hasProjectManagementPermissions,
  type OverviewAuditEntry,
  type OverviewRole,
  type OverviewUser,
} from './data'

type ApiPage<T> = { items: T[]; total: number }

export type LiveOverviewState = {
  loaded: boolean
  projects?: ProjectDetail[]
  users?: OverviewUser[]
  userTotal?: number
  roles?: OverviewRole[]
  auditItems?: OverviewAuditEntry[]
  auditTotal?: number
  unreadCount?: number
}

function normalizeRolesResponse(value: OverviewRole[] | ApiPage<OverviewRole>): OverviewRole[] {
  return Array.isArray(value) ? value : value.items
}

export function useOverviewLive() {
  const session = useSession()
  const project = useProject()
  const perms = useMemo(() => session?.permissions ?? [], [session?.permissions])
  const canAdmin = hasAdminPermission(perms)
  const canReadUsers = perms.includes('users:manage') || perms.includes('users:invite')
  const canReadRoles =
    perms.includes('roles:manage') ||
    perms.includes('users:manage') ||
    perms.includes('users:invite')
  const canViewAudit = perms.includes('audit:view')

  const signedIn = Boolean(session)
  // Asked once and shared: coming back to the Control center soon sends nothing, and a save anywhere
  // ends that (see `useAsync`).
  const projects = useAsync('projects:all', loadAllProjects, { enabled: signedIn })
  const users = useAsync(
    'overview:users',
    () => fetchEveryPage<ApiPage<OverviewUser>>('/admin/users'),
    { enabled: signedIn && canReadUsers },
  )
  const roles = useAsync(
    'overview:roles',
    () => authedFetch<OverviewRole[] | ApiPage<OverviewRole>>('/admin/roles'),
    { enabled: signedIn && canReadRoles },
  )
  // The recent activity and the unread count are changed by other people: always ask again.
  const audit = useAsync(
    'overview:audit',
    () => authedFetch<ApiPage<OverviewAuditEntry>>('/admin/audit-log?limit=20'),
    { enabled: signedIn && canViewAudit, freshFor: 0 },
  )
  const unread = useAsync(`overview:unread:${project.id}`, () => getUnreadCount(project.id), {
    enabled: signedIn,
    freshFor: 0,
  })

  // Loaded once every request that is made has an answer (or a failure), or has something to show.
  const ready = (call: { loading: boolean; data: unknown }, on: boolean) =>
    !on || !call.loading || call.data !== undefined
  const loaded =
    signedIn &&
    ready(projects, true) &&
    ready(users, canReadUsers) &&
    ready(roles, canReadRoles) &&
    ready(audit, canViewAudit) &&
    ready(unread, true)

  const live = useMemo<LiveOverviewState>(() => {
    if (!loaded) return { loaded: false }
    const next: LiveOverviewState = { loaded: true }
    if (projects.data) next.projects = projects.data
    if (users.data) {
      next.users = users.data.items
      next.userTotal = users.data.total
    }
    if (roles.data) next.roles = normalizeRolesResponse(roles.data)
    if (audit.data) {
      next.auditItems = audit.data.items
      next.auditTotal = audit.data.total
    }
    if (unread.data !== undefined) next.unreadCount = unread.data
    return next
  }, [loaded, projects.data, users.data, roles.data, audit.data, unread.data])

  const crmEnabled = useMemo(() => {
    return isModuleEnabled(session, 'crm')
  }, [session])

  const hrmsEnabled = useMemo(() => {
    return isModuleEnabled(session, 'hrms')
  }, [session])

  const projectManagementEnabled = useMemo(() => hasProjectManagementPermissions(perms), [perms])

  return {
    session,
    perms,
    canAdmin,
    canReadUsers,
    canReadRoles,
    canViewAudit,
    crmEnabled,
    hrmsEnabled,
    projectManagementEnabled,
    live,
  }
}
