import { useState, type ReactNode } from 'react'
import { Download, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState, SearchField, Select, useToast } from '@shared/components'
import type { Row } from '@modules/admin/foundation/foundationApi'
import RecordDrawer from '@modules/admin/foundation/RecordDrawer'
import { labelOf, toneOf, type Context, type Register } from '@modules/admin/foundation/registers'
import { loadAll, loadPage } from './feasibilityApi'
import { InlineShimmer, TableShimmer } from '@shared/components/LoadingShimmer'

const PAGE = 10
const ALL = 'All statuses'
const NO_CONTEXT: Context = { parcels: [], approvals: [] }

const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type BudgetTableProps = {
  projectId: string
  spec: Register
  /** Only the lines of this budget version, when set. */
  versionId?: string
  /** Extra filters and actions, shown beside the search. */
  tools?: ReactNode
  /** Bumped by the page to load the rows again (after a seed, say). */
  refresh?: number
  onChanged: () => void
}

/**
 * The register table of the foundation pages (search, status filter, 10 a page, CSV, drawer), with
 * the budget-version filter the planning registers take.
 */
export default function BudgetTable({
  projectId,
  spec,
  versionId = '',
  tools,
  refresh = 0,
  onChanged,
}: BudgetTableProps) {
  const toast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const query = { q: text.trim(), status, budget_version_id: versionId }
  const loaded = useAsync(
    `planning:${projectId}:${spec.path}:${query.q}:${status}:${versionId}:${page}:${version}:${refresh}`,
    () => loadPage(projectId, spec.path, query, PAGE, page * PAGE),
  )
  const data = loaded.data
  const total = data?.total ?? 0
  const last = Math.max(0, Math.ceil(total / PAGE) - 1)
  const filtered = query.q !== '' || status !== ''

  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  const exportCsv = async () => {
    try {
      const rows = await loadAll(projectId, spec.path, query)
      const head = spec.columns.map((c) => cell(c.label)).join(',')
      const lines = rows.map((row) =>
        spec.columns
          .map((c) =>
            cell([c.text(row, NO_CONTEXT), c.sub?.(row, NO_CONTEXT)].filter(Boolean).join(' — ')),
          )
          .join(','),
      )
      download(`${spec.title}.csv`, [head, ...lines].join('\n'))
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">{spec.title}</h3>
          <p className="text-caption text-foreground-muted">
            {data ? (
              `${total} ${total === 1 ? 'record' : 'records'}`
            ) : loaded.error === undefined ? (
              <InlineShimmer label="Loading record count" className="h-3 w-16" />
            ) : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void exportCsv()}>
            <Download size={14} className="mr-1" /> Export CSV
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} className="mr-1" /> {spec.add}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField
          className="max-w-[260px] flex-1"
          placeholder="Search records..."
          aria-label={`Search ${spec.title.toLowerCase()}`}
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
        {spec.statuses && (
          <Select
            className="max-w-[180px]"
            aria-label="Filter by status"
            options={[ALL, ...spec.statuses.map(([, label]) => label)]}
            value={status ? labelOf(spec.statuses, status) : ALL}
            onChange={(e) => {
              setStatus(spec.statuses?.find(([, label]) => label === e.target.value)?.[0] ?? '')
              setPage(0)
            }}
          />
        )}
        {tools}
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

      {loaded.error !== undefined && !data ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the records. {errorMessage(loaded.error)}
        </p>
      ) : !data ? (
        <TableShimmer label={`Loading ${spec.title.toLowerCase()}`} columns={spec.columns.length} />
      ) : total === 0 ? (
        <EmptyState
          title={filtered ? 'No records found' : `No ${spec.title.toLowerCase()} yet`}
          description={
            filtered ? 'Try clearing the filters.' : `Use “${spec.add}” to add the first one.`
          }
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table aria-label={spec.title} className="w-full min-w-[720px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {spec.columns.map((c) => (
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
                    {spec.columns.map((c, i) => (
                      <td key={c.label} className="px-4 py-3">
                        {c.status ? (
                          <Badge tone={toneOf(c.status(row))}>{c.text(row, NO_CONTEXT)}</Badge>
                        ) : (
                          <>
                            <div className={i === 0 ? 'text-subheading' : undefined}>
                              {c.text(row, NO_CONTEXT)}
                            </div>
                            {c.sub?.(row, NO_CONTEXT) && (
                              <div className="text-caption text-foreground-muted">
                                {c.sub(row, NO_CONTEXT)}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      <Button
                        size="sm"
                        aria-label={`View or edit ${spec.noun} ${String(row.code ?? row.category ?? '')}`.trim()}
                        onClick={() => setEditing(row)}
                      >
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
              <Button size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Previous
              </Button>
              <Button size="sm" disabled={page >= last} onClick={() => setPage(page + 1)}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {editing !== null && (
        <RecordDrawer
          projectId={projectId}
          spec={
            editing === 'new' && versionId
              ? { ...spec, defaults: { ...spec.defaults, budget_version_id: versionId } }
              : spec
          }
          ctx={NO_CONTEXT}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
    </div>
  )
}
