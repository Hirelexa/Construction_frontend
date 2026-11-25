import { useEffect, useState, type PropsWithChildren } from 'react'
import { ChevronDown, PanelLeftClose, PanelLeftOpen, Search } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useSession } from '../auth/session'
import { MenuItem, Popover } from '../components'
import { setProject, useProject, useProjects } from '../project/project'
import { refreshProjects } from '../project/refreshProjects'
import { cn } from '../utils/cn'
import { railItems } from './navigation'
import CompanyMark from '../branding/CompanyMark'
import SearchDialog from './SearchDialog'
import UserMenu from './UserMenu'
import Notifications from './Notifications'

/** Loads the organization's projects once, so the switcher lists what exists on the server. */
function useLoadProjects(): void {
  useEffect(() => {
    refreshProjects().catch(() => undefined)
  }, [])
}

const SIDEBAR_KEY = 'sidebar:expanded'

/** Whether the sidebar shows its labels (wide screens). The choice is remembered between visits. */
function useSidebarExpanded(): [boolean, () => void] {
  const [expanded, setExpanded] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_KEY) !== 'false'
    } catch {
      return true
    }
  })
  const toggle = () =>
    setExpanded((was) => {
      try {
        window.localStorage.setItem(SIDEBAR_KEY, String(!was))
      } catch {
        /* storage unavailable: the choice lasts until the page is closed */
      }
      return !was
    })
  return [expanded, toggle]
}

/** Page frame for every module: top bar, project switcher, search, and the sidebar. */
export default function ProjectShell({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const [expanded, toggleSidebar] = useSidebarExpanded()
  const project = useProject()
  const projects = useProjects()
  useLoadProjects()
  const [searchOpen, setSearchOpen] = useState(false)
  const held = useSession()?.permissions
  const rail = railItems.filter((i) => !i.permission || held?.includes(i.permission))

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
    <div className="min-h-screen bg-canvas font-sans">
      <header className="sticky top-0 z-40 flex h-[58px] items-center gap-3 border-b border-line bg-surface px-3 sm:px-4">
        <CompanyMark to="/dashboard" />
        <span className="hidden h-[34px] w-px bg-line sm:block" />
        <Popover
          trigger={({ toggle }) => (
            <button
              type="button"
              aria-label="Project switcher"
              onClick={toggle}
              className="flex items-center gap-2 rounded-control border border-line px-2 py-1 text-left"
            >
              <span className="flex h-[28px] w-[28px] items-center justify-center rounded-control bg-pale text-tag text-brand">
                {project.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="hidden sm:block">
                <span className="block text-subheading leading-[16px]">{project.name}</span>
                <span className="block text-tag font-normal text-foreground-muted">
                  {project.subtitle}
                </span>
              </span>
              <ChevronDown size={14} className="text-foreground-muted" />
            </button>
          )}
        >
          {(close) =>
            projects.map((p) => (
              <MenuItem key={p.id} onClick={() => (close(), setProject(p.id))}>
                <span className="block">
                  <span className="block text-body text-foreground-ink">{p.name}</span>
                  <span className="block text-caption text-foreground-muted">{p.subtitle}</span>
                </span>
              </MenuItem>
            ))
          }
        </Popover>
        <div className="flex-1" />
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search or jump to"
          className="flex h-[38px] w-[38px] items-center gap-2 rounded-control border border-line px-[11px] text-foreground-muted hover:bg-hover sm:w-[300px]"
        >
          <Search size={15} className="shrink-0" />
          <span className="hidden flex-1 text-left text-body sm:block">Search or jump to…</span>
          <kbd className="hidden rounded border border-line px-[6px] py-[1px] text-tag sm:block">
            Ctrl K
          </kbd>
        </button>
        <Notifications projectId={project.id} />
      </header>
      <div className="flex">
        <aside
          className={cn(
            'no-scroll sticky top-[58px] z-30 flex h-[calc(100vh-58px)] w-[64px] shrink-0 flex-col gap-1 overflow-y-auto',
            'border-r border-white/5 bg-[linear-gradient(180deg,var(--panel-a,#36474f)_0%,var(--panel-b,#2a383f)_45%,var(--panel-c,#1f2b31)_100%)] px-2 py-3',
            expanded && 'md:w-[216px]',
          )}
        >
          <div
            className={cn(
              'mb-1 hidden items-center justify-center md:flex',
              expanded && 'md:justify-between',
            )}
          >
            {expanded && (
              <p
                aria-hidden="true"
                className="px-3 text-tag font-semibold tracking-[0.12em] text-[var(--panel-muted,#a7b3b8)] uppercase"
              >
                Menu
              </p>
            )}
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={expanded ? 'Hide sidebar' : 'Show sidebar'}
              aria-expanded={expanded}
              title={expanded ? 'Hide sidebar' : 'Show sidebar'}
              className="flex h-[34px] w-[34px] items-center justify-center rounded-control text-[var(--panel-muted,#a7b3b8)] transition-colors hover:bg-white/10 hover:text-white"
            >
              {expanded ? (
                <PanelLeftClose size={18} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={18} aria-hidden="true" />
              )}
            </button>
          </div>
          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            {rail.map((item) => {
              const on = pathname.startsWith(item.match)
              const Icon = item.icon
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-label={item.label}
                  title={item.label}
                  aria-current={on ? 'page' : undefined}
                  className={cn(
                    'group relative flex w-full items-center justify-center gap-3 rounded-card px-3 py-[10px] text-[14px] font-medium transition-all duration-150',
                    expanded && 'md:justify-start',
                    on
                      ? 'bg-sidebar-active text-white shadow-[0_8px_18px_-8px_var(--panel-glow,rgb(0_0_0/0.5))]'
                      : 'text-[var(--panel-body,#dde3e5)] hover:bg-white/10 hover:text-white',
                  )}
                >
                  <Icon
                    size={18}
                    aria-hidden="true"
                    className={cn(
                      'shrink-0 transition-transform duration-150',
                      !on &&
                        'text-[var(--panel-muted,#a7b3b8)] group-hover:scale-110 group-hover:text-white',
                    )}
                  />
                  <span className={cn('hidden truncate', expanded && 'md:inline')}>
                    {item.label}
                  </span>
                  {on && (
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 -left-2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-white"
                    />
                  )}
                </Link>
              )
            })}
          </nav>
          <div
            className={cn(
              'mt-auto flex justify-center border-t border-white/10 pt-3',
              expanded && 'md:justify-start md:px-3',
            )}
          >
            <UserMenu />
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-6 lg:px-8">{children}</main>
      </div>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
