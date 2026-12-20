import { useId, useState } from 'react'
import { Info } from 'lucide-react'
import { cn } from '../utils/cn'

/**
 * A small "i" that shows its text on hover, on keyboard focus or on a tap, so an explanation is
 * at hand without taking a line of the page. `label` names the button for screen readers.
 */
export default function InfoTip({
  text,
  label = 'More information',
  align = 'start',
  size = 14,
}: {
  text: string
  label?: string
  /** Which edge of the button the bubble lines up with. */
  align?: 'start' | 'end'
  size?: number
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
        className="inline-flex cursor-pointer items-center justify-center rounded-full text-foreground-muted transition-colors hover:text-brand focus-visible:text-brand focus-visible:outline-none"
      >
        <Info size={size} strokeWidth={2} aria-hidden="true" />
      </button>
      {/* Always in the page (so the button is described), shown only while open. */}
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className={cn(
          'absolute top-full z-40 mt-[6px] w-max max-w-[280px] rounded-control border border-line bg-surface px-3 py-2 text-caption font-normal normal-case leading-snug text-foreground-body shadow-[0_8px_24px_-8px_#0f172a40]',
          align === 'end' ? 'right-0' : 'left-0',
        )}
      >
        {text}
      </span>
    </span>
  )
}
