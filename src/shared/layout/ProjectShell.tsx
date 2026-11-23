import { useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { Bell, Check, ChevronDown, LogOut, Palette, Search, User } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import logo from '../../assets/bonsai-logo.png'
import { Avatar, Input, MenuItem, Modal, Popover } from '../components'
import { PALETTES, setPalette, usePalette } from '../theme/palette'
import { useDataset } from '../data/store'
import { financeTotals, invoiceViews, reconSummary } from '../data/selectors'
import { PROJECTS, setProject, useProject } from '../project/project'
import { cn } from '../utils/cn'
import NavIcon3D from './NavIcon3D'
import { railItems } from './navigation'
import { usePressEffects } from './pressEffects'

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
    [`${totals.overdueCount} invoices past due date`, 'Go to Receivables', '/finance/invoices'],
    [
      `${recon.toReview} bank entries pending reconciliation`,
      'Go to Bank reconciliation',
      '/finance/reconciliation',
    ],
    [
      `${d.units.filter((u) => u.status === 'hold').length} units on hold`,
      'Go to Inventory',
      '/inventory',
    ],
    [`${newLeads} new enquiries today`, 'Go to Marketing', '/marketing'],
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
          className="relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-white/70 text-foreground-body ring-1 ring-line transition-colors hover:bg-white hover:text-foreground-ink"
        >
          <Bell size={16} />
          <span className="absolute top-[8px] right-[9px] h-[7px] w-[7px] rounded-full bg-danger ring-2 ring-white" />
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

const USER = {
  name: 'Praveena K',
  role: 'Project admin',
  email: 'praveena@example.com',
  phone: '+91 98450 12345',
}

function Swatch({ colors }: { colors: readonly [string, string, string] }) {
  return (
    <span
      aria-hidden="true"
      className="h-[18px] w-[18px] shrink-0 rounded-full ring-2 ring-white"
      style={{
        background: `conic-gradient(${colors[0]} 0 50%, ${colors[1]} 50% 80%, ${colors[2]} 80% 100%)`,
      }}
    />
  )
}

/** Palette picker shown above the top bar while the brand colours are being decided. */
function ThemeBar() {
  const palette = usePalette()
  const current = PALETTES.find((p) => p.id === palette) ?? PALETTES[0]
  const groups = [
    { label: 'Light', items: PALETTES.filter((p) => p.tone === 'light') },
    { label: 'Dark', items: PALETTES.filter((p) => p.tone === 'dark') },
  ]
  return (
    <div className="relative z-40 border-b border-line bg-surface/80 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-4 py-[5px] sm:px-6 lg:px-8">
        <span className="flex shrink-0 items-center gap-[6px] text-caption font-medium text-foreground-muted">
          <Palette size={14} aria-hidden="true" /> Colour theme
          <span className="rounded-full bg-neutral-soft px-[7px] py-[1px] text-tag font-normal">
            preview
          </span>
        </span>
        <Popover
          className="max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto p-[6px]"
          trigger={({ open, toggle }) => (
            <button
              type="button"
              aria-label="Colour theme"
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={toggle}
              className="flex min-w-0 cursor-pointer items-center gap-2 rounded-full bg-surface py-[3px] pr-2 pl-[3px] text-caption font-medium text-foreground-ink ring-1 ring-line transition-colors hover:ring-foreground-off"
            >
              <Swatch colors={current.swatch} />
              <span className="truncate">{current.name}</span>
              <ChevronDown size={13} className="shrink-0 text-foreground-muted" />
            </button>
          )}
        >
          {(close) => (
            <div role="menu" aria-label="Colour themes">
              {groups.map((g) => (
                <div key={g.label}>
                  <div className="px-[10px] pt-[8px] pb-[4px] text-tag font-semibold text-foreground-muted">
                    {g.label}
                  </div>
                  {g.items.map((p) => {
                    const on = p.id === palette
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={on}
                        onClick={() => (setPalette(p.id), close())}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-[10px] rounded-[8px] px-[10px] py-[7px] text-left text-body transition-colors hover:bg-hover',
                          on ? 'font-semibold text-foreground-ink' : 'text-foreground-body',
                        )}
                      >
                        <span className="flex w-[14px] shrink-0 justify-center">
                          {on && <Check size={14} aria-hidden="true" />}
                        </span>
                        <Swatch colors={p.swatch} />
                        <span className="min-w-0 flex-1">{p.name}</span>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </Popover>
      </div>
    </div>
  )
}

/** Name + role in the top bar; opens the account menu (profile, sign out). */
function AccountMenu({ onProfile, onSignOut }: { onProfile: () => void; onSignOut: () => void }) {
  return (
    <Popover
      align="right"
      className="w-[260px] p-[6px]"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          aria-label="Account menu"
          aria-expanded={open}
          onClick={toggle}
          className="ml-1 flex h-[42px] cursor-pointer items-center gap-2 rounded-full px-2 text-left transition-colors hover:bg-white/80 md:px-3"
        >
          <User size={18} aria-hidden="true" className="text-foreground-body md:hidden" />
          <span className="hidden leading-tight md:block">
            <span className="block text-subheading">{USER.name}</span>
            <span className="block text-tag font-normal text-foreground-muted">{USER.role}</span>
          </span>
          <ChevronDown size={14} className="hidden text-foreground-muted md:block" />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-[10px] pt-[8px] pb-[10px]">
            <div className="text-subheading text-foreground-ink">{USER.name}</div>
            <div className="text-caption text-foreground-muted">{USER.email}</div>
          </div>
          <div className="mx-[4px] mb-[4px] border-t border-line" />
          <MenuItem onClick={() => (close(), onProfile())}>
            <User size={16} aria-hidden="true" /> Profile
          </MenuItem>
          <MenuItem danger onClick={() => (close(), onSignOut())}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </MenuItem>
        </>
      )}
    </Popover>
  )
}

function ProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useProject()
  return (
    <Modal open={open} onClose={onClose} title="Profile" subtitle="Your account details">
      <div className="flex items-center gap-4">
        <Avatar name={USER.name} size={56} className="bg-info-soft text-[18px] text-info" />
        <div>
          <div className="text-heading">{USER.name}</div>
          <div className="text-caption text-foreground-muted">{USER.role}</div>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {[
          ['Email', USER.email],
          ['Phone', USER.phone],
          ['Role', USER.role],
          ['Current project', project.name],
          ['Project access', PROJECTS.map((p) => p.name).join(', ')],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-caption text-foreground-muted">{k}</dt>
            <dd className="text-body font-medium text-foreground-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  )
}

/** Shown after Sign out (the prototype has no real authentication). */
function SignedOut({ onSignIn }: { onSignIn: () => void }) {
  return (
    <div className="page-wash flex min-h-screen items-center justify-center px-4">
      <div className="anim-pop w-full max-w-[380px] rounded-card border border-line bg-surface p-8 text-center shadow-[0_20px_50px_-20px_rgb(16_40_34/0.35)]">
        <img src={logo} alt="Bonsai housing" className="mx-auto h-[40px] w-auto" />
        <h1 className="mt-6 text-title">You have signed out</h1>
        <p className="mt-2 text-body text-foreground-muted">
          Thanks, {USER.name.split(' ')[0]}. Sign in again to continue where you left off.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 h-[42px] w-full cursor-pointer rounded-full bg-brand text-button font-semibold text-white transition-colors hover:bg-brand-dark"
        >
          Sign in
        </button>
      </div>
    </div>
  )
}

/** Page frame for every module: top bar with project switcher, main navigation and search. */
export default function ProjectShell({ children }: PropsWithChildren) {
  const { pathname } = useLocation()
  const project = useProject()
  const [searchOpen, setSearchOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [signedOut, setSignedOut] = useState(false)
  usePressEffects()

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

  const iconBtn =
    'relative flex h-[38px] w-[38px] cursor-pointer items-center justify-center rounded-full bg-white/70 text-foreground-body ring-1 ring-line transition-colors hover:bg-white hover:text-foreground-ink'

  if (signedOut) return <SignedOut onSignIn={() => setSignedOut(false)} />

  return (
    <div className="relative isolate min-h-screen bg-canvas font-sans">
      <div
        aria-hidden="true"
        className="page-wash pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px]"
      />
      <ThemeBar />
      <header className="sticky top-0 z-30 border-b border-white/60 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto grid max-w-[1600px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/dashboard" aria-label="Bonsai housing" className="shrink-0">
              <img src={logo} alt="Bonsai housing" className="h-[34px] w-auto" />
            </Link>
            <Popover
              trigger={({ toggle }) => (
                <button
                  type="button"
                  aria-label="Project switcher"
                  onClick={toggle}
                  className="flex cursor-pointer items-center gap-2 rounded-full bg-white/70 py-1 pr-3 pl-1 text-left ring-1 ring-line transition-colors hover:bg-white"
                >
                  <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-brand-dark text-tag text-white">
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
          </div>

          <nav
            aria-label="Main navigation"
            className="no-scroll order-last col-span-3 -mx-4 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:order-none lg:col-span-1 lg:mx-0 lg:justify-self-center lg:px-0"
          >
            <div className="inline-flex w-max gap-1 rounded-full bg-white/75 p-1 shadow-[0_4px_16px_-8px_rgb(16_40_34/0.25)] ring-1 ring-line">
              {railItems.map((item) => {
                const on = pathname.startsWith(item.match)
                return (
                  <Link
                    key={item.id}
                    to={item.to}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      'nav-link flex items-center gap-2 rounded-full py-[6px] pr-4 pl-[10px] text-body whitespace-nowrap transition-colors duration-150',
                      on
                        ? 'bg-surface font-semibold text-foreground-ink shadow-[0_6px_16px_-8px_rgb(0_0_0/0.4)] ring-1 ring-brand/25'
                        : 'font-medium text-foreground-body hover:bg-white hover:text-foreground-ink',
                    )}
                  >
                    <NavIcon3D id={item.id} />
                    {item.label}
                    {on && (
                      <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-brand" />
                    )}
                  </Link>
                )
              })}
            </div>
          </nav>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search or jump to"
              title="Search (Ctrl K)"
              className={iconBtn}
            >
              <Search size={16} />
            </button>
            <Notifications />
            <AccountMenu
              onProfile={() => setProfileOpen(true)}
              onSignOut={() => {
                setProfileOpen(false)
                setSearchOpen(false)
                setSignedOut(true)
              }}
            />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1600px] px-4 pt-5 pb-12 sm:px-6 sm:pt-6 lg:px-8">
        {children}
      </main>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}
