import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../utils/cn'

type PopoverProps = {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  className?: string
}

/** Click-triggered floating panel that closes on outside click / Escape. */
export default function Popover({ trigger, children, align = 'left', className }: PopoverProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative inline-block">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          className={cn(
            'anim-pop absolute top-full z-40 mt-[6px] min-w-[200px] rounded-card border border-line bg-surface p-[6px] shadow-[0_12px_32px_-8px_rgb(45_60_35/0.22)]',
            align === 'right' ? 'right-0' : 'left-0',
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
