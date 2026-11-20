import { useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { Bell, ChevronDown, Search } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import logo from '../../assets/bonsai-logo.png'
import { Avatar, Input, MenuItem, Modal, Popover } from '../components'
import { useDataset } from '../data/store'
import { financeTotals, invoiceViews, reconSummary } from '../data/selectors'
import { PROJECTS, setProject, useProject } from '../project/project'
import { cn } from '../utils/cn'
import { railItems } from './navigation'

/** Soft per-section colours for the raised 3D rail icons (light → base → deep, plus shadow glow). */
const RAIL_TONES: Record<string, { light: string; base: string; deep: string; glow: string }> = {
  dashboard: { light: '#9fd27a', base: '#5f9c3f', deep: '#3f7a27', glow: 'rgb(79 138 54 / 0.55)' },
  marketing: { light: '#ffcf8a', base: '#f0a43c', deep: '#cc7f1c', glow: 'rgb(214 135 30 / 0.5)' },
  sales: { light: '#8fd8e4', base: '#35a6bb', deep: '#1f7f93', glow: 'rgb(31 127 147 / 0.5)' },
  inventory: { light: '#b9b0f0', base: '#8676d8', deep: '#6152b8', glow: 'rgb(97 82 184 / 0.5)' },
  finance: { light: '#9cc6f5', base: '#4c8fdc', deep: '#2f6db8', glow: 'rgb(47 109 184 / 0.5)' },
  owners: { light: '#f6b3c3', base: '#e07893', deep: '#bf5672', glow: 'rgb(191 86 114 / 0.5)' },
}

const PAGES: readonly [string, string][] = [
  ['Dashboard', '/dashboard'],
  ['Marketing', '/marketing'],
  ['Sales · Leads', '/crm/leads'],
  ['Sales · Opportunities', '/crm/opportunities'],
  ['Sales · Bookings', '/crm/bookings'],
  ['Inventory', '/inventory'],
  ['Finance · Invoices & payments', '/finance/invoices'],
  ['Finance · Cash flow & P&L', '/finance/cash-flow'],
  ['Finance · Reconciliation', '/finance/reconciliation'],
  ['Owners · Bookings', '/owners/bookings'],
  ['Owners · Owner directory', '/owners/directory'],
]

function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const navigate = useNavigate()
  const d = useDataset()
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const pages = PAGES.filter(([label]) => label.toLowerCase().includes(needle)).map(
      ([label, to]) => ({ key: to, label, hint: 'Page', to }),
    )
    if (!needle) return pages.slice(0, 8)
    const owners = d.owners
      .filter((o) => o.name.toLowerCase().includes(needle) || o.phone.includes(needle))
      .slice(0, 5)
      .map((o) => ({
        key: o.id,
        label: o.name,
        hint: 'Owner',
        to: `/owners/directory?owner=${o.id}`,
      }))
    const units = d.units
      .filter((u) => u.id.toLowerCase().includes(needle))
      .slice(0, 5)
      .map((u) => ({ key: u.id, label: u.id, hint: 'Unit', to: `/inventory?unit=${u.id}` }))
    return [...pages, ...owners, ...units].slice(0, 10)
  }, [q, d.owners, d.units])
  const go = (to: string) => {
    onClose()
    setQ('')
    navigate(to)
  }
  return (
    <Modal open={open} title="Search or jump to" onClose={onClose}>
      <Input
        autoFocus
        aria-label="Search"
        placeholder="Page, owner, phone or unit"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0].to)}
      />
      <ul className="mt-3 flex flex-col">
        {results.map((r) => (
          <li key={r.key}>
            <button
              type="button"
              onClick={() => go(r.to)}
              className="flex w-full items-center justify-between rounded-control px-3 py-2 text-left text-body hover:bg-hover"
            >
              <span>{r.label}</span>
              <span className="text-caption text-foreground-muted">{r.hint}</span>
            </button>
          </li>
        ))}
        {results.length === 0 && (
          <li className="px-3 py-2 text-body text-foreground-muted">No results</li>
        )}
      </ul>
    </Modal>
  )
}

function Notifications() {
  const d = useDataset()
  const navigate = useNavigate()
  const totals = financeTotals(invoiceViews(d))
  const recon = reconSummary(d)
  const newLeads = d.leads.filter(
    (l) => l.arrivedAt.slice(0, 10) >= d.today && !l.duplicateOf,
  ).length
  const items: [string, string, string][] = [
    [`${totals.overdueCount} invoices are overdue`, 'Open Finance', '/finance/invoices'],
    [`${recon.toReview} bank lines need review`, 'Open Reconciliation', '/finance/reconciliation'],
    [
      `${d.units.filter((u) => u.status === 'hold').length} units are on hold`,
      'Open Inventory',
      '/inventory',
    ],
    [`${newLeads} new leads today`, 'Open Marketing', '/marketing'],
  ]
  return (
    <Popover
      align="right"
      className="w-[280px]"
      trigger={({ toggle }) => (
        <button
          type="button"
          aria-label="Notifications"
          title="Notifications"
          onClick={toggle}
          className="relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-control border border-line text-foreground-body transition-colors hover:border-brand-light hover:bg-hover"
        >
          <Bell size={17} />
          <span className="absolute top-[8px] right-[9px] h-[7px] w-[7px] rounded-full bg-danger" />
        </button>
      )}
    >
      {(close) =>
        items.map(([title, hint, to]) => (
          <MenuItem key={title} onClick={() => (close(), navigate(to))}>
            <span className="block">
              <span className="block text-body text-foreground-ink">{title}</span>
              <span className="block text-caption text-foreground-muted">{hint}</span>
            </span>
          </MenuItem>
        ))
      }
    </Popover>
  )
}

/** Page frame for every module: top bar, project switcher, search, and the icon rail. */
export default function ProjectShell({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const project = useProject()
  const [searchOpen, setSearchOpen] = useState(false)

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
      <header className="sticky top-0 z-30 flex h-[58px] items-center gap-3 border-b border-line bg-surface/90 px-3 backdrop-blur-md sm:px-4">
        <Link to="/dashboard" aria-label="Bonsai housing" className="shrink-0">
          <img src={logo} alt="Bonsai housing" className="h-[34px] w-auto" />
        </Link>
        <span className="hidden h-[34px] w-px bg-line sm:block" />
        <Popover
          trigger={({ toggle }) => (
            <button
              type="button"
              aria-label="Project switcher"
              onClick={toggle}
              className="flex cursor-pointer items-center gap-2 rounded-control border border-line px-2 py-1 text-left transition-colors hover:border-brand-light hover:bg-hover"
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
            PROJECTS.map((p) => (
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
          className="flex h-[38px] w-[38px] cursor-pointer items-center gap-2 rounded-control border border-line bg-canvas/60 px-[11px] text-foreground-muted transition-colors hover:border-brand-light hover:bg-hover sm:w-[300px]"
        >
          <Search size={15} className="shrink-0" />
          <span className="hidden flex-1 text-left text-body sm:block">Search or jump to…</span>
          <kbd className="hidden rounded border border-line px-[6px] py-[1px] text-tag sm:block">
            Ctrl K
          </kbd>
        </button>
        <Notifications />
      </header>
      <div className="flex">
        <aside
          className={cn(
            // phones: bottom tab bar
            'no-scroll fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-sidebar/95 px-1 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] backdrop-blur',
            // tablet and up: left rail
            'sm:sticky sm:top-[58px] sm:inset-x-auto sm:bottom-auto sm:h-[calc(100vh-58px)] sm:w-[76px] sm:shrink-0 sm:flex-col sm:items-center sm:gap-1 sm:overflow-y-auto sm:border-t-0 sm:border-r sm:bg-sidebar sm:px-0 sm:py-3 sm:backdrop-blur-none',
          )}
        >
          <nav
            aria-label="Main navigation"
            className="flex w-full justify-around sm:flex-col sm:items-center sm:justify-start sm:gap-1"
          >
            {railItems.map((item) => {
              const on = pathname.startsWith(item.match)
              const Icon = item.icon
              const tone = RAIL_TONES[item.id] ?? RAIL_TONES.dashboard
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  aria-current={on ? 'page' : undefined}
                  className={cn(
                    'group flex min-w-0 flex-1 flex-col items-center gap-[5px] rounded-[12px] py-[6px] text-[10.5px] font-medium transition-colors duration-150 sm:w-[64px] sm:flex-none sm:py-[8px]',
                    on
                      ? 'bg-white font-semibold text-foreground-ink shadow-[0_6px_14px_-8px_rgb(45_60_35/0.45)] ring-1 ring-line'
                      : 'text-sidebar-text hover:bg-white/60 hover:text-foreground-ink',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'relative flex h-[34px] w-[34px] items-center justify-center rounded-[11px] text-white transition-transform duration-150 ease-out',
                      on ? 'scale-[1.06]' : 'group-hover:-translate-y-[2px]',
                    )}
                    style={{
                      background: `linear-gradient(150deg, ${tone.light} 0%, ${tone.base} 55%, ${tone.deep} 100%)`,
                      boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.55), inset 0 -2px 0 rgb(0 0 0 / 0.14), 0 ${on ? 6 : 4}px ${on ? 12 : 8}px -4px ${tone.glow}`,
                    }}
                  >
                    {/* glossy highlight on the upper half of the tile */}
                    <span className="pointer-events-none absolute inset-x-[3px] top-[2px] h-[45%] rounded-[9px] bg-gradient-to-b from-white/40 to-white/0" />
                    <Icon
                      size={17}
                      strokeWidth={2.1}
                      className="relative drop-shadow-[0_1px_1px_rgb(0_0_0/0.25)]"
                    />
                  </span>
                  {item.label}
                </Link>
              )
            })}
          </nav>
          <div className="mt-auto hidden sm:block">
            <Avatar name="Praveena K" size={34} className="bg-info-soft text-info" />
          </div>
        </aside>
        <main className="min-w-0 flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-6 sm:pb-10 lg:px-8">
          <div className="mx-auto w-full max-w-[1520px]">{children}</div>
        </main>
      </div>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
