import type { ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'

/**
 * The one style for "go to another page" links in card headers and panels
 * ("Open inventory ↗"): an outlined pill with the same arrow everywhere.
 */
export default function PageLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="page-link inline-flex shrink-0 items-center gap-1 rounded-full border border-line-button bg-surface px-3 py-[6px] text-caption font-medium whitespace-nowrap text-foreground-ink transition-colors hover:border-brand-light hover:text-brand"
    >
      {children}
      <ArrowUpRight size={13} aria-hidden="true" />
    </Link>
  )
}
