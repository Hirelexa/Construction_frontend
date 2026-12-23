import { useState, type ReactNode } from 'react'
import { ChevronRight, Download, Plus, type LucideIcon } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState, SearchField, Select, useToast } from '@shared/components'
import { InlineShimmer, TableShimmer } from '@shared/components/LoadingShimmer'
import { loadAllRows, loadRegister, type Row } from './foundationApi'
import RecordDrawer from './RecordDrawer'
import { labelOf, toneOf, type Context, type Register } from './registers'
import { CardHeader, type Tone } from './setupLook'

const PAGE = 10
const ALL = 'All statuses'

/** A CSV cell: quoted, with quotes doubled. */
const cell = (text: string): string => `"${text.replaceAll('"', '""')}"`

function download(name: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type RegisterTableProps = {
  projectId: string
  spec: Register
  ctx: Context
  /** Called after a record was added, changed or removed, so the page's figures can follow. */
  onChanged: () => void
  /** The look of the project set-up pages: one card holding the tabs, the header, the table. */
  look?: 'setup'
  /** The tabs of the page, drawn at the top of the card. */
  tabs?: ReactNode
  icon?: LucideIcon
  tone?: Tone
  /** Show the records only: nothing is added, changed or removed from here. */
  readOnly?: boolean
}

/** One register: search, a status filter, paging, export, and a drawer to add or change a record. */
export default function RegisterTable({
  projectId,
  spec,
  ctx,
  onChanged,
  look,
  tabs,
  icon,
  tone,
  readOnly = false,
}: RegisterTableProps) {
  const setup = look === 'setup'
  const toast = useToast()
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const query = { q: text.trim(), status }
  const loaded = useAsync(
    `register:${projectId}:${spec.path}:${query.q}:${status}:${page}:${version}`,
    () => loadRegister(projectId, spec.path, query, PAGE, page * PAGE),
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
      const rows = await loadAllRows(projectId, spec.path, query)
      const head = spec.columns.map((c) => cell(c.label)).join(',')
      const lines = rows.map((row) =>
        spec.columns
          .map((c) => cell([c.text(row, ctx), c.sub?.(row, ctx)].filter(Boolean).join(' — ')))
          .join(','),
      )
      download(`${spec.title}.csv`, [head, ...lines].join('\n'))
      toast('CSV exported')
    } catch (e) {
      toast(errorMessage(e))
    }
  }

  const actions = (
    <>
      <Button size="sm" onClick={() => void exportCsv()}>
        <Download size={14} className="mr-1" /> Export CSV
      </Button>
      {!readOnly && (
        <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
          <Plus size={14} className="mr-1" /> {spec.add}
        </Button>
      )}
    </>
  )
  const count = data ? (
    `${total} ${total === 1 ? 'record' : 'records'}`
  ) : loaded.error === undefined ? (
    <InlineShimmer label={`Loading ${spec.title.toLowerCase()} count`} className="h-3 w-16" />
  ) : null

  const toolbar = (
    <div
      className={
        setup
          ? 'flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5'
          : 'flex flex-wrap items-center gap-2'
      }
    >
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
  )

  const table = data && total > 0 && (
    <>
      <div className="thin-scroll overflow-x-auto">
        <table aria-label={spec.title} className="w-full min-w-[720px] text-left text-body">
          <thead>
            <tr
              className={
                setup
                  ? 'bg-neutral-soft text-caption font-semibold text-foreground-muted'
                  : 'text-label uppercase text-foreground-muted'
              }
            >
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
              <tr
                key={row.id}
                className={setup ? 'border-b border-line hover:bg-hover' : 'border-b border-line'}
              >
                {spec.columns.map((c, i) => (
                  <td key={c.label} className="px-4 py-3">
                    {c.status ? (
                      <>
                        <Badge tone={toneOf(c.status(row))}>{c.text(row, ctx)}</Badge>
                        {c.sub?.(row, ctx) && (
                          <div className="mt-1 text-caption text-foreground-muted">
                            {c.sub(row, ctx)}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div className={i === 0 ? 'text-subheading' : undefined}>
                          {c.text(row, ctx)}
                        </div>
                        {c.sub?.(row, ctx) && (
                          <div className="text-caption text-foreground-muted">
                            {c.sub(row, ctx)}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <Button
                    size="sm"
                    aria-label={`${readOnly ? 'View' : 'View or edit'} ${spec.noun} ${String(row.code ?? '')}`.trim()}
                    onClick={() => setEditing(row)}
                  >
                    {readOnly ? 'View' : 'View / edit'}{' '}
                    {setup && <ChevronRight size={12} className="ml-1" />}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2 text-caption text-foreground-muted">
        <span>
          Showing {total === 0 ? 0 : page * PAGE + 1}–{Math.min((page + 1) * PAGE, total)} of{' '}
          {total}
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
    </>
  )

  const states =
    loaded.error !== undefined && !data ? (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the records. {errorMessage(loaded.error)}
      </p>
    ) : !data ? (
      <TableShimmer
        label={`Loading ${spec.title.toLowerCase()}`}
        columns={spec.columns.length + 1}
      />
    ) : total === 0 ? (
      <EmptyState
        title={filtered ? 'No records found' : `No ${spec.title.toLowerCase()} yet`}
        description={
          filtered
            ? 'Try clearing the filters.'
            : readOnly
              ? 'Records are added in Project setup.'
              : `Use “${spec.add}” to add the first one.`
        }
      />
    ) : null

  const drawer = editing !== null && (
    <RecordDrawer
      projectId={projectId}
      spec={spec}
      ctx={ctx}
      row={editing === 'new' ? null : editing}
      onClose={() => setEditing(null)}
      onSaved={changed}
      readOnly={readOnly}
    />
  )

  if (setup) {
    return (
      <Card padded={false} className="overflow-hidden">
        {tabs}
        <CardHeader
          icon={icon ?? Plus}
          tone={tone}
          title={spec.title}
          subtitle={count}
          actions={actions}
          className="px-4 py-3"
        />
        {toolbar}
        {states ? <div className="border-t border-line p-4">{states}</div> : table}
        {drawer}
      </Card>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">{spec.title}</h3>
          <p className="text-caption text-foreground-muted">{count}</p>
        </div>
        <div className="flex gap-2">{actions}</div>
      </div>
      {toolbar}
      {states ?? (
        <Card padded={false} className="overflow-hidden">
          {table}
        </Card>
      )}
      {drawer}
    </div>
  )
}
