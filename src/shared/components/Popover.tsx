import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import { cn } from '../utils/cn'

type PopoverProps = {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  /**
   * `below` (default) hangs under the trigger. `beside` opens to the right of it, bottom-aligned, using
   * fixed coordinates so it is not clipped by a scrolling sidebar; it opens above the trigger instead
   * when there is no room on the right.
   */
  placement?: 'below' | 'beside'
  className?: string
}

const BESIDE_WIDTH = 240
const GAP = 8

/** Click-triggered floating panel that closes on outside click / Escape. */
export default function Popover({
  trigger,
  children,
  align = 'left',
  placement = 'below',
  className,
}: PopoverProps) {
  const [open, setOpen] = useState(false)
  const [fixed, setFixed] = useState<CSSProperties>()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onResize = () => setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    if (placement === 'beside') window.addEventListener('resize', onResize)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [open, placement])

  /** Runs before the trigger's own click handler: remember where the trigger is. */
  const measure = (e: ReactMouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setFixed(
      r.right + GAP + BESIDE_WIDTH <= window.innerWidth
        ? { position: 'fixed', left: r.right + GAP, bottom: window.innerHeight - r.bottom }
        : {
            position: 'fixed',
            right: Math.max(GAP, window.innerWidth - r.right),
            bottom: window.innerHeight - r.top + GAP,
          },
    )
  }

  const toggle = () => setOpen((o) => !o)

  return (
    <div
      ref={ref}
      className="relative inline-block"
      onClickCapture={placement === 'beside' && !open ? measure : undefined}
    >
      {trigger({ open, toggle })}
      {open && (
        <div
          style={placement === 'beside' ? fixed : undefined}
          className={cn(
            'anim-pop z-40 min-w-[200px] rounded-card border border-line bg-surface p-[6px] shadow-[0_12px_32px_-8px_rgb(45_60_35/0.22)]',
            placement === 'beside'
              ? 'w-[240px]'
              : cn('absolute top-full mt-[6px]', align === 'right' ? 'right-0' : 'left-0'),
            className,
          )}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

type MenuItemProps = { onClick: () => void; danger?: boolean; children: ReactNode }

/** Row inside a Popover menu. */
export function MenuItem({ onClick, danger, children }: MenuItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-[10px] py-[8px] text-left text-body transition-colors duration-100',
        danger ? 'text-danger hover:bg-danger-soft' : 'text-foreground-ink hover:bg-hover',
      )}
    >
      {children}
    </button>
  )
}
