import { errorMessage } from '@shared/api/client'

/** Small pieces the contractor screens share. */

export function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}

export function Loading({ what }: { what: string }) {
  return <p className="text-body text-foreground-muted">Loading {what}…</p>
}
