import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import type { RailItem } from './navigation'

/** Where a step of a module stands, shown as a dot beside it: green once complete, blue otherwise. */
export type RailDot = 'done' | 'doing' | 'todo'

const DOT_WORDS: Record<RailDot, string> = {
  done: 'Complete',
  doing: 'In progress',
  todo: 'Not started',
}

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
  steps = false,
  dot,
  onNavigate,
}: {
  item: RailItem
  on: boolean
  hue: number
  collapsed?: boolean
  /** A list of steps: the name wraps instead of being cut, the open one is tinted, and a dot may follow. */
  steps?: boolean
  dot?: RailDot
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
        on && steps && 'bg-brand/10 text-brand',
        on &&
          !steps &&
          'bg-gradient-to-r from-brand to-brand-dark text-white shadow-[0_8px_18px_-8px_color-mix(in_srgb,var(--color-brand)_80%,transparent)]',
        !on && 'text-foreground-body hover:bg-hover hover:text-foreground-ink',
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-[8px]"
        style={{
          background:
            on && !steps
              ? 'rgb(255 255 255 / 0.22)'
              : `color-mix(in srgb, var(--hue-${hue}) 14%, transparent)`,
          color: on && !steps ? '#ffffff' : `var(--hue-${hue})`,
        }}
      >
        <Icon size={16} strokeWidth={2} aria-hidden="true" />
      </span>
      <span
        className={cn(
          'min-w-0 flex-1',
          steps ? 'leading-tight' : 'truncate',
          collapsed && 'lg:hidden',
        )}
      >
        {item.label}
      </span>
      {dot && (
        <span
          role="img"
          aria-label={DOT_WORDS[dot]}
          title={DOT_WORDS[dot]}
          className={cn(
            'h-[9px] w-[9px] shrink-0 rounded-full',
            dot === 'done' ? 'bg-success' : 'bg-info',
            collapsed && 'lg:hidden',
          )}
        />
      )}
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
  heading,
  dots,
  onNavigate,
}: {
  items: readonly RailItem[]
  pathname: string
  label: string
  collapsed?: boolean
  /** A section title above one of the items (by id), which also turns the list into steps. */
  heading?: { before: string; text: string }
  /** A dot beside each step that has one, by item id. */
  dots?: Readonly<Record<string, RailDot>>
  onNavigate: () => void
}) {
  return (
    <nav aria-label={label} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <ul className="flex flex-col gap-[2px]">
        {items.map((item, i) => (
          <li key={item.id}>
            {heading?.before === item.id && (
              <p
                className={cn(
                  'px-3 pt-4 pb-1 text-caption font-semibold tracking-wide text-foreground-muted uppercase',
                  collapsed && 'lg:hidden',
                )}
              >
                {heading.text}
              </p>
            )}
            {item.group && item.group !== items[i - 1]?.group && (
              <p
                className={cn(
                  'px-3 pt-4 pb-1 text-caption font-semibold tracking-wide text-foreground-muted uppercase',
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
              steps={heading !== undefined || items.some((it) => Boolean(it.group))}
              dot={dots?.[item.id]}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </nav>
  )
}
