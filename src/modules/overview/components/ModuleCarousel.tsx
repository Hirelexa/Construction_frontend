import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@shared/utils/cn'

const GAP = 16

function ArrowButton({
  direction,
  disabled,
  onClick,
}: {
  direction: 'previous' | 'next'
  disabled: boolean
  onClick: () => void
}) {
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      aria-label={direction === 'previous' ? 'Previous modules' : 'Next modules'}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center self-center rounded-full border border-line-input bg-surface text-foreground-ink shadow-[0_1px_2px_rgb(16_40_34/0.06)] transition-colors',
        'hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35',
        // At either end there is nowhere to go, so the arrow goes; its place stays so cards do not jump.
        disabled && 'invisible',
      )}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}

/**
 * Two cards at a time (one on a phone) with an arrow on each side to move along. Many modules
 * then take the room of two instead of a long wall. Dragging or swiping scrolls it as well.
 */
export default function ModuleCarousel({ children }: { children: ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  const [range, setRange] = useState({ from: 1, to: 1 })

  const measure = useCallback(() => {
    const el = track.current
    if (!el) return
    setEdges({
      start: el.scrollLeft <= 1,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 1,
    })
    // Which cards are in view: the first by how far it has scrolled, then as many as fit.
    const card = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0
    if (card > 0) {
      const from = Math.round(el.scrollLeft / (card + GAP))
      const fit = Math.max(1, Math.round((el.clientWidth + GAP) / (card + GAP)))
      setRange({ from: from + 1, to: Math.min(el.childElementCount, from + fit) })
    } else {
      setRange({ from: 1, to: Math.min(el.childElementCount, 2) })
    }
  }, [])

  useEffect(() => {
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure, children.length])

  // One step is one card and the gap after it.
  const step = (direction: 1 | -1) => {
    const el = track.current
    const first = el?.firstElementChild as HTMLElement | null
    if (!el || !first) return
    el.scrollBy?.({ left: direction * (first.offsetWidth + GAP), behavior: 'smooth' })
  }

  return (
    <div>
      <div className="flex items-stretch gap-2">
        <ArrowButton direction="previous" disabled={edges.start} onClick={() => step(-1)} />
        <div
          ref={track}
          onScroll={measure}
          className="flex min-w-0 flex-1 snap-x snap-mandatory gap-[16px] overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {children.map((child, i) => (
            <div
              key={i}
              className="flex shrink-0 basis-full snap-start md:basis-[calc((100%-16px)/2)]"
            >
              <div className="min-w-0 flex-1">{child}</div>
            </div>
          ))}
        </div>
        <ArrowButton direction="next" disabled={edges.end} onClick={() => step(1)} />
      </div>
      <p aria-live="polite" className="mt-2 text-center text-caption text-foreground-muted">
        {range.from === range.to ? `${range.from}` : `${range.from}–${range.to}`} of{' '}
        {children.length} modules
      </p>
    </div>
  )
}
