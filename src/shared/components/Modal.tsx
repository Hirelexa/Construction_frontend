import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '../utils/cn'

type OverlayProps = {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  className?: string
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
}

function Panel({
  title,
  subtitle,
  onClose,
  children,
  footer,
  className,
}: Omit<OverlayProps, 'open'>) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={cn(
        'flex max-h-full flex-col overflow-hidden bg-surface shadow-[0_24px_48px_-12px_rgb(45_60_35/0.25)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 className="text-[17px] leading-[24px] font-semibold text-foreground-ink">{title}</h2>
          {subtitle && <p className="mt-[2px] text-desc text-foreground-muted">{subtitle}</p>}
        </div>
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={onClose}
          className="-mr-2 flex h-[32px] w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-control text-foreground-muted transition-colors hover:bg-hover hover:text-foreground-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
        >
          <X size={18} />
        </button>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-6 py-3">
          {footer}
        </div>
      )}
    </div>
  )
}

/** Centered dialog. */
export function Modal(props: OverlayProps) {
  useEscape(props.open, props.onClose)
  if (!props.open) return null
  return (
    <div className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-[1px]">
      <Panel
        {...props}
        className={cn('anim-pop max-h-[90vh] w-full max-w-[560px] rounded-[14px]', props.className)}
      />
    </div>
  )
}

/** Right-side drawer. */
export function Drawer(props: OverlayProps) {
  useEscape(props.open, props.onClose)
  if (!props.open) return null
  return (
    <div className="anim-fade fixed inset-0 z-50 flex justify-end bg-overlay backdrop-blur-[1px]">
      <Panel
        {...props}
        className={cn(
          'anim-slide h-full w-full max-w-[480px] sm:rounded-l-[14px]',
          props.className,
        )}
      />
    </div>
  )
}
