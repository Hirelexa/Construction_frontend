import { errorMessage } from '@shared/api/client'
import { PageShimmer } from '../../TableShimmer'

/** Small pieces the contractor screens share. */

export function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}

export function Loading({ what }: { what: string }) {
  return <PageShimmer label={`Loading ${what}…`} header kpis={3} rows={4} />
}
