import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Handshake } from 'lucide-react'
import { Avatar, Badge, Card } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  listPartners,
  PARTNER_STATUS_LABEL,
  PARTNER_STATUS_TONE,
  type PartnerFilter,
  type PartnerRow,
} from '@modules/partners'

const EVERYONE: PartnerFilter = {
  q: '',
  status: [],
  label: [],
  manager: [],
  locality: [],
  pincode: [],
}
const SHOWN = 12
const PARTNER_REQUEST_ROWS = 20

function PartnerCard({ p }: { p: PartnerRow }) {
  return (
    <Card className="relative flex flex-col gap-2 transition-colors focus-within:border-brand hover:border-brand">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-subheading">
          <Avatar name={p.name} size={28} />
          {/* The whole card is the click target: the link's ::after covers it. */}
          <Link
            to={`/partners/${p.id}`}
            className="truncate outline-none after:absolute after:inset-0 after:rounded-card"
          >
            {p.name}
          </Link>
        </h3>
        <Badge tone={PARTNER_STATUS_TONE[p.status]}>{PARTNER_STATUS_LABEL[p.status]}</Badge>
      </div>
      <div className="text-caption text-foreground-muted">
        {p.code}
        {p.company ? ` · ${p.company}` : ''}
      </div>
      <div className="truncate text-caption text-foreground-muted">
        {p.phone ?? p.email ?? 'No contact details'}
      </div>
    </Card>
  )
}

/**
 * The channel partners board. It holds the "Channel partners" lead source's own card (what that
 * source spent and brought in, from the summary) and, for people who may view partners, a card for
 * each partner and broker. `reloadKey` changes after a partner is added.
 */
export default function ChannelPartnersBoard({
  reloadKey,
  sourceCards,
}: {
  reloadKey: number
  sourceCards: ReactNode[]
}) {
  const canView = useCan('partners:view')
  const list = useAsync(`marketing-partners:${canView}:${reloadKey}`, () =>
    canView ? listPartners(EVERYONE, 1, PARTNER_REQUEST_ROWS) : Promise.resolve(null),
  )
  if (!canView && sourceCards.length === 0) return null
  const page = list.data

  return (
    <section aria-label="Channel partners" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading">
          Channel partners{' '}
          <span className="text-caption font-normal text-foreground-muted">
            {page ? `${page.total} ${page.total === 1 ? 'partner' : 'partners'}` : ''}
          </span>
        </h2>
        {canView && (
          <div className="flex items-center gap-3 text-caption font-medium text-brand">
            <Link to="/partners">View all partners</Link>
            <Link to="/partners/commission-rules">Commission rules</Link>
          </div>
        )}
      </div>
      {sourceCards.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{sourceCards}</div>
      )}
      {!canView ? null : list.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load channel partners: {errorMessage(list.error)}
        </p>
      ) : !page ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading channel partners…
        </p>
      ) : page.items.length === 0 ? (
        <Card className="flex items-center gap-3 text-body text-foreground-muted">
          <Handshake size={20} aria-hidden="true" />
          No channel partners yet. Use Add channel partner to bring one in.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {page.items.slice(0, SHOWN).map((p) => (
            <PartnerCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </section>
  )
}
