import { useEffect, useMemo, useState } from 'react'
import { authedFetch } from '@shared/auth/authedFetch'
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

  const [live, setLive] = useState<LiveOverviewState>({ loaded: false })

  useEffect(() => {
    if (!session) return
    let cancelled = false
    async function load() {
      const [projectsRes, usersRes, rolesRes, auditRes, unreadRes] = await Promise.allSettled([
        loadAllProjects(),
        canReadUsers
          ? authedFetch<ApiPage<OverviewUser>>('/admin/users?limit=100')
          : Promise.resolve(null),
        canReadRoles
          ? authedFetch<OverviewRole[] | ApiPage<OverviewRole>>('/admin/roles')
          : Promise.resolve(null),
        canViewAudit
          ? authedFetch<ApiPage<OverviewAuditEntry>>('/admin/audit-log?limit=20')
          : Promise.resolve(null),
        getUnreadCount(project.id),
      ])
      if (cancelled) return

      const next: LiveOverviewState = { loaded: true }
      if (projectsRes.status === 'fulfilled') next.projects = projectsRes.value
      if (usersRes.status === 'fulfilled' && usersRes.value) {
        next.users = usersRes.value.items
        next.userTotal = usersRes.value.total
      }
      if (rolesRes.status === 'fulfilled' && rolesRes.value) {
        next.roles = normalizeRolesResponse(rolesRes.value)
      }
      if (auditRes.status === 'fulfilled' && auditRes.value) {
        next.auditItems = auditRes.value.items
        next.auditTotal = auditRes.value.total
      }
      if (unreadRes.status === 'fulfilled') next.unreadCount = unreadRes.value
      setLive(next)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [session, project.id, canReadUsers, canReadRoles, canViewAudit])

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
