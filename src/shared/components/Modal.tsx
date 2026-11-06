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
      className={cn('flex max-h-full flex-col bg-surface shadow-lg', className)}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-card py-[14px]">
        <div>
          <h2 className="text-heading text-foreground-ink">{title}</h2>
          {subtitle && <p className="text-desc text-foreground-muted">{subtitle}</p>}
        </div>
        <button type="button" aria-label="Close" title="Close" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-card">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-card py-[12px]">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4">
      <Panel {...props} className={cn('w-full max-w-[560px] rounded-[10px]', props.className)} />
    </div>
  )
}

/** Right-side drawer. */
export function Drawer(props: OverlayProps) {
  useEscape(props.open, props.onClose)
  if (!props.open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-overlay">
      <Panel {...props} className={cn('h-full w-full max-w-[420px]', props.className)} />
    </div>
  )
}
