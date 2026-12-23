import type { ReactNode } from 'react'
import { Link2, type LucideIcon } from 'lucide-react'
import { InfoTip } from '@shared/components'
import { cn } from '@shared/utils/cn'

/**
 * The look of the project set-up pages (General Information, Land, Legal, Approvals): a coloured
 * icon tile at the head of each card, separate figure cards, and a note about what the page feeds.
 * Only those pages use it; the pages built on the same components elsewhere keep their own look.
 */
export type Tone = 'blue' | 'green' | 'purple' | 'orange' | 'teal'

const TONE: Record<Tone, string> = {
  blue: 'bg-pale text-brand',
  green: 'bg-success-soft text-success',
  purple: 'bg-info-soft text-info',
  orange: 'bg-warning-soft text-warning',
  teal: 'bg-neutral-soft text-brand-dark',
}

/** The order the four figure cards of a page are tinted in. */
const FIGURE_TONES: readonly Tone[] = ['blue', 'green', 'purple', 'orange']

export function IconTile({
  icon: Icon,
  tone = 'blue',
  size = 36,
}: {
  icon: LucideIcon
  tone?: Tone
  size?: number
}) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn('flex shrink-0 items-center justify-center rounded-[10px]', TONE[tone])}
    >
      <Icon size={Math.round(size * 0.5)} />
    </span>
  )
}

/** The head of a card: its icon tile, a title with a line under it, and actions at the right. */
export function CardHeader({
  icon,
  tone,
  title,
  subtitle,
  actions,
  className,
}: {
  icon: LucideIcon
  tone?: Tone
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <IconTile icon={icon} tone={tone} />
      <div className="min-w-0 flex-1">
        <h3 className="text-subheading">{title}</h3>
        {subtitle && <p className="text-caption text-foreground-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export type SetupFigure = { label: string; value: string; note?: string; icon?: LucideIcon }

/** Four figure cards, each with its own icon tile, a large value and a note. */
export function FigureCards({
  figures,
  noteAsTip = false,
}: {
  figures: readonly SetupFigure[]
  noteAsTip?: boolean
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-3',
        figures.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
      )}
    >
      {figures.map((f, i) => (
        <div
          key={f.label}
          className="min-w-0 rounded-card border border-line bg-surface px-4 py-3 shadow-sm"
        >
          <div className="flex items-center gap-2 text-caption font-semibold text-foreground-muted">
            {f.icon && (
              <IconTile icon={f.icon} tone={FIGURE_TONES[i % FIGURE_TONES.length]} size={30} />
            )}
            <span className="truncate">{f.label}</span>
            {noteAsTip && f.note && (
              <InfoTip text={f.note} label={`${f.label} information`} size={13} />
            )}
          </div>
          <div className="mt-2 text-stat tabular-nums text-foreground-ink">{f.value}</div>
          {f.note && !noteAsTip && (
            <div className="mt-[2px] text-caption text-foreground-muted">{f.note}</div>
          )}
        </div>
      ))}
    </div>
  )
}

/** What the page means for the rest of the application, with a heading. */
export function InfoBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 rounded-card border border-line bg-info-soft px-4 py-3 text-caption text-info">
      <Link2 size={18} className="mt-[2px] shrink-0" />
      <div>
        <strong className="mb-1 block text-body">{title}</strong>
        {children}
      </div>
    </div>
  )
}
