import type { ReactNode } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, Card, EmptyState } from '@shared/components'
import { PAGE } from './inventoryLogic'
import { TableShimmer } from '@shared/components/LoadingShimmer'

export type Col<T> = { label: string; render: (row: T) => ReactNode }

type PagedTableProps<T extends { id: string }> = {
  title: string
  columns: readonly Col<T>[]
  data: { items: T[]; total: number } | undefined
  error: unknown
  page: number
  onPage: (page: number) => void
  filtered: boolean
  emptyTitle: string
  emptyHint: string
  /** The accessible name of a row's open button. */
  openLabel: (row: T) => string
  onOpen: (row: T) => void
}

/**
 * The table body of a register, in the look of the Project foundation registers: a card with
 * the rows, a "View / edit" action per row and paging below. Search, filters and actions sit
 * above it in the caller.
 */
export default function PagedTable<T extends { id: string }>({
  title,
  columns,
  data,
  error,
  page,
  onPage,
  filtered,
  emptyTitle,
  emptyHint,
  openLabel,
  onOpen,
}: PagedTableProps<T>) {
  const total = data?.total ?? 0
  const last = Math.max(0, Math.ceil(total / PAGE) - 1)
  if (error !== undefined && !data)
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the records. {errorMessage(error)}
      </p>
    )
  if (!data)
    return <TableShimmer label={`Loading ${title.toLowerCase()}`} columns={columns.length} />
  if (total === 0)
    return (
      <EmptyState
        title={filtered ? 'No records found' : emptyTitle}
        description={filtered ? 'Try clearing the filters.' : emptyHint}
      />
    )
  return (
    <Card padded={false} className="overflow-hidden">
      <div className="thin-scroll overflow-x-auto">
        <table aria-label={title} className="w-full min-w-[720px] text-left text-body">
          <thead>
            <tr className="text-label uppercase text-foreground-muted">
              {columns.map((c) => (
                <th key={c.label} className="border-b border-line px-4 py-2 font-medium">
                  {c.label}
                </th>
              ))}
              <th className="border-b border-line px-4 py-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((row) => (
              <tr key={row.id} className="border-b border-line">
                {columns.map((c) => (
                  <td key={c.label} className="px-4 py-3">
                    {c.render(row)}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <Button size="sm" aria-label={openLabel(row)} onClick={() => onOpen(row)}>
                    View / edit
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2 text-caption text-foreground-muted">
        <span>
          Showing {page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of {total}
        </span>
        <div className="flex gap-2">
          <Button size="sm" disabled={page === 0} onClick={() => onPage(page - 1)}>
            Previous
          </Button>
          <Button size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>
            Next
          </Button>
        </div>
      </div>
    </Card>
  )
}

/** Two lines: the main text and a smaller one under it. */
export function TwoLines({ main, sub, strong }: { main: string; sub?: string; strong?: boolean }) {
  return (
    <>
      <div className={strong ? 'text-subheading' : undefined}>{main}</div>
      {sub && <div className="text-caption text-foreground-muted">{sub}</div>}
    </>
  )
}
