import type { ProjectDetail } from '@shared/projects/projectsApi'

export type KpiTone = 'brand' | 'amber' | 'slate'
export type Kpi = {
  key: 'projects' | 'sites' | 'users' | 'roles' | 'alerts'
  label: string
  /** `—` while it is unknown (not loaded, or the role may not read it). */
  value: string
  /** A line of real context under the figure, when the data has one. */
  hint?: string
  /** Optional tooltip text shown via an `i` icon beside the label. */
  info?: string
  tone: KpiTone
}
export type ModuleStatusTag = 'Module on' | 'Module off'

export type ModuleCatalogEntry = {
  name: string
  desc: string
  implemented: boolean
  configurable?: boolean
  to?: string
  rolesTo?: string
}

export type ToolGroupId = 'organization' | 'access' | 'security' | 'notifications' | 'onboarding'

export type ToolDefinition = {
  name: string
  desc: string
  to: string
  group: ToolGroupId
  permissions?: readonly string[]
}

/** How the administration tools are grouped on the page, in display order. */
export const TOOL_GROUPS: readonly { id: ToolGroupId; label: string; blurb: string }[] = [
  { id: 'organization', label: 'Organization', blurb: 'Projects, branding and lead intake' },
  { id: 'access', label: 'Access', blurb: 'Who can sign in and what they can do' },
  { id: 'security', label: 'Security and audit', blurb: 'What changed, and who changed it' },
  { id: 'notifications', label: 'Notifications', blurb: 'Alerts and follow-ups' },
  { id: 'onboarding', label: 'Onboarding', blurb: 'Getting a project ready to run' },
]

export type AttentionTone = 'danger' | 'ink' | 'warning'
export type AttentionItem = {
  key: string
  label: string
  /** How many things need a look. */
  count: number
  tone: AttentionTone
  /** Where to go to deal with it; missing when this role has no page for it. */
  to?: string
}
export type ActivityEntry = {
  id: string
  at: string
  actor: string
  category: string
  action: string
  detail: string
}
export type ActivityBar = {
  dateKey: string
  label: string
  count: number
  height: number
}

export type OverviewUser = { id: string; status: string }
export type OverviewRole = { id: string; name: string; permissions: string[]; user_count?: number }
export type OverviewAuditEntry = {
  id: string
  created_at: string
  action: string
  /** The server sends these with every entry; they are optional here so older callers still fit. */
  actor_label?: string
  category?: string
  detail?: string
}

/** Full platform business module catalog with accurate live implemented status. */
export const MODULE_CATALOG: readonly ModuleCatalogEntry[] = [
  {
    name: 'CRM',
    desc: 'Leads, clients, quotations, site visits,\nfollow-ups',
    implemented: true,
    configurable: true,
    to: '/crm/dashboard',
    rolesTo: '/admin/site-configuration?group=crm',
  },
  {
    name: 'HRMS',
    desc: 'Attendance, labour contractors, payroll,\nleave, documents',
    implemented: true,
    configurable: true,
    to: '/hrms',
    rolesTo: '/admin/module-access?module=hrms',
  },
  {
    name: 'Project setup',
    desc: 'Sites, schedules, progress photos, snags,\ndaily reports',
    implemented: true,
    to: '/project-management',
  },
  {
    name: 'Procurement',
    desc: 'Material requests, RFQs, purchase orders,\nvendor ratings',
    implemented: true,
    to: '/procurement/overview',
  },
  {
    name: 'Store and inventory',
    desc: 'Goods received, issues, stock counts,\ntransfers',
    implemented: true,
    to: '/procurement/stock',
  },
  {
    name: 'Finance',
    desc: 'Bills, running bills, petty cash, budgets,\npayments',
    implemented: false,
  },
  {
    name: 'Dashboards and\nreports',
    desc: 'Role views, custom reports, Excel export,\ndaily digest',
    implemented: false,
  },
  {
    name: 'WhatsApp and AI',
    desc: 'Channels, templates, parsing review\nqueue, languages',
    implemented: false,
  },
  {
    name: 'Quality and safety',
    desc: 'Inspection checklists, incidents, toolbox\ntalks, permits, near misses',
    implemented: false,
  },
  {
    name: 'Documents and drawings',
    desc: 'Drawing versions, approvals, RFIs,\ncontracts',
    implemented: false,
  },
  {
    name: 'Equipment and\nmachinery',
    desc: 'Owned and rented machines, fuel logs,\nmaintenance, hours',
    implemented: false,
  },
  {
    name: 'Subcontractors',
    desc: 'Work orders, measurements, running bills,\nretention',
    implemented: false,
  },
  {
    name: 'Client billing',
    desc: 'Measurements, RA bills, client\ncertification, receivables',
    implemented: false,
  },
]

/** Module cards that open a real page. */
export const moduleRoutes: Record<string, string | undefined> = {
  CRM: '/crm/dashboard',
  HRMS: '/hrms',
  'Project setup': '/project-management',
}

/** Module cards with a real roles & permissions configuration route. */
export const moduleRoleRoutes: Record<string, string | undefined> = {
  CRM: '/admin/site-configuration?group=crm',
  HRMS: '/admin/module-access?module=hrms',
}

export const CONFIGURABLE_MODULES = new Set(['CRM', 'HRMS'] as const)

/** Real administrative and workspace tools backed by live routes. */
export const PLATFORM_TOOLS: readonly ToolDefinition[] = [
  {
    name: 'Projects & sites',
    desc: 'Add, edit, filter, and archive organization project sites',
    to: '/admin/projects',
    group: 'organization',
    permissions: ['roles:manage', 'users:manage', 'users:invite', 'audit:view'],
  },
  {
    name: 'Roles & permissions',
    desc: 'Configure CRM scopes, custom roles, and the HRMS permission path',
    to: '/admin/site-configuration',
    group: 'access',
    permissions: ['roles:manage'],
  },
  {
    name: 'Users & invitations',
    desc: 'Invite team members, change roles, and review active seats',
    to: '/admin/users',
    group: 'access',
    permissions: ['users:manage', 'users:invite'],
  },
  {
    name: 'Lead sources & keys',
    desc: 'Manage marketing intake keys and lead capture channels',
    to: '/admin/sources',
    group: 'organization',
    permissions: ['roles:manage', 'sales:sources', 'marketing:connect'],
  },
  {
    name: 'Organization branding',
    desc: 'Update the company logo displayed across the workspace header',
    to: '/admin/organization',
    group: 'organization',
    permissions: ['roles:manage'],
  },
  {
    name: 'Audit log',
    desc: 'Review security, role, user, and workspace change history',
    to: '/admin/audit-log',
    group: 'security',
    permissions: ['audit:view'],
  },
  {
    name: 'Notification centre',
    desc: 'View unread alerts, project updates, and clear notifications',
    to: '/notifications',
    group: 'notifications',
  },
  {
    name: 'Onboarding setup',
    desc: 'Project readiness checklist, structure, units, and bank setup',
    to: '/setup',
    group: 'onboarding',
  },
]

export const tools = PLATFORM_TOOLS.map((t) => [t.name, t.desc] as const)

export const toolRoutes: Record<string, string | undefined> = Object.fromEntries(
  PLATFORM_TOOLS.map((t) => [t.name, t.to]),
)

const CRM_PERMISSION_PREFIXES = [
  'dashboard:',
  'sales:',
  'marketing:',
  'inventory:',
  'finance:',
  'owners:',
  'partners:',
]

export function hasCrmPermissions(permissions: readonly string[]): boolean {
  return permissions.some(
    (p) => p === '*' || CRM_PERMISSION_PREFIXES.some((prefix) => p.startsWith(prefix)),
  )
}

/** Project management is open to the people who manage projects or inventory. */
export function hasProjectManagementPermissions(permissions: readonly string[]): boolean {
  return permissions.some((p) => p === '*' || p === 'roles:manage' || p === 'inventory:manage')
}

export function hasHrmsPermissions(permissions: readonly string[]): boolean {
  return permissions.some((p) => p === '*' || p.startsWith('hrms:'))
}

export function getModuleStatusTag(
  entry: ModuleCatalogEntry,
  crmEnabled: boolean,
): ModuleStatusTag {
  if (!entry.implemented) return 'Module off'
  return crmEnabled ? 'Module on' : 'Module off'
}

export function buildKpis(params: {
  projects?: readonly ProjectDetail[]
  users?: readonly OverviewUser[]
  roles?: readonly OverviewRole[]
  unreadCount?: number
}): readonly Kpi[] {
  const { projects, users, roles, unreadCount } = params
  const liveSites = projects?.filter((p) => p.status === 'active').length
  const planning = projects?.filter((p) => p.status === 'planning').length
  const activeUsers = users?.filter((u) => u.status === 'active').length
  const invited = users?.filter((u) => u.status === 'invited').length
  const assigned = roles?.reduce((sum, r) => sum + (r.user_count ?? 0), 0)
  const some = (n: number | undefined) => (n === undefined ? '—' : String(n))

  return [
    {
      key: 'projects',
      label: 'Projects',
      value: some(projects?.length),
      info: projects ? `${planning ?? 0} in planning` : 'Organization projects',
      tone: 'brand',
    },
    {
      key: 'sites',
      label: 'Live sites',
      value: some(liveSites),
      info: projects ? `of ${projects.length} project(s)` : 'Active projects on site',
      tone: 'brand',
    },
    {
      key: 'users',
      label: 'Active users',
      value: some(activeUsers),
      info: users
        ? invited
          ? `${invited} invited, not yet joined`
          : 'Active workspace members'
        : 'Workspace users',
      tone: 'slate',
    },
    {
      key: 'roles',
      label: 'Roles',
      value: some(roles?.length),
      info: roles ? `${assigned ?? 0} people assigned` : 'Configured access roles',
      tone: 'slate',
    },
    {
      key: 'alerts',
      label: 'Unread alerts',
      value: some(unreadCount),
      info:
        unreadCount === undefined
          ? 'Workspace notifications'
          : unreadCount > 0
            ? 'Waiting for you'
            : 'All caught up',
      tone: unreadCount ? 'amber' : 'slate',
    },
  ]
}

export function buildAttentionItems(params: {
  projects?: readonly ProjectDetail[]
  users?: readonly OverviewUser[]
  auditItems?: readonly OverviewAuditEntry[]
  unreadCount?: number
  /** Which pages this role can open, so a row never links somewhere it cannot go. */
  can?: { users?: boolean; audit?: boolean; projects?: boolean }
}): readonly AttentionItem[] {
  const { projects, users, auditItems, unreadCount, can = {} } = params
  const items: AttentionItem[] = []
  if (unreadCount !== undefined) {
    items.push({
      key: 'unread',
      label: 'Unread notifications',
      count: unreadCount,
      tone: unreadCount > 0 ? 'warning' : 'ink',
      to: '/notifications',
    })
  }
  if (users) {
    const invited = users.filter((u) => u.status === 'invited').length
    items.push({
      key: 'invites',
      label: 'Pending user invitations',
      count: invited,
      tone: invited > 0 ? 'warning' : 'ink',
      to: can.users ? '/admin/users' : undefined,
    })
  }
  if (projects) {
    const planning = projects.filter((p) => p.status === 'planning').length
    items.push({
      key: 'planning',
      label: 'Projects in planning',
      count: planning,
      tone: 'ink',
      to: can.projects ? '/admin/projects' : undefined,
    })
  }
  if (auditItems) {
    const failed = auditItems.filter((e) => e.action.toLowerCase().includes('fail')).length
    items.push({
      key: 'failed',
      label: 'Recent failed sign-ins',
      count: failed,
      tone: failed > 0 ? 'danger' : 'ink',
      to: can.audit ? '/admin/audit-log' : undefined,
    })
  }
  return items
}

/** The newest audit entries as a feed. The server already sends them newest first. */
export function buildActivityFeed(
  auditItems: readonly OverviewAuditEntry[] | undefined,
  limit = 6,
): ActivityEntry[] {
  return (auditItems ?? []).slice(0, limit).map((e) => ({
    id: e.id,
    at: e.created_at,
    actor: e.actor_label ?? 'Someone',
    category: e.category ?? '',
    action: e.action,
    detail: e.detail ?? '',
  }))
}

/** "Good morning" by the viewer's own clock. */
export function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

/** A catalogue name on one line ("Dashboards and\nreports" becomes "Dashboards and reports"). */
export const moduleLabel = (name: string): string => name.replaceAll('\n', ' ')

/** A catalogue description on one line. */
export const moduleBlurb = (desc: string): string => desc.replaceAll('\n', ' ')

/**
 * How much of the time between launch and possession has passed, 0 to 100. This is the calendar,
 * not construction progress: the server holds no completion figure for a project.
 */
export function timelineProgress(
  launch: string | null,
  possession: string | null,
  now = new Date(),
): number | undefined {
  if (!launch || !possession) return undefined
  const from = new Date(`${launch}T00:00:00`).getTime()
  const to = new Date(`${possession}T00:00:00`).getTime()
  if (Number.isNaN(from) || Number.isNaN(to) || to <= from) return undefined
  return Math.round(Math.min(1, Math.max(0, (now.getTime() - from) / (to - from))) * 100)
}

export function buildActivityBars(
  auditItems?: readonly OverviewAuditEntry[],
  now = new Date(),
): ActivityBar[] {
  const days: { dateKey: string; label: string; count: number }[] = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now)
    d.setDate(d.getDate() - offset)
    const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    const label = d.toLocaleDateString('en-US', { weekday: 'short' })
    days.push({ dateKey, label, count: 0 })
  }
  if (auditItems) {
    const byKey = new Map(days.map((d) => [d.dateKey, d]))
    for (const entry of auditItems) {
      const key = entry.created_at.slice(0, 10)
      const bucket = byKey.get(key)
      if (bucket) bucket.count += 1
    }
  }
  const max = Math.max(...days.map((d) => d.count), 0)
  return days.map((d) => ({
    ...d,
    height: max === 0 ? 6 : Math.max(6, Math.round((d.count / max) * 100)),
  }))
}
