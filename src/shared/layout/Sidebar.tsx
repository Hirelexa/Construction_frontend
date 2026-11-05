import { useState } from 'react'
import { ChevronsLeft, Lock, Unlock } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { crmNav, navGroups, navRoutes } from './navigation'
import { cn } from '../utils/cn'

type SidebarProps = {
  active?: string
  /** icon-rail mode: only a short badge per item, full label in the tooltip */
  rail?: boolean
}

const STORAGE_KEY = 'sidebar:locked'

function readLocked(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false'
  } catch {
    return true
  }
}

const itemClass = (on: boolean, rail = false) =>
  cn(
    'flex h-[36px] items-center rounded-control text-nav',
    rail ? 'justify-center' : 'px-[10px]',
    on ? 'bg-sidebar-active font-semibold text-white' : 'text-sidebar-text',
  )

function NavigationGroups({ active, rail = false }: SidebarProps) {
  const label = (text: string) =>
    rail ? (
      <span
        title={text}
        aria-label={text}
        className="flex h-7 w-7 items-center justify-center rounded-control bg-sidebar-active text-tag"
      >
        {text.slice(0, 2)}
      </span>
    ) : (
      text
    )
  const { pathname } = useLocation()
  const inCrm = pathname.startsWith('/crm')
  return (
    <nav aria-label="Main navigation">
      {navGroups.map((group) => (
        <div key={group.label}>
          {!rail && (
            <div className="mt-2 flex h-6 items-center px-[10px] text-eyebrow text-sidebar-muted">
              {group.label}
            </div>
          )}
          {group.items.map((item) => {
            const to = navRoutes[item as string]
            const on = item === active
            return (
              <div key={item}>
                {to ? (
                  <Link
                    to={to}
                    aria-current={on ? 'page' : undefined}
                    className={itemClass(on, rail)}
                  >
                    {label(item)}
                  </Link>
                ) : (
                  <div className={itemClass(false, rail)}>{label(item)}</div>
                )}
                {item === 'CRM' && inCrm && (
                  <div
                    className={cn(
                      'mb-1',
                      !rail && 'ml-[10px] border-l border-sidebar-active pl-[8px]',
                    )}
                  >
                    {!rail && (
                      <div className="flex h-6 items-center px-[10px] text-eyebrow text-sidebar-muted">
                        {crmNav.label.toUpperCase()}
                      </div>
                    )}
                    {crmNav.items.map(([text, href]) => (
                      <Link
                        key={href}
                        to={href}
                        aria-current={pathname.startsWith(href) ? 'page' : undefined}
                        className={itemClass(pathname.startsWith(href), rail)}
                      >
                        {rail ? (
                          <span title={text} aria-label={text} className="text-tag">
                            {text.slice(0, 2)}
                          </span>
                        ) : (
                          text
                        )}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

/** Sidebar: items with a route are links; the active item follows the current URL. */
export default function Sidebar({ active: activeProp }: SidebarProps) {
  const { pathname } = useLocation()
  const [locked, setLocked] = useState(readLocked)
  const [hover, setHover] = useState(false)
  const expanded = locked || hover
  const toggleLock = () => {
    const next = !locked
    setLocked(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next))
    } catch {
      /* storage unavailable */
    }
  }
  const active =
    activeProp ?? (pathname.startsWith('/crm') ? 'CRM' : pathname === '/' ? 'Overview' : undefined)
  return (
    <>
      <div className={cn('hidden shrink-0 lg:block', locked ? 'w-[240px]' : 'w-[64px]')}>
        <aside
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          className={cn(
            'no-scroll z-40 h-screen overflow-y-auto bg-sidebar pt-[22px] pb-[24px] lg:sticky lg:top-0',
            expanded ? 'w-[240px] px-[14px]' : 'w-[64px] px-[8px]',
          )}
        >
          <div className="mb-[6px] flex items-start justify-between px-[10px]">
            {expanded ? (
              <div>
                <div className="text-eyebrow text-sidebar-muted">PLATFORM</div>
                <div className="mt-[2px] text-brand-name text-white">Super admin</div>
              </div>
            ) : (
              <ChevronsLeft
                className="rotate-180 text-sidebar-muted"
                size={16}
                aria-hidden="true"
              />
            )}
            {expanded && (
              <button
                type="button"
                title={locked ? 'Unlock Sidebar' : 'Lock Sidebar'}
                aria-label={locked ? 'Unlock Sidebar' : 'Lock Sidebar'}
                onClick={toggleLock}
                className="text-sidebar-muted"
              >
                {locked ? <Lock size={16} /> : <Unlock size={16} />}
              </button>
            )}
          </div>
          <NavigationGroups active={active} rail={!expanded} />
        </aside>
      </div>

      <header className="bg-sidebar px-4 py-3 text-white sm:px-6 lg:hidden">
        <div className="flex items-center justify-between gap-4">
          <div className="text-brand-name">Super admin</div>
          <details className="group relative">
            <summary className="cursor-pointer rounded-control border border-sidebar-muted px-3 py-2 text-nav">
              Menu
            </summary>
            <div className="absolute top-full right-0 z-10 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-line bg-sidebar p-3 shadow-lg">
              <NavigationGroups active={active} />
            </div>
          </details>
        </div>
      </header>
    </>
  )
}
