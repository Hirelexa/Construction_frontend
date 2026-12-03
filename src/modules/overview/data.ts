import type { ProjectDetail } from '@shared/projects/projectsApi'

export type StatItem = readonly [label: string, value: string]
export type ModuleStatusTag = 'Module on' | 'Module off'

export type ModuleCatalogEntry = {
  name: string
  desc: string
  implemented: boolean
  configurable?: boolean
  to?: string
  rolesTo?: string
}

export type ToolDefinition = {
  name: string
  desc: string
  to: string
  permissions?: readonly string[]
}

export type AccessRow = readonly [name: string, detail: string, flags: readonly (0 | 1)[]]
export type AttentionItem = readonly [
  text: string,
  value: string,
  tone: 'danger' | 'ink' | 'warning',
]
export type ActivityBar = {
  dateKey: string
  label: string
  count: number
  height: number
}

export type OverviewUser = { id: string; status: string }
export type OverviewRole = { id: string; name: string; permissions: string[]; user_count?: number }
export type OverviewAuditEntry = { id: string; created_at: string; action: string }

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
    rolesTo: '/admin/site-configuration?group=hrms',
  },
  {
    name: 'Project management',
    desc: 'Sites, schedules, progress photos, snags,\ndaily reports',
    implemented: false,
  },
  {
    name: 'Procurement',
    desc: 'Material requests, RFQs, purchase orders,\nvendor ratings',
    implemented: false,
  },
  {
    name: 'Store and inventory',
    desc: 'Goods received, issues, stock counts,\ntransfers',
    implemented: false,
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
}

/** Module cards with a real roles & permissions configuration route. */
export const moduleRoleRoutes: Record<string, string | undefined> = {
  CRM: '/admin/site-configuration?group=crm',
  HRMS: '/admin/site-configuration?group=hrms',
}

export const CONFIGURABLE_MODULES = new Set(['CRM', 'HRMS'] as const)

/** Real administrative and workspace tools backed by live routes. */
export const PLATFORM_TOOLS: readonly ToolDefinition[] = [
  {
    name: 'Projects & sites',
    desc: 'Add, edit, filter, and archive organization project sites',
    to: '/admin/projects',
    permissions: ['roles:manage', 'users:manage', 'users:invite', 'audit:view'],
  },
  {
    name: 'Roles & permissions',
    desc: 'Configure CRM scopes, custom roles, and the HRMS permission path',
    to: '/admin/site-configuration',
    permissions: ['roles:manage'],
  },
  {
    name: 'Users & invitations',
    desc: 'Invite team members, change roles, and review active seats',
    to: '/admin/users',
    permissions: ['users:manage', 'users:invite'],
  },
  {
    name: 'Lead sources & keys',
    desc: 'Manage marketing intake keys and lead capture channels',
    to: '/admin/sources',
    permissions: ['roles:manage', 'sales:sources', 'marketing:connect'],
  },
  {
    name: 'Organization branding',
    desc: 'Update the company logo displayed across the workspace header',
    to: '/admin/organization',
    permissions: ['roles:manage'],
  },
  {
    name: 'Audit log',
    desc: 'Review security, role, user, and workspace change history',
    to: '/admin/audit-log',
    permissions: ['audit:view'],
  },
  {
    name: 'Notification centre',
    desc: 'View unread alerts, project updates, and clear notifications',
    to: '/notifications',
  },
  {
    name: 'Onboarding setup',
    desc: 'Project readiness checklist, structure, units, and bank setup',
    to: '/setup',
  },
]

export const tools = PLATFORM_TOOLS.map((t) => [t.name, t.desc] as const)

export const toolRoutes: Record<string, string | undefined> = Object.fromEntries(
  PLATFORM_TOOLS.map((t) => [t.name, t.to]),
)

const ACCESS_PREFIXES = [
  'dashboard:',
  'marketing:',
  'sales:',
  'inventory:',
  'finance:',
  'owners:',
  'partners:',
  'users:',
  'roles:',
  'audit:',
  'hrms:',
] as const

export const accessColumns = [
  'Dash',
  'Mktg',
  'Sales',
  'Inv',
  'Fin',
  'Own',
  'Partn',
  'Users',
  'Roles',
  'Audit',
  'HRMS',
] as const

export const accessColumnWidths = [48, 50, 50, 44, 42, 48, 52, 50, 50, 50, 54] as const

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

export function getModuleStatusNote(
  entry: ModuleCatalogEntry,
  tag: ModuleStatusTag,
  projects?: readonly ProjectDetail[],
): string {
  if (entry.name === 'CRM') {
    if (tag === 'Module off') return 'Module off · Not enabled for your role'
    if (projects) {
      const activeCount = projects.filter((p) => p.status === 'active').length
      return `${projects.length} project(s) · ${activeCount} live site(s)`
    }
    return 'Active workspace module'
  }
  if (entry.name === 'HRMS') {
    if (tag === 'Module off') return 'Module off · Not enabled for your role'
    if (projects) {
      return `${projects.length} site(s) available · Workforce module active`
    }
    return 'Active workspace module'
  }
  return 'Not enabled in this workspace'
}

export function buildLiveStats(params: {
  projects?: readonly ProjectDetail[]
  users?: readonly OverviewUser[]
  roles?: readonly OverviewRole[]
  unreadCount?: number
  auditTotal?: number
}): readonly StatItem[] {
  const { projects, users, roles, unreadCount, auditTotal } = params
  const liveSites = projects?.filter((p) => p.status === 'active').length
  const activeUsers = users?.filter((u) => u.status === 'active').length
  const activityValue =
    unreadCount !== undefined
      ? String(unreadCount)
      : auditTotal !== undefined
        ? String(auditTotal)
        : '—'
  const activityLabel =
    unreadCount !== undefined || auditTotal === undefined ? 'Unread alerts' : 'Audit events'

  return [
    ['Projects', projects ? String(projects.length) : '—'],
    ['Live sites', liveSites !== undefined ? String(liveSites) : '—'],
    ['Active users', activeUsers !== undefined ? String(activeUsers) : '—'],
    ['Roles', roles ? String(roles.length) : '—'],
    [activityLabel, activityValue],
  ]
}

function flagsForPermissions(permissions: readonly string[]): readonly (0 | 1)[] {
  return ACCESS_PREFIXES.map((prefix) =>
    permissions.includes('*') || permissions.some((p) => p.startsWith(prefix)) ? 1 : 0,
  )
}

export function buildAccessRows(params: {
  roles?: readonly OverviewRole[]
  organization?: string
  sessionPermissions?: readonly string[]
}): readonly AccessRow[] {
  const { roles, organization, sessionPermissions } = params
  if (roles && roles.length > 0) {
    return roles.map((role) => [
      role.name,
      `${role.user_count ?? 0} users`,
      flagsForPermissions(role.permissions),
    ])
  }
  if (sessionPermissions && organization) {
    return [[organization, 'Current role', flagsForPermissions(sessionPermissions)]]
  }
  return []
}

export function buildAttentionItems(params: {
  projects?: readonly ProjectDetail[]
  users?: readonly OverviewUser[]
  auditItems?: readonly OverviewAuditEntry[]
  unreadCount?: number
}): readonly AttentionItem[] {
  const { projects, users, auditItems, unreadCount } = params
  const items: AttentionItem[] = []
  if (unreadCount !== undefined) {
    items.push(['Unread notifications', String(unreadCount), unreadCount > 0 ? 'warning' : 'ink'])
  }
  if (users) {
    const invited = users.filter((u) => u.status === 'invited').length
    items.push(['Pending user invitations', String(invited), invited > 0 ? 'warning' : 'ink'])
  }
  if (projects) {
    const planning = projects.filter((p) => p.status === 'planning').length
    items.push(['Projects in planning', String(planning), 'ink'])
  }
  if (auditItems) {
    const failed = auditItems.filter((e) => e.action.toLowerCase().includes('fail')).length
    items.push(['Recent failed sign-ins', String(failed), failed > 0 ? 'danger' : 'ink'])
  }
  return items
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
