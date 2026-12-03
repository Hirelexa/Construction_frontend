import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, SearchField, SectionHeading, Text } from '@shared/components'
import type { BadgeTone } from '@shared/components'
import { setProject } from '@shared/project/project'
import type { ProjectStatus } from '@shared/projects/projectsApi'
import {
  buildAccessRows,
  buildActivityBars,
  buildAttentionItems,
  buildLiveStats,
  CONFIGURABLE_MODULES,
  getModuleStatusNote,
  getModuleStatusTag,
  MODULE_CATALOG,
  moduleRoleRoutes,
  moduleRoutes,
  PLATFORM_TOOLS,
} from './data'
import StatCard from './components/StatCard'
import ModuleCard from './components/ModuleCard'
import ToolCard from './components/ToolCard'
import ModuleAccessTable from './components/ModuleAccessTable'
import NeedsAttention from './components/NeedsAttention'
import MessagesChart from './components/MessagesChart'
import { useOverviewLive } from './useOverviewLive'

const matchesQuery = (q: string, ...fields: string[]) =>
  !q || fields.some((f) => f.toLowerCase().includes(q))

const PROJECT_STATUS_TONE: Record<ProjectStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  planning: { label: 'Planning', tone: 'info' },
  completed: { label: 'Completed', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'outline' },
}

export default function OverviewPage() {
  const navigate = useNavigate()
  const { session, perms, canAdmin, canReadUsers, canViewAudit, crmEnabled, hrmsEnabled, live } =
    useOverviewLive()
  const [query, setQuery] = useState('')

  const normalizedQuery = query.trim().toLowerCase()

  const filteredModules = useMemo(
    () => MODULE_CATALOG.filter((m) => matchesQuery(normalizedQuery, m.name, m.desc)),
    [normalizedQuery],
  )
  const filteredTools = useMemo(
    () =>
      PLATFORM_TOOLS.filter((tool) => {
        if (!matchesQuery(normalizedQuery, tool.name, tool.desc)) return false
        if (!tool.permissions || tool.permissions.length === 0) return true
        return !session || tool.permissions.some((p) => perms.includes(p))
      }),
    [normalizedQuery, session, perms],
  )

  const filteredProjects = useMemo(
    () =>
      (live.projects ?? []).filter(
        (p) =>
          p.status !== 'archived' && matchesQuery(normalizedQuery, p.name, p.code, p.city ?? ''),
      ),
    [live.projects, normalizedQuery],
  )

  const displayStats = useMemo(
    () =>
      buildLiveStats({
        projects: live.projects,
        users: live.users,
        roles: live.roles,
        unreadCount: live.unreadCount,
        auditTotal: live.auditTotal,
      }),
    [live],
  )

  const accessRows = useMemo(
    () =>
      buildAccessRows({
        roles: live.roles,
        organization: session?.organization,
        sessionPermissions: session?.permissions,
      }),
    [live.roles, session],
  )

  const attentionItems = useMemo(
    () =>
      buildAttentionItems({
        projects: live.projects,
        users: live.users,
        auditItems: live.auditItems,
        unreadCount: live.unreadCount,
      }),
    [live],
  )

  const activityBars = useMemo(() => buildActivityBars(live.auditItems), [live.auditItems])

  const subtitle = session
    ? live.loaded
      ? `${session.organization} · Live workspace overview`
      : `${session.organization} · Loading live data…`
    : 'Sign in to view live workspace metrics'

  const statRoutes: Record<string, string | undefined> = {
    Projects: canAdmin ? '/admin/projects' : crmEnabled ? '/crm/dashboard' : undefined,
    'Live sites': canAdmin
      ? '/admin/projects?status=active'
      : crmEnabled
        ? '/crm/dashboard'
        : undefined,
    'Active users': canReadUsers ? '/admin/users' : undefined,
    Roles: perms.includes('roles:manage') ? '/admin/site-configuration' : undefined,
    'Unread alerts': session ? '/notifications' : undefined,
    'Audit events': canViewAudit ? '/admin/audit-log' : undefined,
  }

  return (
    <>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Text as="h1" variant="title">
            Control center
          </Text>
          <Text variant="body" tone="muted" className="mt-[1px]">
            {subtitle}
          </Text>
        </div>
        <div className="mt-[3px] flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
          <SearchField
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onClear={() => setQuery('')}
            placeholder="Search modules, projects, tools"
            aria-label="Search modules and tools"
          />
          <Button
            variant="primary"
            size="xl"
            className="w-full sm:w-auto"
            onClick={() => navigate(canAdmin ? '/admin/projects' : '/setup')}
          >
            {canAdmin ? 'Manage projects' : 'Workspace setup'}
          </Button>
        </div>
      </header>

      <section className="mt-6 grid grid-cols-2 gap-grid sm:grid-cols-3 xl:grid-cols-5">
        {displayStats.map(([label, value]) => (
          <StatCard key={label} label={label} value={value} to={statRoutes[label]} />
        ))}
      </section>

      <SectionHeading>Business modules</SectionHeading>
      {filteredModules.length > 0 ? (
        <section className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredModules.map((entry) => {
            const tag = getModuleStatusTag(entry, entry.name === 'HRMS' ? hrmsEnabled : crmEnabled)
            const note = getModuleStatusNote(entry, tag, live.projects)
            const isConfigurable = CONFIGURABLE_MODULES.has(entry.name as 'CRM' | 'HRMS')
            const roleTo = moduleRoleRoutes[entry.name]
            return (
              <ModuleCard
                key={entry.name}
                name={entry.name}
                tag={tag}
                desc={entry.desc}
                companyLabel={note}
                to={moduleRoutes[entry.name]}
                configureDisabled={!isConfigurable}
                rolesDisabled={!roleTo}
                onConfigure={
                  isConfigurable
                    ? () => navigate(`/overview/configure/${entry.name.toLowerCase()}`)
                    : undefined
                }
                onRoles={roleTo ? () => navigate(roleTo) : undefined}
              />
            )
          })}
        </section>
      ) : (
        <Card>
          <Text variant="body" tone="muted">
            No business modules match &ldquo;{query.trim()}&rdquo;.
          </Text>
        </Card>
      )}

      {live.projects && (
        <>
          <div className="mt-[28px] mb-[10px] flex items-center justify-between gap-2">
            <SectionHeading className="mt-0 mb-0">Workspace projects</SectionHeading>
            {canAdmin && (
              <Link
                to="/admin/projects"
                className="text-caption font-medium text-brand hover:underline"
              >
                All projects
              </Link>
            )}
          </div>
          {filteredProjects.length > 0 ? (
            <section className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredProjects.map((p) => {
                const badge = PROJECT_STATUS_TONE[p.status]
                return (
                  <Card key={p.id} className="flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Text as="h3" variant="cardTitle" className="truncate">
                          {p.name}
                        </Text>
                        <Text variant="caption" tone="muted">
                          {p.city ? `${p.code} · ${p.city}` : p.code}
                        </Text>
                      </div>
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {crmEnabled && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            setProject(p.id)
                            navigate('/crm/dashboard')
                          }}
                        >
                          Open CRM
                        </Button>
                      )}
                      {canAdmin && (
                        <Link
                          to={`/admin/projects?status=${p.status === 'active' ? 'active' : 'all'}`}
                        >
                          <Button size="sm">Manage</Button>
                        </Link>
                      )}
                    </div>
                  </Card>
                )
              })}
            </section>
          ) : (
            <Card>
              <Text variant="body" tone="muted">
                {normalizedQuery
                  ? `No projects match “${query.trim()}”.`
                  : 'No active or planning projects yet.'}
              </Text>
            </Card>
          )}
        </>
      )}

      <SectionHeading className="mt-[28px]">Platform tools</SectionHeading>
      {filteredTools.length > 0 ? (
        <section className="grid grid-cols-1 gap-grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredTools.map((tool) => (
            <ToolCard key={tool.name} name={tool.name} desc={tool.desc} to={tool.to} />
          ))}
        </section>
      ) : (
        <Card>
          <Text variant="body" tone="muted">
            No platform tools match &ldquo;{query.trim()}&rdquo;.
          </Text>
        </Card>
      )}

      <section className="mt-grid grid min-w-0 grid-cols-1 items-start gap-grid xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <ModuleAccessTable
          rows={accessRows}
          heading={
            session?.organization
              ? `Module access · ${session.organization}`
              : 'Module access by role'
          }
          firstColumnLabel={live.roles && live.roles.length > 0 ? 'Role' : 'Workspace'}
          secondColumnLabel={live.roles && live.roles.length > 0 ? 'Members' : 'Scope'}
          canEditRoles={perms.includes('roles:manage')}
        />
        <div className="flex flex-col gap-grid">
          <NeedsAttention items={attentionItems} />
          <MessagesChart bars={activityBars} hasData={live.auditItems !== undefined} />
        </div>
      </section>
    </>
  )
}
