import { Link } from 'react-router-dom'
import { Badge, Card, DataTable, FormField, Input } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  Boundary,
  compareDecimal,
  docPath,
  KIND_LABEL,
  LoadMore,
  localDate,
  OptionSelect,
  qty,
  stock,
  today,
  useAccess,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  type DocKind,
} from '../core'
import { isPositive } from '../orders/qty'

/** Low stock: a reorder level is set and available has fallen to it or below. */
export const isLow = (b: rc5.Rc5Balance) => isPositive(b.reorder_level) && compareDecimal(b.available, b.reorder_level, 3) <= 0

export function MaterialNote() {
  return (
    <p role="note" className="text-caption text-foreground-muted">
      Material stock only (cement, steel, spares and the like). Towers, flats and parking are property inventory and never appear here.
    </p>
  )
}

/**
 * Balances as of a date (rc5ListStockBalances) by store and item, with every bucket kept apart: accepted, reserved,
 * quarantined (awaiting inspection), rejected and available, plus the reorder level and a low-stock flag. Filters live in the URL.
 */
export function Balances() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters('b.')
  const store = useOptionLabel('store')
  const item = useOptionLabel('item')
  const asOf = f.get('as_of') || today(ctx?.timezone)
  const low = f.get('low') === '1'
  const q = { as_of: asOf, store_id: f.get('store') || undefined, item_id: f.get('item') || undefined }
  const pages = useP5Pages(`bal:${projectId}:${JSON.stringify(q)}`, (cursor, signal) => stock.balances(projectId, { ...q, cursor, limit: 100 }, { signal }))
  const rows = low ? pages.items.filter(isLow) : pages.items
  return (
    <Card padded={false}>
      <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="As of">
          <Input type="date" value={asOf} onChange={(e) => f.set('as_of', e.target.value)} />
        </FormField>
        <FormField label="Store">
          <OptionSelect kind="store" value={f.get('store')} placeholder="Every store" onChange={(v) => f.set('store', v)} />
        </FormField>
        <FormField label="Item">
          <OptionSelect kind="item" value={f.get('item')} placeholder="Every item" onChange={(v) => f.set('item', v)} />
        </FormField>
        <label className="flex items-end gap-2 pb-2 text-body">
          <input type="checkbox" checked={low} onChange={(e) => f.set('low', e.target.checked ? '1' : '')} />
          Low stock only
        </label>
      </div>
      <div className="px-4 py-2">
        <MaterialNote />
        {low && <p className="text-caption text-foreground-muted">Low-stock rows among the {pages.items.length} loaded; load more to check the rest.</p>}
      </div>
      <Boundary state={pages.query} what="Stock balances" isEmpty={(p) => p.items.length === 0} emptyTitle="No stock held for these filters">
        {() => (
          <>
            <div className="hidden md:block">
              <DataTable
                embedded
                rowKey={(b) => `${b.store_id}:${b.item_id}`}
                rows={rows}
                emptyMessage="Nothing is low on the loaded pages"
                columns={[
                  { id: 'i', header: 'Item', render: (b) => item(b.item_id) },
                  { id: 's', header: 'Store', render: (b) => store(b.store_id) },
                  { id: 'a', header: 'Accepted', render: (b) => qty(b.accepted, b.unit) },
                  { id: 'r', header: 'Reserved', render: (b) => qty(b.reserved, b.unit) },
                  { id: 'av', header: 'Available', render: (b) => <strong>{qty(b.available, b.unit)}</strong> },
                  { id: 'q', header: 'Quarantine', render: (b) => qty(b.quarantine, b.unit) },
                  { id: 'x', header: 'Rejected', render: (b) => qty(b.rejected, b.unit) },
                  { id: 'l', header: 'Reorder level', render: (b) => qty(b.reorder_level, b.unit) },
                  { id: 'low', header: 'Level', render: (b) => (isLow(b) ? <Badge tone="warning">Low stock</Badge> : <Badge>OK</Badge>) },
                ]}
              />
            </div>
            <ul className="flex flex-col divide-y divide-line md:hidden">
              {rows.map((b) => (
                <li key={`${b.store_id}:${b.item_id}`} className="flex flex-col gap-1 px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{item(b.item_id)}</span>
                    {isLow(b) && <Badge tone="warning">Low stock</Badge>}
                  </div>
                  <p className="text-caption text-foreground-muted">{store(b.store_id)}</p>
                  <dl className="grid grid-cols-3 gap-2 text-caption">
                    <div>
                      <dt className="text-foreground-muted">Available</dt>
                      <dd className="font-semibold">{qty(b.available, b.unit)}</dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Accepted</dt>
                      <dd>{qty(b.accepted)}</dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Reserved</dt>
                      <dd>{qty(b.reserved)}</dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Quarantine</dt>
                      <dd>{qty(b.quarantine)}</dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Rejected</dt>
                      <dd>{qty(b.rejected)}</dd>
                    </div>
                    <div>
                      <dt className="text-foreground-muted">Reorder</dt>
                      <dd>{qty(b.reorder_level)}</dd>
                    </div>
                  </dl>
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

/** Movement history between two dates (rc5ListStockMovements): direction, bucket, quantity and the document behind it. */
export function Movements() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters('m.')
  const now = today(ctx?.timezone)
  const start = f.get('start') || `${now.slice(0, 8)}01`
  const end = f.get('end') || now
  const q = { start, end, store_id: f.get('store') || undefined, item_id: f.get('item') || undefined }
  const pages = useP5Pages(`mov:${projectId}:${JSON.stringify(q)}`, (cursor) => stock.movements(projectId, { ...q, cursor, limit: 100 }))
  return (
    <Card padded={false}>
      <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="From">
          <Input type="date" value={start} onChange={(e) => f.set('start', e.target.value)} />
        </FormField>
        <FormField label="To">
          <Input type="date" value={end} onChange={(e) => f.set('end', e.target.value)} />
        </FormField>
        <FormField label="Store">
          <OptionSelect kind="store" value={f.get('store')} placeholder="Every store" onChange={(v) => f.set('store', v)} />
        </FormField>
        <FormField label="Item">
          <OptionSelect kind="item" value={f.get('item')} placeholder="Every item" onChange={(v) => f.set('item', v)} />
        </FormField>
      </div>
      <Boundary state={pages.query} what="Stock movements" isEmpty={(p) => p.items.length === 0} emptyTitle="No movements in this period">
        {() => (
          <>
            <MovementTable rows={pages.items} />
            <LoadMore pages={pages} />
          </>
        )}
      </Boundary>
    </Card>
  )
}

const BUCKET: Record<rc5.Rc5Movement['bucket'], string> = { accepted: 'Accepted', quarantine: 'Quarantine', rejected: 'Rejected' }

export function MovementTable({ rows }: { rows: readonly rc5.Rc5Movement[] }) {
  const store = useOptionLabel('store')
  const item = useOptionLabel('item')
  return (
    <DataTable
      embedded
      rowKey={(m) => m.id}
      rows={rows}
      emptyMessage="No movements"
      columns={[
        { id: 'on', header: 'Date', render: (m) => localDate(m.on) },
        { id: 'i', header: 'Item', render: (m) => item(m.item_id) },
        { id: 's', header: 'Store', render: (m) => store(m.store_id) },
        { id: 'd', header: 'Direction', render: (m) => (m.direction === 'in' ? <Badge tone="success">In</Badge> : <Badge tone="warning">Out</Badge>) },
        { id: 'b', header: 'Bucket', render: (m) => BUCKET[m.bucket] },
        { id: 'q', header: 'Quantity', render: (m) => qty(m.quantity) },
        {
          id: 'src',
          header: 'Document',
          render: (m) => (
            <Link className="text-brand hover:underline" to={docPath(m.source.kind as DocKind, m.source.id)}>
              {KIND_LABEL[m.source.kind] ?? m.source.kind} v{m.source.version}
            </Link>
          ),
        },
      ]}
    />
  )
}
