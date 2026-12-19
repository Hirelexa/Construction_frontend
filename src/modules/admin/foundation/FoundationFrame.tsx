import type { ReactNode } from 'react'
import { Link2 } from 'lucide-react'
import { Badge, StatTile } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { STATUS_WORDS, type PageStatus } from './foundationApi'

export type Figure = { label: string; value: string; note?: string }

type FoundationFrameProps = {
  title: string
  description: string
  status: PageStatus | undefined
  figures: readonly Figure[] | undefined
  /** What the page means for the rest of the application, shown under the tables. */
  note: string
  children: ReactNode
}

/** What every foundation page shares: its title and status, the figures at the top, a note. */
export default function FoundationFrame({
  title,
  description,
  status,
  figures,
  note,
  children,
}: FoundationFrameProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-heading">{title}</h2>
          <p className="text-body text-foreground-muted">{description}</p>
        </div>
        {status && (
          <Badge
            tone={status === 'complete' ? 'success' : status === 'in_progress' ? 'info' : 'neutral'}
          >
            {STATUS_WORDS[status]}
          </Badge>
        )}
      </div>
      {figures && (
        <div
          className={cn(
            'grid grid-cols-2',
            figures.length > 4 ? 'lg:grid-cols-3' : 'lg:grid-cols-4',
          )}
        >
          {figures.map((f) => (
            <StatTile key={f.label} label={f.label} value={f.value} note={f.note} dot={false} />
          ))}
        </div>
      )}
      {children}
      <div className="flex gap-2 rounded-control bg-info-soft px-3 py-2 text-caption text-info">
        <Link2 size={16} className="mt-[2px] shrink-0" />
        <p>{note}</p>
      </div>
    </div>
  )
}
