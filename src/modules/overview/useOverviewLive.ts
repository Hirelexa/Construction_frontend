import { useEffect, useMemo, useState } from 'react'
import { authedFetch } from '@shared/auth/authedFetch'
import { useSession } from '@shared/auth/session'
import { MODULE_LABEL } from '@shared/auth/modules'
import { ADMIN_PERMISSIONS, canAdminister } from '@shared/auth/useCan'
import { getUnreadCount } from '@shared/notifications/notificationsApi'
import { useProject } from '@shared/project/project'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import {
  hasCrmPermissions,
  hasHrmsPermissions,
  type OverviewAuditEntry,
  type OverviewUser,
} from './data'

type ApiPage<T> = { items: T[]; total: number }

export type LiveOverviewState = {
  loaded: boolean
  projects?: ProjectDetail[]
  users?: OverviewUser[]
  userTotal?: number
  auditItems?: OverviewAuditEntry[]
  auditTotal?: number
  unreadCount?: number
}

export function useOverviewLive() {
  const session = useSession()
  const project = useProject()
  // An org admin can use every administration tool, whatever their module roles hold.
  const perms = useMemo(
    () => [...(session?.permissions ?? []), ...(session?.isOrgAdmin ? ADMIN_PERMISSIONS : [])],
    [session?.permissions, session?.isOrgAdmin],
  )
  const canAdmin = canAdminister(session)
  const canReadUsers = perms.includes('users:manage') || perms.includes('users:invite')
  const canViewAudit = perms.includes('audit:view')
  /** Labels of the modules enabled for the company (unknown on an older server). */
  const enabledLabels = useMemo(
    () => session?.enabledModules?.map((m) => MODULE_LABEL[m]),
    [session?.enabledModules],
  )

  const [live, setLive] = useState<LiveOverviewState>({ loaded: false })

  useEffect(() => {
    if (!session) return
    let cancelled = false
    async function load() {
      const [projectsRes, usersRes, auditRes, unreadRes] = await Promise.allSettled([
        loadAllProjects(),
        canReadUsers
          ? authedFetch<ApiPage<OverviewUser>>('/admin/users?limit=100')
          : Promise.resolve(null),
        canViewAudit
          ? authedFetch<ApiPage<OverviewAuditEntry>>('/admin/audit-log?limit=100')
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
  }, [session, project.id, canReadUsers, canViewAudit])

  // A module is on for this person when it is enabled for the company and they hold a role in it. An older
  // server sends no module list: then it is on when they hold any of its permissions.
  const crmEnabled = session?.modules
    ? session.modules.includes('crm')
    : Boolean(session) && hasCrmPermissions(perms)
  const hrmsEnabled = session?.modules
    ? session.modules.includes('hrms')
    : Boolean(session) && hasHrmsPermissions(perms)

  return {
    session,
    perms,
    canAdmin,
    canReadUsers,
    canViewAudit,
    enabledLabels,
    crmEnabled,
    hrmsEnabled,
    live,
  }
}
