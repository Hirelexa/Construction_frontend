import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import type { RailItem } from './navigation'

/** One row of the sidebar: icon first, full name beside it. The open page is filled with the brand colour. */
function NavRow({ item, on, onNavigate }: { item: RailItem; on: boolean; onNavigate: () => void }) {
  const Icon = item.icon
  return (
    <Link
      to={item.to}
      aria-current={on ? 'page' : undefined}
      title={item.label}
      onClick={onNavigate}
      className={cn(
        'nav-link flex items-center gap-3 rounded-control px-3 py-[9px] text-nav font-medium transition-colors duration-150',
        on
          ? 'bg-brand text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-brand)_70%,transparent)]'
          : 'text-foreground-body hover:bg-hover hover:text-foreground-ink',
      )}
    >
      <Icon
        size={18}
        strokeWidth={1.9}
        aria-hidden="true"
        className={cn('shrink-0', on ? 'text-white' : 'text-foreground-muted')}
      />
      <span className="min-w-0 truncate">{item.label}</span>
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
  onNavigate,
}: {
  items: readonly RailItem[]
  pathname: string
  label: string
  onNavigate: () => void
}) {
  return (
    <nav aria-label={label} className="thin-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
      <ul className="flex flex-col gap-[2px]">
        {items.map((item) => (
          <li key={item.id}>
            <NavRow item={item} on={pathname.startsWith(item.match)} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </nav>
  )
}
