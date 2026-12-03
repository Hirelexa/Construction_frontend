import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Building2,
  ChevronDown,
  KeyRound,
  ListChecks,
  Plus,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react'
import { Button, Card, Text, useToast } from '@shared/components'
import { hrmsItems, railItems } from '@shared/layout/navigation'
import { setProject } from '@shared/project/project'
import {
  buildActivityBars,
  buildActivityFeed,
  buildAttentionItems,
  buildKpis,
  CONFIGURABLE_MODULES,
  getModuleStatusTag,
  MODULE_CATALOG,
  moduleBlurb,
  moduleLabel,
  moduleRoleRoutes,
  moduleRoutes,
  PLATFORM_TOOLS,
} from './data'
import StatCard from './components/StatCard'
import ModuleCard from './components/ModuleCard'
import ModuleCarousel from './components/ModuleCarousel'
import OverviewSearch, { type SearchItem } from './components/OverviewSearch'
import ProjectCard from './components/ProjectCard'
import AdminGovernance from './components/AdminGovernance'
import NeedsAttention from './components/NeedsAttention'
import QuickActions, { type QuickAction } from './components/QuickActions'
import RecentActivity from './components/RecentActivity'
import MessagesChart from './components/MessagesChart'
import Section from './components/Section'
import Skeleton from './components/Skeleton'
import WelcomeHeader from './components/WelcomeHeader'
import { moduleIcon } from './moduleIcons'
import { PAGE_INFO } from './pageIndex'
import { toolIcon } from './toolIcons'
import { useOverviewLive } from './useOverviewLive'

/** How many projects show before "show all". */
const PROJECTS_SHOWN = 8
const PROJECT_ORDER = { active: 0, planning: 1, completed: 2, archived: 3 } as const

export default function OverviewPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { session, perms, canAdmin, canReadUsers, canViewAudit, crmEnabled, hrmsEnabled, live } =
    useOverviewLive()
  const [allProjects, setAllProjects] = useState(false)

  const loading = Boolean(session) && !live.loaded

  // Every module with where it stands for this person.
  const modules = useMemo(
    () =>
      MODULE_CATALOG.map((entry) => {
        const tag = getModuleStatusTag(entry, entry.name === 'HRMS' ? hrmsEnabled : crmEnabled)
        // A module that is not built yet is shown as on for everyone signed in; it says "Still
        // developing" when used. A built one is on only if this role has it.
        return {
          entry,
          developing: !entry.implemented,
          on: entry.implemented ? tag === 'Module on' : Boolean(session),
        }
      }),
    [crmEnabled, hrmsEnabled, session],
  )

  // The tools this role may use; someone not signed in sees them all.
  const tools = useMemo(
    () =>
      PLATFORM_TOOLS.filter((tool) => {
        if (!tool.permissions || tool.permissions.length === 0) return true
        return !session || tool.permissions.some((p) => perms.includes(p))
      }),
    [session, perms],
  )

  const projects = useMemo(
    () =>
      (live.projects ?? [])
        .filter((p) => p.status !== 'archived')
        .sort((a, b) => PROJECT_ORDER[a.status] - PROJECT_ORDER[b.status]),
    [live.projects],
  )
  const shownProjects = allProjects ? projects : projects.slice(0, PROJECTS_SHOWN)

  const openProject = (id: string) => {
    setProject(id)
    navigate('/crm/dashboard')
  }

  // What the search can find, and what choosing each result does.
  const searchItems = useMemo<SearchItem[]>(() => {
    const items: SearchItem[] = []
    for (const { entry, on, developing } of modules) {
      const label = moduleLabel(entry.name)
      const route = moduleRoutes[entry.name]
      items.push({
        id: `module:${entry.name}`,
        group: 'Modules',
        title: label,
        subtitle: moduleBlurb(entry.desc),
        icon: moduleIcon(entry.name),
        tag: developing
          ? { label: 'Not developed', tone: 'warning' }
          : on
            ? { label: 'Module on', tone: 'success' }
            : { label: 'Module off', tone: 'neutral' },
        run: () => {
          if (developing) toast(`${label} is still developing`)
          else if (on && route) navigate(route)
          else toast(`${label} is not switched on for your role`)
        },
      })
    }
    // The pages inside CRM and HRMS, from the same lists that build their top bars, so a role is
    // only offered a page it would see there. Attendance is open to anyone who is signed in.
    const pageSets = [
      { module: 'CRM', open: crmEnabled, items: railItems },
      { module: 'HRMS', open: Boolean(session), items: hrmsItems },
    ]
    for (const { module, open, items: navItems } of pageSets) {
      if (!open) continue
      for (const nav of navItems) {
        if (nav.permission && !perms.includes(nav.permission)) continue
        const info = PAGE_INFO[nav.id]
        items.push({
          id: `page:${nav.id}`,
          group: 'Pages',
          title: nav.label,
          subtitle: info ? `${module} · ${info.summary}` : module,
          keywords: [module, ...(info?.keywords ?? [])],
          icon: nav.icon,
          tag: { label: module, tone: 'outline' },
          run: () => navigate(nav.to),
        })
      }
    }
    const statusLabel = { active: 'Active', planning: 'Planning', completed: 'Completed' } as const
    const statusTone = { active: 'success', planning: 'info', completed: 'neutral' } as const
    for (const p of projects) {
      items.push({
        id: `project:${p.id}`,
        group: 'Projects',
        title: p.name,
        subtitle: p.city ? `${p.code} · ${p.city}` : p.code,
        keywords: [p.code, p.city ?? '', p.address ?? ''],
        icon: Building2,
        tag: {
          label: statusLabel[p.status as keyof typeof statusLabel] ?? p.status,
          tone: statusTone[p.status as keyof typeof statusTone] ?? 'neutral',
        },
        run: () => {
          if (crmEnabled) {
            setProject(p.id)
            navigate('/crm/dashboard')
          } else if (canAdmin) navigate('/admin/projects')
          else toast('There is no page for this project with your role')
        },
      })
    }
    for (const t of tools) {
      items.push({
        id: `tool:${t.name}`,
        group: 'Administration',
        title: t.name,
        subtitle: t.desc,
        icon: toolIcon(t.name),
        run: () => navigate(t.to),
      })
    }
    return items
  }, [modules, projects, tools, crmEnabled, canAdmin, perms, session, navigate, toast])

  const kpis = useMemo(
    () =>
      buildKpis({
        projects: live.projects,
        users: live.users,
        roles: live.roles,
        unreadCount: live.unreadCount,
      }),
    [live],
  )

  const attentionItems = useMemo(
    () =>
      buildAttentionItems({
        projects: live.projects,
        users: live.users,
        auditItems: live.auditItems,
        unreadCount: live.unreadCount,
        can: { users: canReadUsers, audit: canViewAudit, projects: canAdmin },
      }),
    [live, canReadUsers, canViewAudit, canAdmin],
  )

  const activityBars = useMemo(() => buildActivityBars(live.auditItems), [live.auditItems])
  const feed = useMemo(() => buildActivityFeed(live.auditItems), [live.auditItems])

  const kpiRoutes: Record<string, string | undefined> = {
    projects: canAdmin ? '/admin/projects' : crmEnabled ? '/crm/dashboard' : undefined,
    sites: canAdmin ? '/admin/projects?status=active' : crmEnabled ? '/crm/dashboard' : undefined,
    users: canReadUsers ? '/admin/users' : undefined,
    roles: perms.includes('roles:manage') ? '/admin/site-configuration' : undefined,
    alerts: session ? '/notifications' : undefined,
  }

  // Only what this role may do; every one of these goes to a page that already exists.
  const quickActions: QuickAction[] = []
  if (perms.includes('roles:manage')) {
    quickActions.push({
      label: 'Create project',
      hint: 'Add a site to the workspace',
      to: '/admin/projects',
      icon: Plus,
    })
  }
  if (canReadUsers) {
    quickActions.push({
      label: 'Invite team member',
      hint: 'Send an invitation and pick a role',
      to: '/admin/users',
      icon: UserPlus,
    })
  }
  if (perms.includes('roles:manage')) {
    quickActions.push({
      label: 'Manage roles',
      hint: 'Change what each role can do',
      to: '/admin/site-configuration',
      icon: KeyRound,
    })
  }
  const firstConfigurable = modules.find(
    (m) => m.on && CONFIGURABLE_MODULES.has(m.entry.name as 'CRM' | 'HRMS'),
  )
  if (canAdmin && firstConfigurable) {
    quickActions.push({
      label: 'Configure modules',
      hint: 'Set up the business modules that are on',
      to: `/overview/configure/${firstConfigurable.entry.name.toLowerCase()}`,
      icon: SlidersHorizontal,
    })
  }
  if (session) {
    quickActions.push({
      label: 'Workspace setup',
      hint: 'Project readiness checklist',
      to: '/setup',
      icon: ListChecks,
    })
  }

  return (
    <div className="flex flex-col gap-8">
      <WelcomeHeader name={session?.name}>
        <OverviewSearch items={searchItems} />
        <Button
          variant="primary"
          size="xl"
          className="w-full sm:w-auto"
          onClick={() => navigate(canAdmin ? '/admin/projects' : '/setup')}
        >
          {canAdmin ? 'Manage projects' : 'Workspace setup'}
        </Button>
      </WelcomeHeader>

      <section
        aria-label="Organization overview"
        className="grid grid-cols-2 gap-grid sm:grid-cols-3 xl:grid-cols-6"
      >
        {kpis.map((kpi) => (
          <StatCard key={kpi.key} kpi={kpi} to={kpiRoutes[kpi.key]} loading={loading} />
        ))}
      </section>

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-8 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <Section
          title="Business modules"
          description="Move along with the arrows. Point at one that is still being built to see its status."
          className="min-w-0"
        >
          <ModuleCarousel>
            {modules.map(({ entry, on, developing }) => {
              const roleTo = moduleRoleRoutes[entry.name]
              const configurable = CONFIGURABLE_MODULES.has(entry.name as 'CRM' | 'HRMS')
              return (
                <ModuleCard
                  key={entry.name}
                  name={entry.name}
                  desc={entry.desc}
                  to={on ? moduleRoutes[entry.name] : undefined}
                  off={!on}
                  developing={developing && on}
                  onDeveloping={() => toast(`${moduleLabel(entry.name)} is still developing`)}
                  onConfigure={
                    on && configurable
                      ? () => navigate(`/overview/configure/${entry.name.toLowerCase()}`)
                      : undefined
                  }
                  onRoles={on && roleTo ? () => navigate(roleTo) : undefined}
                />
              )
            })}
          </ModuleCarousel>
        </Section>

        <Section
          title="Needs attention"
          description="Things waiting for you, each one a link to where to deal with it."
          className="min-w-0"
        >
          <NeedsAttention items={attentionItems} />
        </Section>
      </div>

      {(loading || live.projects) && (
        <Section
          title="Workspace projects"
          description={
            live.projects ? `${projects.length} active, planning or completed` : undefined
          }
          action={canAdmin ? { label: 'View all projects', to: '/admin/projects' } : undefined}
        >
          {loading ? (
            <div className="grid grid-cols-1 gap-grid sm:grid-cols-2 xl:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-[200px] rounded-card" />
              ))}
            </div>
          ) : projects.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-grid sm:grid-cols-2 xl:grid-cols-4">
                {shownProjects.map((p) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    onOpenCrm={crmEnabled ? () => openProject(p.id) : undefined}
                    manageTo={
                      canAdmin
                        ? `/admin/projects?status=${p.status === 'active' ? 'active' : 'all'}`
                        : undefined
                    }
                  />
                ))}
              </div>
              {!allProjects && projects.length > PROJECTS_SHOWN && (
                <div className="mt-3 flex justify-center">
                  <Button onClick={() => setAllProjects(true)}>
                    Show all {projects.length} projects
                    <ChevronDown size={14} className="ml-1" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </>
          ) : (
            <Card>
              <Text variant="body" tone="muted">
                No active or planning projects yet.
              </Text>
            </Card>
          )}
        </Section>
      )}
      {live.loaded && !live.projects && (
        <Section title="Workspace projects">
          <Card>
            <Text variant="body" tone="danger">
              Projects could not be loaded. Refresh the page to try again.
            </Text>
          </Card>
        </Section>
      )}

      <section
        aria-label="At a glance"
        className="grid min-w-0 grid-cols-1 items-stretch gap-grid lg:grid-cols-2 xl:grid-cols-3"
      >
        <QuickActions actions={quickActions} />
        <RecentActivity
          entries={feed}
          allowed={canViewAudit}
          loading={loading}
          logTo={canViewAudit ? '/admin/audit-log' : undefined}
        />
        <MessagesChart bars={activityBars} hasData={live.auditItems !== undefined} />
      </section>

      <Section
        title="Administration and governance"
        description="Organization settings, access, security and onboarding."
      >
        <AdminGovernance tools={tools} />
      </Section>
    </div>
  )
}
