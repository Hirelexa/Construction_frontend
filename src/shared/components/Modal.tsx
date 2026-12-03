import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../utils/cn'
import Button from './Button'

type OverlayProps = {
  open: boolean
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  className?: string
  /**
   * Whether a click on the dimmed area outside the panel closes it. It does by default. Turn it off
   * for a dialog that must be answered with its buttons (a delete or a cancel), or while it is
   * saving or uploading, so a stray click cannot cut it short.
   */
  closeOnBackdrop?: boolean
}

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
}

/**
 * Closing by a click outside the panel. The press and the release must both land on the dimmed area
 * itself, so selecting text in a field and letting go outside does not close anything, and a click
 * inside a panel stacked on top never reaches the one below. With `ask`, a panel with unsaved work
 * asks before closing, so it is not lost by accident.
 *
 * Unsaved work is a field typed or chosen in that is still on screen. A form that was saved and
 * closed (or a dialog opened on top and closed again) has left the screen, so it no longer counts;
 * nor do controls inside an element marked `data-saves-itself`, which save as soon as they are
 * used (a checkbox that records a signature, an upload that starts on its own).
 */
function useBackdrop(onClose: () => void, enabled: boolean, ask: boolean) {
  const pressedOnBackdrop = useRef(false)
  // The fields edited while open. Bounded by the fields of one panel; emptied on every close.
  const edited = useRef(new Set<Element>())
  const [asking, setAsking] = useState(false)
  const close = () => {
    edited.current.clear()
    onClose()
  }
  const unsaved = () => [...edited.current].some((field) => field.isConnected)
  return {
    asking,
    keep: () => setAsking(false),
    discard: () => (setAsking(false), close()),
    // On the dimmed area.
    backdrop: {
      onMouseDown: (e: React.MouseEvent) => {
        pressedOnBackdrop.current = e.target === e.currentTarget
      },
      onClick: (e: React.MouseEvent) => {
        const outside = pressedOnBackdrop.current && e.target === e.currentTarget
        pressedOnBackdrop.current = false
        if (!enabled || !outside) return
        if (ask && unsaved()) setAsking(true)
        else close()
      },
    },
    // On the panel itself.
    panel: {
      onInput: (e: React.FormEvent<HTMLElement>) => {
        const field = e.target as Element
        if (!field.closest('[data-saves-itself]')) edited.current.add(field)
      },
    },
  }
}

function DiscardPrompt({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-overlay p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Discard your changes?"
        className="w-full max-w-[360px] rounded-[14px] bg-surface p-5 shadow-[0_24px_48px_-12px_rgb(45_60_35/0.25)]"
      >
        <h3 className="text-subheading text-foreground-ink">Discard your changes?</h3>
        <p className="mt-1 text-body text-foreground-muted">
          What you entered here has not been saved.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={onKeep}>Keep editing</Button>
          <Button variant="primary" className="bg-danger border-danger" onClick={onDiscard}>
            Discard
          </Button>
        </div>
      </div>
    </div>
  )
}

function Panel({
  title,
  subtitle,
  onClose,
  children,
  footer,
  className,
  onInput,
}: Omit<OverlayProps, 'open' | 'closeOnBackdrop'> & {
  onInput?: (e: React.FormEvent<HTMLElement>) => void
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onInput={onInput}
      className={cn(
        'flex max-h-full flex-col overflow-hidden bg-surface shadow-[0_24px_48px_-12px_rgb(45_60_35/0.25)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
        <div className="min-w-0">
          <h2 className="text-heading text-foreground-ink">{title}</h2>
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

/**
 * Overlays are drawn at the end of <body>: inside a sticky or scrolling panel (the inventory's
 * flat panel, for one) their z-index would otherwise be trapped under the top bar.
 */
const onTop = (overlay: ReactNode) => createPortal(overlay, document.body)

/** Centered dialog. A click outside it closes it, unless `closeOnBackdrop` is off. */
export function Modal({ closeOnBackdrop = true, ...props }: OverlayProps) {
  useEscape(props.open, props.onClose)
  const outside = useBackdrop(props.onClose, closeOnBackdrop, false)
  if (!props.open) return null
  return onTop(
    <div
      {...outside.backdrop}
      className="anim-fade fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-[1px]"
    >
      <Panel
        {...props}
        className={cn('anim-pop max-h-[90vh] w-full max-w-[560px] rounded-[14px]', props.className)}
      />
    </div>,
  )
}

/**
 * Right-side drawer, the form panel. A click outside it closes it, unless `closeOnBackdrop` is off;
 * if something was typed or chosen in it, it asks before discarding.
 */
export function Drawer({ closeOnBackdrop = true, ...props }: OverlayProps) {
  useEscape(props.open, props.onClose)
  const outside = useBackdrop(props.onClose, closeOnBackdrop, true)
  if (!props.open) return null
  return onTop(
    <div
      {...outside.backdrop}
      className="anim-fade fixed inset-0 z-50 flex justify-end bg-overlay backdrop-blur-[1px]"
    >
      <Panel
        {...props}
        {...outside.panel}
        className={cn(
          'anim-slide h-full w-full max-w-[480px] sm:rounded-l-[14px]',
          props.className,
        )}
      />
      {outside.asking && <DiscardPrompt onKeep={outside.keep} onDiscard={outside.discard} />}
    </div>,
  )
}
