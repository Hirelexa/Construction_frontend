import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { listPartners, type PartnerFilter } from '@modules/partners'

const EVERYONE: PartnerFilter = {
  q: '',
  status: [],
  label: [],
  manager: [],
  locality: [],
  pincode: [],
}

/**
 * The channel partners group. It holds the "Channel partners" lead source's own card (what that
 * source spent and brought in, from the summary). The partners themselves are not listed here:
 * they are on the Partners page, one link away, so this page stays about where leads come from.
 */
export default function ChannelPartnersBoard({ sourceCards }: { sourceCards: ReactNode[] }) {
  const canView = useCan('partners:view')
  // One row is asked for only to learn how many partners there are.
  const count = useAsync(`marketing-partners:${canView}`, () =>
    canView ? listPartners(EVERYONE, 1, 1) : Promise.resolve(null),
  )
  if (!canView && sourceCards.length === 0) return null
  const total = count.data?.total

  return (
    <section aria-label="Channel partners" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-heading">
          Channel partners{' '}
          <span className="text-caption font-normal text-foreground-muted">
            {total === undefined ? '' : `${total} ${total === 1 ? 'partner' : 'partners'}`}
          </span>
        </h2>
        {canView && (
          <div className="flex items-center gap-3 text-caption font-medium text-brand">
            <Link to="/crm/partners">View all partners</Link>
            <Link to="/crm/partners/commission-rules">Commission rules</Link>
          </div>
        )}
      </div>
      {sourceCards.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{sourceCards}</div>
      )}
    </section>
  )
}
