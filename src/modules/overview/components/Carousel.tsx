import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@shared/utils/cn'

const GAP = 16

function ArrowButton({
  direction,
  noun,
  disabled,
  onClick,
}: {
  direction: 'previous' | 'next'
  noun: string
  disabled: boolean
  onClick: () => void
}) {
  const Icon = direction === 'previous' ? ChevronLeft : ChevronRight
  return (
    <button
      type="button"
      aria-label={`${direction === 'previous' ? 'Previous' : 'Next'} ${noun}`}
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
 * A row of cards that scrolls sideways: an arrow on each side, a bar underneath, and a count of
 * which cards are showing. Many cards then take one row instead of a long wall. Dragging or
 * swiping scrolls it as well.
 */
export default function Carousel({
  children,
  noun,
  itemClassName,
}: {
  children: ReactNode[]
  /** What the cards are, in the plural: names the arrows and the count ("modules", "projects"). */
  noun: string
  /** How wide each card is, as `basis-*` classes for each screen size. */
  itemClassName: string
}) {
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
      <div className="-mt-3 flex items-stretch gap-2">
        <ArrowButton
          direction="previous"
          noun={noun}
          disabled={edges.start}
          onClick={() => step(-1)}
        />
        <div
          ref={track}
          onScroll={measure}
          className={cn(
            // Room above the cards so a card's "Still developing" tag is not cut off, and a bar
            // below them to drag or scroll along.
            'flex min-w-0 flex-1 snap-x snap-mandatory gap-[16px] overflow-x-auto scroll-smooth pt-3 pb-3',
            '[scrollbar-color:var(--color-brand)_var(--color-neutral-soft)] [scrollbar-width:thin]',
            '[&::-webkit-scrollbar]:h-[8px] [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-neutral-soft',
            '[&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-brand/60 [&::-webkit-scrollbar-thumb:hover]:bg-brand',
          )}
        >
          {children.map((child, i) => (
            <div key={i} className={cn('flex shrink-0 snap-start', itemClassName)}>
              <div className="min-w-0 flex-1">{child}</div>
            </div>
          ))}
        </div>
        <ArrowButton direction="next" noun={noun} disabled={edges.end} onClick={() => step(1)} />
      </div>
      <p aria-live="polite" className="mt-2 text-center text-caption text-foreground-muted">
        {range.from === range.to ? `${range.from}` : `${range.from}–${range.to}`} of{' '}
        {children.length} {noun}
      </p>
    </div>
  )
}
