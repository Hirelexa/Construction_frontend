import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import type { RailItem } from './navigation'

function matchesRoute(pathname: string, match: string): boolean {
  const normalized = match.endsWith('/') ? match.slice(0, -1) : match
  if (!normalized) return pathname === '/'
  return pathname === normalized || pathname.startsWith(`${normalized}/`)
}

/** One row of the sidebar: icon first, full name beside it. The open page is filled with the brand colour. */
function NavRow({
  item,
  on,
  hue,
  collapsed = false,
  onNavigate,
}: {
  item: RailItem
  on: boolean
  hue: number
  collapsed?: boolean
  onNavigate: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      to={item.to}
      aria-current={on ? 'page' : undefined}
      aria-label={item.label}
      title={item.label}
      onClick={onNavigate}
      className={cn(
        'nav-link flex items-center gap-3 rounded-control px-3 py-[9px] text-nav font-medium transition-colors duration-150',
        collapsed && 'lg:justify-center lg:px-2',
        on
          ? 'bg-gradient-to-r from-brand to-brand-dark text-white shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--color-brand)_80%,transparent)]'
          : 'text-foreground-body hover:bg-hover hover:text-foreground-ink',
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px]"
        style={{
          background: on
            ? 'rgb(255 255 255 / 0.22)'
            : `color-mix(in srgb, var(--hue-${hue}) 14%, transparent)`,
          color: on ? '#ffffff' : `var(--hue-${hue})`,
        }}
      >
        <Icon size={16} strokeWidth={2} aria-hidden="true" />
      </span>
      <span className={cn('min-w-0 truncate', collapsed && 'lg:hidden')}>{item.label}</span>
    </Link>
  )
}

/**
 * The module's sections as a vertical list in the left sidebar. `label` names the landmark
 * ("Main navigation" in CRM, "HRMS navigation" in HRMS).
 */
export default function SideNav({
  items,
  pathname,
  label,
  collapsed = false,
  onNavigate,
}: {
  items: readonly RailItem[]
  pathname: string
  label: string
  collapsed?: boolean
  onNavigate: () => void
}) {
  return (
    <nav aria-label={label} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <ul className="flex flex-col gap-[2px]">
        {items.map((item, i) => (
          <li key={item.id}>
            {item.group && item.group !== items[i - 1]?.group && (
              <p
                className={cn(
                  'px-3 pb-1 pt-4 text-label font-semibold uppercase tracking-wide text-foreground-muted',
                  collapsed && 'lg:hidden',
                )}
              >
                {item.group}
              </p>
            )}
            <NavRow
              item={item}
              on={matchesRoute(pathname, item.match)}
              hue={(i % 6) + 1}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}
