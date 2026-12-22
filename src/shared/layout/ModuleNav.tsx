import type { LucideIcon } from 'lucide-react'
import { ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'

export type ModuleLink = {
  to: string
  match: string
  label: string
  /** One line under the name, saying what the module is for. */
  description: string
  icon: LucideIcon
}

function matchesRoute(pathname: string, match: string): boolean {
  const normalized = match.endsWith('/') ? match.slice(0, -1) : match
  if (!normalized) return pathname === '/'
  return pathname === normalized || pathname.startsWith(`${normalized}/`)
}

/** Two letters for the picture beside the organization's name. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? `${words[0][0]}${words[1][0]}` : (words[0] ?? '').slice(0, 2)
  return letters.toUpperCase()
}

/**
 * The sidebar of the Control center: the modules, each as a card with a coloured icon, its name and
 * a line about it, then who is signed in. Folded to icons, only the coloured tiles remain.
 */
export default function ModuleNav({
  modules,
  pathname,
  label,
  collapsed = false,
  organization,
  role,
  onNavigate,
}: {
  modules: readonly ModuleLink[]
  pathname: string
  label: string
  collapsed?: boolean
  /** The organization the person works in, and their role there; both from the sign-in. */
  organization?: string
  role?: string
  onNavigate: () => void
}) {
  return (
    <nav
      aria-label={label}
      className="thin-scroll flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-2"
    >
      <p
        className={cn(
          'px-2 pt-2 pb-2 text-eyebrow tracking-[0.09em] text-foreground-off uppercase',
          collapsed && 'lg:hidden',
        )}
      >
        Modules
      </p>
      <ul className="flex flex-col gap-2">
        {modules.map((m, index) => {
          const hue = (index % 6) + 1
          const on = matchesRoute(pathname, m.match)
          return (
            <li key={m.to}>
              <Link
                to={m.to}
                aria-label={m.label}
                aria-current={on ? 'page' : undefined}
                title={m.label}
                onClick={onNavigate}
                className={cn(
                  'group flex items-center gap-3 rounded-card border px-3 py-3 transition duration-150 ease-out',
                  collapsed && 'lg:justify-center lg:border-transparent lg:px-1 lg:py-2',
                  on
                    ? 'border-brand/30 bg-brand/10 shadow-sm'
                    : 'border-line bg-surface/70 hover:-translate-y-px hover:border-line-input hover:bg-surface hover:shadow-md',
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-[11px] transition-transform duration-150 group-hover:scale-105"
                  style={{
                    background: `color-mix(in srgb, var(--hue-${hue}) 15%, transparent)`,
                    color: `var(--hue-${hue})`,
                  }}
                >
                  <m.icon size={20} strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className={cn('min-w-0 flex-1', collapsed && 'lg:hidden')}>
                  <span className="block truncate text-nav font-semibold text-foreground-ink">
                    {m.label}
                  </span>
                  <span className="block text-caption leading-snug text-foreground-muted">
                    {m.description}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className={cn(
                    'shrink-0 -translate-x-1 text-foreground-muted opacity-0 transition duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100',
                    on && 'translate-x-0 text-brand opacity-100',
                    collapsed && 'lg:hidden',
                  )}
                />
              </Link>
            </li>
          )
        })}
      </ul>
      {organization && (
        <div
          className={cn(
            'mt-auto flex items-center gap-3 rounded-card bg-pale px-3 py-3',
            collapsed && 'lg:justify-center lg:bg-transparent lg:px-0',
          )}
          title={role ? `${organization} · ${role}` : organization}
        >
          <span
            aria-hidden="true"
            className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px] bg-brand text-tag font-semibold text-white"
          >
            {initials(organization)}
          </span>
          <span className={cn('min-w-0', collapsed && 'lg:hidden')}>
            <span className="block truncate text-nav font-semibold text-foreground-ink">
              {organization}
            </span>
            {role && (
              <span className="block truncate text-caption text-foreground-muted">{role}</span>
            )}
          </span>
        </div>
      )}
    </nav>
  )
}
