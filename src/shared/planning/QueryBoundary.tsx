import type { ReactNode } from 'react'
import { Button, Card, EmptyState } from '@shared/components'
import { ApiError, errorMessage } from '../api/client'
import type { QueryState } from './useRc2Query'
import type { SpcfProject } from './useSpcfProject'

export function PendingNotice({
  what,
  operations,
}: {
  what: string
  operations?: readonly string[]
}) {
  return (
    <div
      role="status"
      className="rounded-card border border-dashed border-line-input bg-surface px-4 py-6 text-center"
    >
      <h3 className="text-subheading text-foreground-ink">{what} is waiting for the server</h3>
      <p className="mx-auto mt-1 max-w-[520px] text-desc text-foreground-muted">
        The backend has not confirmed support for this yet, so nothing is shown rather than guessed
        figures.
        {operations?.length ? ` Needs: ${operations.join(', ')}.` : ''}
      </p>
    </div>
  )
}

/** Handles project resolution and every non-ready query state with one consistent look. */
export function ProjectBoundary({
  project,
  children,
}: {
  project: SpcfProject
  children: (projectId: string) => ReactNode
}) {
  if (project.status === 'loading')
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading project…
        </p>
      </Card>
    )
  if (project.status === 'no-project')
    return (
      <EmptyState
        title="This project is not set up on the server yet"
        description="Ask an administrator to create it first."
      />
    )
  if (project.status === 'error')
    return <EmptyState title="Could not load the project" description={project.message} />
  return <>{children(project.projectId)}</>
}

export function QueryBoundary<T>({
  query,
  what,
  operations,
  isEmpty,
  emptyTitle,
  emptyHint,
  children,
}: {
  query: QueryState<T>
  what: string
  operations?: readonly string[]
  isEmpty?: (data: T) => boolean
  emptyTitle?: string
  emptyHint?: string
  children: (data: T) => ReactNode
}) {
  switch (query.status) {
    case 'idle':
    case 'loading':
      return query.data !== undefined ? (
        <>{children(query.data)}</>
      ) : (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading {what.toLowerCase()}…
          </p>
        </Card>
      )
    case 'pending':
      return <PendingNotice what={what} operations={operations} />
    case 'denied':
      return (
        <EmptyState
          title={`You cannot open ${what.toLowerCase()}`}
          description="Your role does not include this, or the record is outside your scope."
        />
      )
    case 'error':
      return (
        <div role="alert" className="rounded-card border border-danger/30 bg-danger-soft px-4 py-4">
          <p className="text-body text-foreground-ink">{errorMessage(query.error)}</p>
          {query.error instanceof ApiError && query.error.requestId && (
            <p className="mt-1 text-caption text-foreground-muted">
              Request ID {query.error.requestId}
            </p>
          )}
          <Button size="sm" className="mt-3" onClick={query.reload}>
            Retry
          </Button>
        </div>
      )
    case 'ready':
      return isEmpty?.(query.data) ? (
        <EmptyState title={emptyTitle ?? `No ${what.toLowerCase()} yet`} description={emptyHint} />
      ) : (
        <>{children(query.data)}</>
      )
  }
}
