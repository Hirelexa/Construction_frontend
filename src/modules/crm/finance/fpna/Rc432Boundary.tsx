import type { ReactNode } from 'react'
import { PendingNotice, QueryBoundary, type QueryState } from '@shared/planning'
import { routeMissing } from './rc432Model'

/**
 * RC4.3.2 is a proposed contract: until the backend serves an operation it answers 404 "Not Found" (the route does not exist).
 * That is shown as "waiting for the server", never as "no permission" and never as an empty list. A real answer (including a
 * 403 or a record that does not exist) is handled as everywhere else.
 */
export default function Rc432Boundary<T>({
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
  operations: readonly string[]
  isEmpty?: (d: T) => boolean
  emptyTitle?: string
  emptyHint?: string
  children: (d: T) => ReactNode
}) {
  if (routeMissing(query)) return <PendingNotice what={what} operations={operations} />
  return (
    <QueryBoundary
      query={query}
      what={what}
      operations={operations}
      isEmpty={isEmpty}
      emptyTitle={emptyTitle}
      emptyHint={emptyHint}
    >
      {children}
    </QueryBoundary>
  )
}
