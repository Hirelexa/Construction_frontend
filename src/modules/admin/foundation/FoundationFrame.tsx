import type { ReactNode } from 'react'
import { Link2, type LucideIcon } from 'lucide-react'
import { Badge, InfoTip, StatTile } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { STATUS_WORDS, type PageStatus } from './foundationApi'
import { FigureCards, IconTile, InfoBox, type Tone } from './setupLook'

export type Figure = { label: string; value: string; note?: string; icon?: LucideIcon }

type FoundationFrameProps = {
  title: string
  description: string
  status: PageStatus | undefined
  figures: readonly Figure[] | undefined
  /** What the page means for the rest of the application, shown under the tables. */
  note: string
  /** Show each figure's note and the page note behind an "i" instead of as text on the page. */
  tips?: boolean
  children: ReactNode
  /** The look of the project set-up pages: icon tiles, separate figure cards, a headed note. */
  look?: 'setup'
  icon?: LucideIcon
  tone?: Tone
}

/** What every foundation page shares: its title and status, the figures at the top, a note. */
export default function FoundationFrame({
  title,
  description,
  status,
  figures,
  note,
  tips = true,
  children,
  look,
  icon,
  tone,
}: FoundationFrameProps) {
  const setup = look === 'setup'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {setup && icon && <IconTile icon={icon} tone={tone} size={40} />}
          <div>
            <h2 className="flex items-center gap-2 text-heading">
              {title}
              {tips && (
                <InfoTip text={note} label="Configuration rules and downstream dependency" />
              )}
            </h2>
            <p className="text-body text-foreground-muted">{description}</p>
          </div>
        </div>
        {status && (
          <Badge
            tone={status === 'complete' ? 'success' : status === 'in_progress' ? 'info' : 'neutral'}
          >
            {STATUS_WORDS[status]}
          </Badge>
        )}
      </div>
      {figures &&
        (setup ? (
          <FigureCards figures={figures} noteAsTip={tips} />
        ) : (
          <div
            className={cn(
              'grid grid-cols-2',
              figures.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
            )}
          >
            {figures.map((f) => (
              <StatTile
                key={f.label}
                label={f.label}
                value={f.value}
                note={f.note}
                dot={false}
                noteAsTip={tips}
              />
            ))}
          </div>
        ))}
      {children}
      {tips ? null : setup ? (
        <InfoBox title="Configuration rules & downstream dependency">{note}</InfoBox>
      ) : (
        <div className="flex gap-2 rounded-control bg-info-soft px-3 py-2 text-caption text-info">
          <Link2 size={16} className="mt-[2px] shrink-0" />
          <p>{note}</p>
        </div>
      )}
    </div>
  )
}
