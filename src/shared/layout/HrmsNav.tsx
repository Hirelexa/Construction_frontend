import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import NavIcon3D from './NavIcon3D'
import type { RailItem } from './navigation'

/** How far one press of an arrow moves the row: about three sections. */
const STEP = 160

/**
 * The HRMS sections as a row of pills in the top bar. There are twelve, so the row shows about six
 * at a time and scrolls sideways: with the arrows, by swiping or with the wheel. The open section
 * is brought into view when the page changes.
 */
export default function HrmsNav({
  items,
  pathname,
}: {
  items: readonly RailItem[]
  pathname: string
}) {
  const scroller = useRef<HTMLDivElement>(null)
  const [edge, setEdge] = useState({ overflowing: false, start: true, end: true })
  const squareChips = items.some(
    (item) => item.id.startsWith('site-') || item.id.startsWith('employee-'),
  )

  const measure = useCallback(() => {
    const el = scroller.current
    if (!el) return
    setEdge({
      overflowing: el.scrollWidth > el.clientWidth + 1,
      start: el.scrollLeft <= 1,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
    })
  }, [])

  useEffect(() => {
    measure()
    const el = scroller.current
    el?.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      el?.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [measure, items.length])

  // Keep the open section in view (centred when there is room), on arriving and on moving.
  useEffect(() => {
    const el = scroller.current
    const open = el?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!el || !open) return
    el.scrollLeft = Math.max(0, open.offsetLeft - (el.clientWidth - open.offsetWidth) / 2)
    measure()
  }, [pathname, items.length, measure])

  const move = (direction: 1 | -1) => {
    const el = scroller.current
    if (el) el.scrollLeft += direction * STEP
    measure()
  }

  const arrow =
    `flex h-[34px] w-[26px] shrink-0 cursor-pointer items-center justify-center ${squareChips ? 'rounded-control' : 'rounded-full'} text-foreground-muted transition-colors hover:bg-white hover:text-foreground-ink disabled:cursor-default disabled:opacity-35 disabled:hover:bg-transparent`

  return (
    <nav
      aria-label="HRMS navigation"
      className="order-last col-span-3 min-w-0 lg:order-none lg:col-span-1 lg:justify-self-center"
    >
      <div
        className={`mx-auto flex w-fit max-w-full items-center gap-1 ${squareChips ? 'rounded-control' : 'rounded-full'} bg-white/75 p-1 shadow-[0_4px_16px_-8px_rgb(16_40_34/0.25)] ring-1 ring-line`}
      >
        {edge.overflowing && (
          <button
            type="button"
            aria-label="Show earlier sections"
            disabled={edge.start}
            onClick={() => move(-1)}
            className={arrow}
          >
            <ChevronLeft size={16} />
          </button>
        )}
        <div
          ref={scroller}
          className={`no-scroll relative flex min-w-0 max-w-full gap-1 overflow-x-auto scroll-smooth ${squareChips ? 'lg:max-w-[720px]' : 'lg:max-w-[440px]'}`}
        >
          {items.map((item) => {
            const on = pathname.startsWith(item.match)
            return (
              <Link
                key={item.id}
                to={item.to}
                aria-current={on ? 'page' : undefined}
                title={item.label}
                className={cn(
                  `nav-link flex shrink-0 items-center gap-2 ${squareChips ? 'rounded-control' : 'rounded-full'} py-[6px] pl-[10px] text-body whitespace-nowrap transition-colors duration-150`,
                  on
                    ? 'bg-surface pr-4 font-semibold text-foreground-ink shadow-[0_6px_16px_-8px_rgb(0_0_0/0.4)] ring-1 ring-brand/25'
                    : 'pr-[10px] font-medium text-foreground-body hover:bg-white hover:text-foreground-ink max-lg:pr-4',
                )}
              >
                <NavIcon3D id={item.id} />
                {/* Only the open section shows its name on a laptop; the rest keep theirs for
                    screen readers and as a tooltip. */}
                <span className={on || squareChips ? undefined : 'sr-only max-lg:not-sr-only'}>
                  {item.label}
                </span>
                {on && (
                  <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-brand" />
                )}
              </Link>
            )
          })}
        </div>
        {edge.overflowing && (
          <button
            type="button"
            aria-label="Show later sections"
            disabled={edge.end}
            onClick={() => move(1)}
            className={arrow}
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </nav>
  )
}
