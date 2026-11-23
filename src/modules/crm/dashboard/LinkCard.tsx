import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { Card } from '@shared/components'
import { cn } from '@shared/utils/cn'

/**
 * Stretched-link pattern. One real <Link> covers the whole card (absolute inset-0), so a click
 * anywhere on it opens the page, and it is the card's single tab stop. Everything that is
 * itself a control inside the card (buttons, the channel menu, links in rows) must carry
 * `relative z-10` so it sits above the stretched link and keeps working on its own.
 * The link is an empty sibling of the content, so no link or button is ever nested in a link.
 */

const LINK_BASE = 'absolute inset-0 peer focus-visible:outline-2 focus-visible:outline-offset-0'

/** Small "Open <page>" hint with an arrow. Faint on small screens (no hover there), fades in on hover or focus. */
const HINT_BASE =
  'pointer-events-none absolute flex items-center gap-1 text-tag font-semibold opacity-60 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:peer-focus-visible:opacity-100'

type LinkCardProps = {
  /** Route the card opens. */
  to: string
  /** Name of the page, e.g. "Marketing". The link is named "Open Marketing". */
  page: string
  className?: string
  children: ReactNode
}

export default function LinkCard({ to, page, className, children }: LinkCardProps) {
  const label = `Open ${page}`
  return (
    <Card
      padded={false}
      className={cn(
        // Extra bottom padding reserves the corner where the hint appears.
        'group relative px-card pt-card pb-[34px] transition-[border-color,box-shadow]',
        'hover:border-brand hover:shadow-md has-[a[data-card-link]:focus-visible]:border-brand',
        className,
      )}
    >
      <Link
        to={to}
        aria-label={label}
        title={label}
        data-card-link
        className={cn(LINK_BASE, 'rounded-card focus-visible:outline-brand')}
      />
      {children}
      <span aria-hidden="true" className={cn(HINT_BASE, 'right-3 bottom-2 text-brand')}>
        {label}
        <ArrowUpRight size={12} />
      </span>
    </Card>
  )
}

type TileLinkProps = {
  to: string
  page: string
  children: ReactNode
}

/** A tile on the dark hero banner that opens a page. Same pattern, with a light arrow in its corner. */
export function TileLink({ to, page, children }: TileLinkProps) {
  const label = `Open ${page}`
  return (
    <div className="group relative -m-2 rounded-control p-2 transition-colors hover:bg-white/10">
      <Link
        to={to}
        aria-label={label}
        title={label}
        data-card-link
        className={cn(LINK_BASE, 'rounded-control focus-visible:outline-white')}
      />
      {children}
      <span aria-hidden="true" className={cn(HINT_BASE, 'top-0 right-0 text-white')}>
        <ArrowUpRight size={10} />
      </span>
    </div>
  )
}
