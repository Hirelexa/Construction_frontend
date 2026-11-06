import { Link } from 'react-router-dom'
import { Phone, Star } from 'lucide-react'
import { Avatar, Badge } from '@shared/components'
import { ratingTone, statusTone } from '../constants'
import type { LeadStatus } from '../types'

export const Dash = () => <span className="text-foreground-muted">—</span>

export const StatusChip = ({ status }: { status: LeadStatus }) => (
  <Badge tone={statusTone(status)}>{status}</Badge>
)

export function Chips({ items }: { items: readonly string[] }) {
  if (items.length === 0) return <Dash />
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((i) => (
        <Badge key={i} tone={ratingTone(i)}>
          {i}
        </Badge>
      ))}
    </span>
  )
}

type NameCellProps = {
  name: string
  to: string
  favourite: boolean
  onCall: () => void
  onFavourite: () => void
}

/** Avatar + link; phone and star appear on row hover. */
export function NameCell({ name, to, favourite, onCall, onFavourite }: NameCellProps) {
  return (
    <span className="flex items-center gap-2">
      <Avatar name={name} />
      <Link to={to} className="font-medium text-foreground-ink hover:underline">
        {name}
      </Link>
      <span className="invisible flex gap-1 group-hover:visible focus-within:visible">
        <button
          type="button"
          aria-label={`Log a call for ${name}`}
          title="Log a call"
          onClick={onCall}
        >
          <Phone size={14} />
        </button>
        <button
          type="button"
          aria-label={favourite ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
          aria-pressed={favourite}
          onClick={onFavourite}
        >
          <Star size={14} className={favourite ? 'fill-current text-warning' : ''} />
        </button>
      </span>
    </span>
  )
}

/** Count that links to a detail tab when non-zero. */
export function CountLink({ n, to }: { n: number; to: string }) {
  return n > 0 ? (
    <Link to={to} className="text-[#2563EB] underline">
      {n}
    </Link>
  ) : (
    <span>{n}</span>
  )
}

export function OppStatusChip({ status }: { status: string }) {
  return (
    <Badge tone={status === 'Won' ? 'won' : status === 'Lost' ? 'lost' : 'info'}>{status}</Badge>
  )
}
