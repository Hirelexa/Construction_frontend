import { useEffect, useState, type PropsWithChildren } from 'react'
import { ChevronDown, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { onAccessReloaded } from '../auth/access'
import { useSession } from '../auth/session'
import { hasPermission } from '../auth/useCan'
import { MenuItem, Popover } from '../components'
import { setProject, useProject, useProjects, useProjectsLoaded } from '../project/project'
import { refreshProjects } from '../project/refreshProjects'
import { cn } from '../utils/cn'
import { PORTAL_ONLY, PORTAL_SECTIONS, portalFor } from '@modules/hrms/portals/portalFor'
import { hrmsItems, railItems } from './navigation'
import CompanyMark from '../branding/CompanyMark'
import HrmsNav from './HrmsNav'
import ModuleSwitcher from './ModuleSwitcher'
import Notifications from './Notifications'
import SearchDialog from './SearchDialog'
import UserMenu from './UserMenu'
import { BAR_BUTTON } from './barStyles'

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
 * Page frame for every module: a top bar with the project switcher, the main navigation as a row
 * of pills, search, notifications and the account menu. The page sits under it on a soft wash.
 */
export default function ProjectShell({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const inCrm = pathname.startsWith('/crm')
  // The page a site's QR code opens is a single button, so it gets no section bar.
  const inHrms = pathname.startsWith('/hrms') && !pathname.startsWith('/hrms/scan')
  const project = useProject()
  const projects = useProjects()
  // Nothing to name yet: the server's list has not arrived and no project was remembered.
  const pending = !useProjectsLoaded() && !project.id
  useLoadProjects()
  const [searchOpen, setSearchOpen] = useState(false)
  const session = useSession()
  const allowed = (i: { permission?: string; anyPermission?: readonly string[] }) =>
    (!i.permission || hasPermission(session, i.permission)) &&
    (!i.anyPermission || i.anyPermission.some((p) => hasPermission(session, p)))
  const portal = portalFor(session)
  const portalSections = inHrms ? PORTAL_SECTIONS[portal] : null
  const rail = (inHrms ? hrmsItems : railItems)
    .filter(allowed)
    .filter((i) => !portalSections || portalSections.includes(i.id))
    .filter((i) => !inHrms || PORTAL_ONLY[i.id] === undefined || PORTAL_ONLY[i.id] === portal)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="relative isolate min-h-screen bg-canvas font-sans">
      <div
        aria-hidden="true"
        className="page-wash pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
      />
      <header className="sticky top-0 z-40 border-b border-white/60 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <CompanyMark to="/overview" compact />
            <ModuleSwitcher />
            {inCrm && (
              <Popover
                trigger={({ toggle }) => (
                  <button
                    type="button"
                    aria-label="Project switcher"
                    onClick={toggle}
                    className="flex cursor-pointer items-center gap-2 rounded-full bg-white/70 py-1 pr-3 pl-1 text-left ring-1 ring-line transition-colors hover:bg-white"
                  >
                    {pending ? (
                      // The list is on its way and this browser has no project to show yet: a
                      // placeholder of the same size, never a misleading "No project".
                      <>
                        <span className="h-[28px] w-[28px] animate-pulse rounded-full bg-line" />
                        <span className="hidden sm:block">
                          <span className="block h-[12px] w-[88px] animate-pulse rounded bg-line" />
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-brand-dark text-tag text-white">
                          {project.name.slice(0, 2).toUpperCase()}
                        </span>
                        <span className="hidden sm:block">
                          <span className="block text-subheading leading-[16px]">
                            {project.name}
                          </span>
                          <span className="hidden text-tag font-normal text-foreground-muted xl:block">
                            {project.subtitle}
                          </span>
                        </span>
                      </>
                    )}
                    <ChevronDown size={14} className="text-foreground-muted" />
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
          </div>

          {inHrms && (portal === 'site' || portal === 'employee' || portal === 'contractor') ? (
            <div aria-hidden="true" />
          ) : inHrms ? (
            <HrmsNav items={rail} pathname={pathname} />
          ) : inCrm ? (
            /* Its own row under the bar at every width, so no item ever hides behind the project
               switcher or the search button. Centred while it fits; scrolls sideways when it does not. */
            <nav
              aria-label="Main navigation"
              className="no-scroll order-last col-span-3 -mx-4 min-w-0 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:order-none lg:col-span-1 lg:mx-0 lg:max-w-full lg:justify-self-center lg:px-0"
            >
              <div className="mx-auto flex w-max gap-1 rounded-full bg-white/75 p-1 shadow-[0_4px_16px_-8px_rgb(16_40_34/0.25)] ring-1 ring-line">
                {rail.map((item) => {
                  const on = pathname.startsWith(item.match)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.id}
                      to={item.to}
                      aria-current={on ? 'page' : undefined}
                      title={item.label}
                      className={cn(
                        'nav-link flex items-center gap-2 rounded-full py-[6px] pl-[10px] text-body whitespace-nowrap transition-colors duration-150',
                        on
                          ? 'bg-surface pr-4 font-semibold text-foreground-ink shadow-[0_6px_16px_-8px_rgb(0_0_0/0.4)] ring-1 ring-brand/25'
                          : 'pr-[10px] font-medium text-foreground-body hover:bg-white hover:text-foreground-ink max-lg:pr-4',
                      )}
                    >
                      <Icon
                        size={18}
                        strokeWidth={1.9}
                        aria-hidden="true"
                        className={cn(
                          'shrink-0 transition-colors',
                          on ? 'text-brand' : 'text-foreground-muted',
                        )}
                      />
                      {/* On a laptop-width screen only the open page shows its name, so the whole
                          row fits; the others keep theirs for screen readers and as a tooltip. */}
                      <span className={on ? undefined : 'sr-only max-lg:not-sr-only'}>
                        {item.label}
                      </span>
                      {on && (
                        <span
                          aria-hidden="true"
                          className="h-[6px] w-[6px] rounded-full bg-brand"
                        />
                      )}
                    </Link>
                  )
                })}
              </div>
            </nav>
          ) : (
            <div aria-hidden="true" />
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search or jump to"
              title="Search (Ctrl K)"
              className={BAR_BUTTON}
            >
              <Search size={16} />
            </button>
            <Notifications projectId={project.id} />
            <UserMenu variant="bar" />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-12 sm:px-6 sm:pt-6 lg:px-8">
        {children}
      </main>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
