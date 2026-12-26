import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Card, DataTable, FormField, Input, SearchField, type Column } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import { docs, type DocKind, type Kind, type ListQuery, type Status } from './api'
import { useAccess } from './context'
import { localDate, STATUS_LABEL } from './format'
import { OptionSelect } from './OptionSelect'
import { useP5Pages } from './query'
import { docPath } from './routes'
import { Boundary, LoadMore, Money, StatusBadge, useHere } from './ui'

export type Summary = rc5.Rc5Summary
export type RegisterFilter = 'status' | 'search' | 'dates' | 'vendor' | 'item' | 'store' | 'source'

/**
 * Filters live in the URL (`?status=…&search=…`), so going back from a detail restores the list as it was, and a deep link
 * (from an overview card or an approval) opens it already filtered.
 */
export function useListFilters(prefix = '') {
  const [params, setParams] = useSearchParams()
  const get = (k: string) => params.get(`${prefix}${k}`) ?? ''
  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(`${prefix}${k}`, v)
        else n.delete(`${prefix}${k}`)
        return n
      },
      { replace: true },
    )
  return { get, set, params }
}

/**
 * The searchable register of one family (rc5ListDocuments): status, search, dates, supplier, item, store and source filters,
 * cursor pages, desktop table and phone cards with amount, status and the open action. The server applies view permission,
 * project and department scope before filters; nothing is totalled from a page here.
 */
export function Register({
  kind,
  filters = ['status', 'search', 'dates', 'vendor'],
  statuses,
  fixed,
  columns,
  title,
  open,
  empty,
  prefix = '',
}: {
  kind: Kind
  filters?: readonly RegisterFilter[]
  /** The statuses this family uses (defaults to every status). */
  statuses?: readonly Status[]
  /** Filters the screen always applies (for example a source id). */
  fixed?: Partial<ListQuery>
  /** Extra columns after reference, label and status. */
  columns?: readonly Column<Summary>[]
  title?: ReactNode
  /** Where a row opens; defaults to the family's owner screen. */
  open?: (s: Summary, from: string) => string
  empty?: { title: string; hint?: string }
  /** Distinguishes two registers on one page in the URL. */
  prefix?: string
}) {
  const { projectId } = useAccess()
  const f = useListFilters(prefix)
  const here = useHere()
  const query: ListQuery = {
    kind,
    status: (f.get('status') || undefined) as Status | undefined,
    search: f.get('search') || undefined,
    start: f.get('start') || undefined,
    end: f.get('end') || undefined,
    vendor_id: f.get('vendor') || undefined,
    item_id: f.get('item') || undefined,
    store_id: f.get('store') || undefined,
    source_id: f.get('source') || undefined,
    ...fixed,
  }
  const key = `docs:${projectId}:${JSON.stringify(query)}`
  const pages = useP5Pages(key, (cursor, signal) => docs.list(projectId, { ...query, cursor, limit: 50 }, { signal }))
  const href = (s: Summary) => (open ? open(s, here) : docPath(s.kind as DocKind, s.id, here))
  const cols: Column<Summary>[] = [
    {
      id: 'ref',
      header: 'Reference',
      render: (s) => (
        <Link className="text-brand hover:underline" to={href(s)}>
          {s.reference}
        </Link>
      ),
    },
    { id: 'label', header: 'Description', render: (s) => s.label },
    { id: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    { id: 'v', header: 'Version', render: (s) => `v${s.version}` },
    { id: 'date', header: 'Date', render: (s) => localDate(s.event_on) },
    ...(columns ?? []),
    { id: 'amt', header: 'Amount', render: (s) => <Money value={s.amount} /> },
    { id: 'open', header: 'Open', render: (s) => <Money value={s.open} /> },
    { id: 'due', header: 'Due', render: (s) => localDate(s.due_on) },
  ]
  return (
    <Card padded={false}>
      {title && <div className="border-b border-line px-4 py-3">{title}</div>}
      <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        {filters.includes('search') && (
          <FormField label="Search">
            <SearchField
              value={f.get('search')}
              onChange={(e) => f.set('search', e.target.value)}
              onClear={() => f.set('search', '')}
              placeholder="Reference or description"
            />
          </FormField>
        )}
        {filters.includes('status') && (
          <FormField label="Status">
            <NamedSelect
              options={(statuses ?? (Object.keys(STATUS_LABEL) as Status[])).map((s) => ({ id: s, label: STATUS_LABEL[s] }))}
              placeholder="Any status"
              value={f.get('status')}
              onChange={(v) => f.set('status', v)}
            />
          </FormField>
        )}
        {filters.includes('vendor') && (
          <FormField label="Supplier">
            <OptionSelect kind="vendor" value={f.get('vendor')} onChange={(v) => f.set('vendor', v)} placeholder="Any supplier" />
          </FormField>
        )}
        {filters.includes('item') && (
          <FormField label="Item">
            <OptionSelect kind="item" value={f.get('item')} onChange={(v) => f.set('item', v)} placeholder="Any item" />
          </FormField>
        )}
        {filters.includes('store') && (
          <FormField label="Store">
            <OptionSelect kind="store" value={f.get('store')} onChange={(v) => f.set('store', v)} placeholder="Any store" />
          </FormField>
        )}
        {filters.includes('dates') && (
          <>
            <FormField label="From">
              <Input type="date" value={f.get('start')} onChange={(e) => f.set('start', e.target.value)} />
            </FormField>
            <FormField label="To">
              <Input type="date" value={f.get('end')} onChange={(e) => f.set('end', e.target.value)} />
            </FormField>
          </>
        )}
      </div>
      <Boundary
        state={pages.query}
        what="The register"
        isEmpty={(d) => d.items.length === 0}
        emptyTitle={empty?.title ?? 'Nothing matches these filters'}
        emptyHint={empty?.hint}
      >
        {() => (
          <>
            <div className="hidden md:block">
              <DataTable embedded rowKey={(s) => s.id} rows={pages.items} columns={cols} />
            </div>
            <ul className="flex flex-col divide-y divide-line md:hidden">
              {pages.items.map((s) => (
                <li key={s.id} className="flex flex-col gap-1 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link className="font-medium text-brand hover:underline" to={href(s)}>
                      {s.reference}
                    </Link>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="text-caption text-foreground-body">{s.label}</p>
                  <p className="flex justify-between text-caption">
                    <span>{localDate(s.event_on)}</span>
                    <Money value={s.amount} strong />
                  </p>
                </li>
              ))}
            </ul>
            <LoadMore pages={pages} />
          </>
        )}
      </Boundary>
    </Card>
  )
}
