import { useState, type ReactNode } from 'react'
import { Download, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Badge, Button, Card, EmptyState, SearchField, Select, useToast } from '@shared/components'
import type { BadgeTone } from '@shared/components'
import { labelOf, type Option } from '@modules/admin/foundation/registers'
import { InlineShimmer, TableShimmer } from '@shared/components/LoadingShimmer'

const PAGE = 10
const ALL = 'All statuses'

export type TableColumn<T> = {
  label: string
  text: (row: T) => string
  sub?: (row: T) => string
  /** Drawn as a pill of this tone. */
  tone?: (row: T) => BadgeTone
}

type ClientTableProps<T> = {
  title: string
  /** "Add charge"; left out for no add button. */
  add?: string
  onAdd?: () => void
  /** Another button next to the add button. */
  extra?: ReactNode
  rows: readonly T[] | undefined
  error?: unknown
  keyOf: (row: T) => string
  columns: readonly TableColumn<T>[]
  statuses?: readonly Option[]
  statusOf?: (row: T) => string
  actions: (row: T) => ReactNode
}

const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * A register whose rows are all loaded at once (a configuration's charges, the mortgages with their
 * units): the same search, status filter, paging and export as the foundation's RegisterTable, but
 * the rows and the drawer belong to the page.
 */
export default function ClientTable<T>({
  title,
  add,
  onAdd,
  extra,
  rows,
  error,
  keyOf,
  columns,
  statuses,
  statusOf,
  actions,
}: ClientTableProps<T>) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const q = text.trim().toLowerCase()
  const line = (row: T) =>
    columns
      .map((c) => [c.text(row), c.sub?.(row)].filter(Boolean).join(' '))
      .join(' ')
      .toLowerCase()
  const found = (rows ?? []).filter(
    (row) => (!q || line(row).includes(q)) && (!status || statusOf?.(row) === status),
  )
  const total = found.length
  const last = Math.max(0, Math.ceil(total / PAGE) - 1)
  const shown = Math.min(page, last)
  const filtered = q !== '' || status !== ''

  const exportCsv = () => {
    try {
      const head = columns.map((c) => cell(c.label)).join(',')
      const lines = found.map((row) =>
        columns.map((c) => cell([c.text(row), c.sub?.(row)].filter(Boolean).join(' — '))).join(','),
      )
      download(`${title}.csv`, [head, ...lines].join('\n'))
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">{title}</h3>
          <p className="text-caption text-foreground-muted">
            {rows ? (
              `${rows.length} ${rows.length === 1 ? 'record' : 'records'}`
            ) : error === undefined ? (
              <InlineShimmer label="Loading record count" className="h-3 w-16" />
            ) : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={exportCsv}>
            <Download size={14} className="mr-1" /> Export CSV
          </Button>
          {extra}
          {add && onAdd && (
            <Button size="sm" variant="primary" onClick={onAdd}>
              <Plus size={14} className="mr-1" /> {add}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="max-w-[260px] flex-1"
          placeholder="Search records..."
          aria-label={`Search ${title.toLowerCase()}`}
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setPage(0)
          }}
          onClear={() => {
            setText('')
            setPage(0)
          }}
        />
        {statuses && (
          <Select
            className="max-w-[180px]"
            aria-label="Filter by status"
            options={[ALL, ...statuses.map(([, label]) => label)]}
            value={status ? labelOf(statuses, status) : ALL}
            onChange={(e) => {
              setStatus(statuses.find(([, label]) => label === e.target.value)?.[0] ?? '')
              setPage(0)
            }}
          />
        )}
        <Button
          size="sm"
          disabled={!filtered}
          onClick={() => {
            setText('')
            setStatus('')
            setPage(0)
          }}
        >
          Clear filters
        </Button>
      </div>

      {error !== undefined && !rows ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the records. {errorMessage(error)}
        </p>
      ) : !rows ? (
        <TableShimmer label={`Loading ${title.toLowerCase()}`} columns={columns.length} />
      ) : total === 0 ? (
        <EmptyState
          title={filtered ? 'No records found' : `No ${title.toLowerCase()} yet`}
          description={
            filtered
              ? 'Try clearing the filters.'
              : add
                ? `Use “${add}” to add the first one.`
                : undefined
          }
        />
      ) : (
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
                {found.slice(shown * PAGE, (shown + 1) * PAGE).map((row) => (
                  <tr key={keyOf(row)} className="border-b border-line">
                    {columns.map((c, i) => (
                      <td key={c.label} className="px-4 py-3">
                        {c.tone ? (
                          <Badge tone={c.tone(row)}>{c.text(row)}</Badge>
                        ) : (
                          <>
                            <div className={i === 0 ? 'text-subheading' : undefined}>
                              {c.text(row)}
                            </div>
                            {c.sub?.(row) && (
                              <div className="text-caption text-foreground-muted">{c.sub(row)}</div>
                            )}
                          </>
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">{actions(row)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-line px-4 py-2 text-caption text-foreground-muted">
            <span>
              Showing {shown * PAGE + 1}–{Math.min((shown + 1) * PAGE, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button size="sm" disabled={shown === 0} onClick={() => setPage(shown - 1)}>
                Previous
              </Button>
              <Button size="sm" disabled={shown >= last} onClick={() => setPage(shown + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
