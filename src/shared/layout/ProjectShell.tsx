import { useEffect, useState, type PropsWithChildren } from 'react'
import {
  ChevronDown,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Users,
  Building2,
  FolderKanban,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { isModuleEnabled, onAccessReloaded, reloadAccess } from '../auth/access'
import { useSession, type ModuleId } from '../auth/session'
import { hasPermission } from '../auth/useCan'
import { MenuItem, Popover } from '../components'
import { setProject, useProject, useProjects, useProjectsLoaded } from '../project/project'
import { refreshProjects } from '../project/refreshProjects'
import { cn } from '../utils/cn'
import { CRM_PORTAL_SECTIONS, crmLandingFor, crmPortalFor } from '@modules/crm/portals/portalFor'
import {
  hrmsLandingFor,
  PORTAL_ONLY,
  PORTAL_SECTIONS,
  portalFor,
} from '@modules/hrms/portals/portalFor'
import CompanyMark from '../branding/CompanyMark'
import {
  contractorPortalItems,
  hrmsItems,
  projectManagementItems,
  railItems,
  sitePortalItems,
} from './navigation'
import Notifications from './Notifications'
import SearchDialog from './SearchDialog'
import SideNav from './SideNav'
import { useSetupDots } from './useSetupDots'
import ThemeToggle from './ThemeToggle'
import UserMenu from './UserMenu'

/** Loads the organization's projects once, so the switcher lists what exists on the server. */
function useLoadProjects(): void {
  useEffect(() => {
    const load = () => void refreshProjects().catch(() => undefined)
    load()
    // A refused request may mean a project (or module) was taken away: list what is still open.
    return onAccessReloaded(load)
  }, [])
}

/**
 * Page frame for every module: a left sidebar with the module's sections and a top bar with search, the project
 * switcher, notifications and the account menu. On phones the sidebar opens as a drawer.
 */
export default function ProjectShell({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const inCrm = pathname.startsWith('/crm')
  // The page a site's QR code opens is a single button, so it gets no section bar.
  const inHrms = pathname.startsWith('/hrms') && !pathname.startsWith('/hrms/scan')
  const inProjectManagement = pathname.startsWith('/project-management')
  const project = useProject()
  const projects = useProjects()
  // Nothing to name yet: the server's list has not arrived and no project was remembered.
  const pending = !useProjectsLoaded() && !project.id
  useLoadProjects()
  const [searchOpen, setSearchOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('sidebar.collapsed') === '1'
    } catch {
      return false
    }
  })
  const toggleCollapsed = () =>
    setCollapsed((prev) => {
      const next = !prev
      try {
        window.localStorage.setItem('sidebar.collapsed', next ? '1' : '0')
      } catch {
        /* ignore storage errors */
      }
      return next
    })
  const session = useSession()
  const allowed = (i: { permission?: string; anyPermission?: readonly string[] }) =>
    (!i.permission || hasPermission(session, i.permission)) &&
    (!i.anyPermission || i.anyPermission.some((p) => hasPermission(session, p)))
  // A person's modules decide which module links they see; a session without the list (an old
  // one) keeps the permission-only behavior.
  const hasModule = (module: ModuleId) =>
    !Array.isArray(session?.modules) || isModuleEnabled(session, module)
  const portal = portalFor(session)
  const crmPortal = crmPortalFor(session)
  const portalSections = inHrms
    ? PORTAL_SECTIONS[portal]
    : inCrm
      ? CRM_PORTAL_SECTIONS[crmPortal]
      : null
  const setupDots = useSetupDots(inProjectManagement, hasPermission(session, 'roles:manage'))
  const rail =
    inHrms && portal === 'site'
      ? sitePortalItems
      : inHrms && portal === 'contractor'
        ? contractorPortalItems
        : (inHrms ? hrmsItems : inProjectManagement ? projectManagementItems : railItems)
            .filter(allowed)
            .filter((i) => !portalSections || portalSections.includes(i.id))
            .filter(
              (i) => !inHrms || PORTAL_ONLY[i.id] === undefined || PORTAL_ONLY[i.id] === portal,
            )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    const syncAccess = () => {
      if (document.visibilityState === 'visible') void reloadAccess()
    }
    const onFocus = () => void reloadAccess()
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', syncAccess)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', syncAccess)
    }
  }, [])

  const isHrmsPortalOnly = portal === 'site' || portal === 'employee' || portal === 'contractor'
  const isCrmPortalOnly = !inHrms && crmPortal !== 'admin'
  const isPortalOnly = isHrmsPortalOnly || isCrmPortalOnly
  const portalHome = inCrm ? crmLandingFor(session) : hrmsLandingFor(session)
  const modules = [
    ...(!isPortalOnly
      ? [
          {
            to: '/overview',
            match: '/overview',
            label: 'Control center',
            icon: LayoutDashboard,
            on: !inCrm && !inHrms && !inProjectManagement,
          },
        ]
      : []),
    ...((railItems.some(allowed) || crmPortal === 'partner') && hasModule('crm')
      ? [{ to: crmLandingFor(session), match: '/crm', label: 'CRM', icon: Building2, on: inCrm }]
      : []),
    ...(!isPortalOnly && allowed({ anyPermission: ['roles:manage', 'inventory:manage'] })
      ? [
          {
            to: '/project-management',
            match: '/project-management',
            label: 'Project management',
            icon: FolderKanban,
            on: inProjectManagement,
          },
        ]
      : []),
    ...(hrmsItems.some(allowed) && hasModule('hrms')
      ? [{ to: '/hrms', match: '/hrms', label: 'HRMS', icon: Users, on: inHrms }]
      : []),
  ]
  const showRail =
    (inCrm && crmPortal !== 'partner') || (inHrms && portal !== 'employee') || inProjectManagement
  const closeMenu = () => setMenuOpen(false)

  return (
    <div className="relative min-h-screen bg-canvas font-sans lg:flex">
      {menuOpen && (
        <div
          aria-hidden="true"
          onClick={closeMenu}
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
        />
      )}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[248px] shrink-0 flex-col border-r border-line bg-gradient-to-b from-surface via-surface to-pale transition-[transform,width] duration-200 lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:translate-x-0',
          collapsed ? 'lg:w-[72px]' : 'lg:w-[236px]',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div
          className={cn(
            'flex h-[64px] shrink-0 items-center justify-between gap-2 px-5',
            collapsed && 'lg:justify-center lg:px-2',
          )}
        >
          <div className={cn('min-w-0', collapsed && 'lg:hidden')}>
            <CompanyMark to={isPortalOnly ? portalHome : '/overview'} />
          </div>
          <button
            type="button"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={toggleCollapsed}
            className="hidden h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-control text-foreground-muted hover:bg-hover hover:text-foreground-ink lg:flex"
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
          <button
            type="button"
            aria-label="Hide navigation"
            onClick={closeMenu}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-foreground-muted hover:bg-hover lg:hidden"
          >
            <X size={18} />
          </button>
        </div>
        {showRail ? (
          <SideNav
            items={rail}
            pathname={pathname}
            label={
              inHrms
                ? 'HRMS navigation'
                : inProjectManagement
                  ? 'Project management navigation'
                  : 'Main navigation'
            }
            collapsed={collapsed}
            heading={
              inProjectManagement ? { before: 'area', text: 'Design & engineering' } : undefined
            }
            dots={inProjectManagement ? setupDots : undefined}
            onNavigate={closeMenu}
          />
        ) : (
          // Outside CRM and HRMS the sidebar lists the modules themselves, so it is never empty.
          <SideNav
            items={modules.map((m) => ({
              id: m.to,
              label: m.label,
              to: m.to,
              match: m.match,
              icon: m.icon,
            }))}
            pathname={pathname}
            label="Workspace navigation"
            collapsed={collapsed}
            onNavigate={closeMenu}
          />
        )}
        {showRail && (!isPortalOnly || modules.length > 1) && (
          <nav aria-label="Workspace" className="shrink-0 border-t border-line px-3 py-3">
            <div
              className={cn(
                'px-3 pb-1 text-eyebrow tracking-[0.09em] text-foreground-off uppercase',
                collapsed && 'lg:hidden',
              )}
            >
              Workspace
            </div>
            <ul className="flex flex-col gap-[2px]">
              {modules.map((m) => (
                <li key={m.to}>
                  <Link
                    to={m.to}
                    onClick={closeMenu}
                    aria-current={m.on ? 'location' : undefined}
                    aria-label={m.label}
                    title={m.label}
                    className={cn(
                      'flex items-center gap-3 rounded-control px-3 py-[8px] text-nav font-medium transition-colors',
                      collapsed && 'lg:justify-center lg:px-2',
                      m.on
                        ? 'bg-pale text-brand'
                        : 'text-foreground-body hover:bg-hover hover:text-foreground-ink',
                    )}
                  >
                    <m.icon size={17} strokeWidth={1.9} aria-hidden="true" className="shrink-0" />
                    <span className={cn(collapsed && 'lg:hidden')}>{m.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </aside>

      <div className="relative isolate min-w-0 flex-1">
        <div
          aria-hidden="true"
          className="page-wash pointer-events-none absolute inset-x-0 top-0 -z-10 h-[420px]"
        />
        <header className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur-xl">
          <div className="flex h-[64px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              aria-label="Show navigation"
              onClick={() => setMenuOpen(true)}
              className="flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-control text-foreground-body ring-1 ring-line hover:bg-hover lg:hidden"
            >
              <Menu size={18} />
            </button>
            {(inCrm || inProjectManagement) && (
              <Popover
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    aria-label="Project switcher"
                    onClick={toggle}
                    className="flex min-w-0 cursor-pointer items-center gap-2 rounded-control bg-surface py-1 pr-3 pl-1 text-left ring-1 ring-line transition-colors hover:bg-hover"
                  >
                    {pending ? (
                      // The list is on its way and this browser has no project to show yet: a
                      // placeholder of the same size, never a misleading "No project".
                      <>
                        <span className="h-[28px] w-[28px] animate-pulse rounded-[6px] bg-line" />
                        <span className="hidden sm:block">
                          <span className="block h-[12px] w-[88px] animate-pulse rounded bg-line" />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[6px] bg-brand text-tag text-white">
                          {project.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="hidden min-w-0 sm:block">
                          <span className="block truncate text-subheading leading-[16px]">
                            {project.name}
                          </span>
                          <span className="hidden truncate text-tag font-normal text-foreground-muted xl:block">
                            {project.subtitle}
                          </span>
                        </span>
                      </>
                    )}
                    <ChevronDown size={14} className="shrink-0 text-foreground-muted" />
                  </button>
                )}
              >
                {(close) =>
                  projects.map((p) => (
                    <MenuItem key={p.id} onClick={() => (close(), setProject(p.id))}>
                      <span className="block">
                        <span className="block text-body text-foreground-ink">{p.name}</span>
                        <span className="block text-caption text-foreground-muted">
                          {p.subtitle}
                        </span>
                      </span>
                    </MenuItem>
                  ))
                }
              </Popover>
            )}

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search or jump to"
              title="Search (Ctrl K)"
              className="ml-auto flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-control bg-canvas text-left text-desc text-foreground-off ring-1 ring-line transition-colors hover:ring-brand/40 md:mx-auto md:ml-auto md:h-[40px] md:w-full md:max-w-[460px] md:justify-start md:px-3"
            >
              <Search size={16} className="shrink-0" />
              <span className="hidden min-w-0 flex-1 truncate md:block">
                Search projects, leads, documents...
              </span>
              <kbd className="hidden rounded-[5px] bg-surface px-[6px] py-[1px] text-tag font-medium text-foreground-muted ring-1 ring-line md:block">
                Ctrl K
              </kbd>
            </button>

            <div className="flex items-center justify-end gap-2">
              <ThemeToggle />
              <Notifications projectId={project.id} />
              <UserMenu variant="bar" />
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-12 sm:px-6 sm:pt-6 lg:px-8">
          {children}
        </main>
      </div>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
