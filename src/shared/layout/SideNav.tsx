import { Fragment, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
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

/**
 * One row of the sidebar: icon first, full name beside it. The open page is filled with the brand
 * colour. A `nested` row sits inside a section: a smaller icon, and a long name wraps onto a
 * second line instead of being cut off.
 */
function NavRow({
  item,
  on,
  hue,
  collapsed = false,
  nested = false,
  steps = false,
  dot,
  onNavigate,
}: {
  item: RailItem
  on: boolean
  hue: number
  collapsed?: boolean
  nested?: boolean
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
        'nav-link flex items-center rounded-control text-nav font-medium transition-colors duration-150',
        nested ? 'gap-[10px] px-2 py-[7px]' : 'gap-3 px-3 py-[9px]',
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
        className={cn(
          'flex shrink-0 items-center justify-center',
          nested ? 'h-[24px] w-[24px] rounded-[7px]' : 'h-[28px] w-[28px] rounded-[8px]',
        )}
        style={{
          background:
            on && !steps
              ? 'rgb(255 255 255 / 0.22)'
              : `color-mix(in srgb, var(--hue-${hue}) 14%, transparent)`,
          color: on && !steps ? '#ffffff' : `var(--hue-${hue})`,
        }}
      >
        <Icon size={nested ? 14 : 16} strokeWidth={2} aria-hidden="true" />
      </span>
      <span
        className={cn(
          'min-w-0 flex-1',
          nested ? 'leading-snug break-words' : steps ? 'leading-tight' : 'truncate',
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

type Entry =
  | { kind: 'item'; item: RailItem; index: number }
  | { kind: 'group'; name: string; items: { item: RailItem; index: number }[] }

/** Items next to each other that share a `group` become one entry; the others stay as they are. */
function entries(items: readonly RailItem[]): Entry[] {
  const out: Entry[] = []
  items.forEach((item, index) => {
    const last = out[out.length - 1]
    if (!item.group) out.push({ kind: 'item', item, index })
    else if (last?.kind === 'group' && last.name === item.group) last.items.push({ item, index })
    else out.push({ kind: 'group', name: item.group, items: [{ item, index }] })
  })
  return out
}

/**
 * A section of pages under a heading that opens and closes. Only the section holding the open
 * page starts open; after that it remembers what the person chose. With the sidebar folded to
 * icons the heading is hidden and the pages are always listed.
 */
function NavGroup({
  name,
  items,
  pathname,
  collapsed,
  steps,
  dots,
  onNavigate,
}: {
  name: string
  items: { item: RailItem; index: number }[]
  pathname: string
  collapsed: boolean
  steps: boolean
  dots?: Readonly<Record<string, RailDot>>
  onNavigate: () => void
}) {
  const active = items.some(({ item }) => matchesRoute(pathname, item.match))
  const [choice, setChoice] = useState<boolean | null>(null)
  const open = choice ?? active
  const id = useId()
  return (
    <li className="mt-3 first:mt-0">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setChoice(!open)}
        className={cn(
          'flex w-full cursor-pointer items-center gap-2 rounded-control px-3 py-[6px] text-left text-[13px] font-semibold transition-colors hover:bg-hover',
          active ? 'text-brand' : 'text-foreground-muted hover:text-foreground-ink',
          collapsed && 'lg:hidden',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="rounded-full bg-neutral-soft px-[6px] text-[10px] font-semibold text-foreground-muted">
          {items.length}
        </span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={cn('shrink-0 transition-transform duration-150', !open && '-rotate-90')}
        />
      </button>
      <ul
        id={id}
        aria-label={name}
        className={cn(
          'mt-[2px] ml-[22px] flex flex-col gap-[2px] border-l border-line pl-[6px]',
          !open && 'hidden',
          collapsed && 'lg:ml-0 lg:flex lg:border-l-0 lg:pl-0',
        )}
      >
        {items.map(({ item, index }) => (
          <li key={item.id}>
            <NavRow
              item={item}
              on={matchesRoute(pathname, item.match)}
              hue={(index % 6) + 1}
              collapsed={collapsed}
              nested
              steps={steps}
              dot={dots?.[item.id]}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </li>
  )
}

/**
 * The module's sections as a vertical list in the left sidebar. `label` names the landmark
 * ("Main navigation" in CRM, "HRMS navigation" in HRMS). Sections that share a `group` sit under
 * one heading that opens and closes.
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
  const steps = heading !== undefined || items.some((it) => Boolean(it.group))
  const title = (
    <p
      className={cn(
        'px-3 pt-4 pb-1 text-caption font-semibold tracking-wide text-foreground-muted uppercase',
        collapsed && 'lg:hidden',
      )}
    >
      {heading?.text}
    </p>
  )
  return (
    <nav aria-label={label} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <ul className="flex flex-col gap-[2px]">
        {entries(items).map((entry) =>
          entry.kind === 'item' ? (
            <li key={entry.item.id}>
              {heading?.before === entry.item.id && title}
              <NavRow
                item={entry.item}
                on={matchesRoute(pathname, entry.item.match)}
                hue={(entry.index % 6) + 1}
                collapsed={collapsed}
                steps={steps}
                dot={dots?.[entry.item.id]}
                onNavigate={onNavigate}
              />
            </li>
          ) : (
            <Fragment key={`group:${entry.name}`}>
              {heading?.before === entry.items[0]?.item.id && <li>{title}</li>}
              <NavGroup
                name={entry.name}
                items={entry.items}
                pathname={pathname}
                collapsed={collapsed}
                steps={steps}
                dots={dots}
                onNavigate={onNavigate}
              />
            </Fragment>
          ),
        )}
      </ul>
    </nav>
  )
}
