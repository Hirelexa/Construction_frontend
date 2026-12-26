import { Link } from 'react-router-dom'
import { docs, qty, screen, today, useAccess, useP5Query, viewPermission } from '../core'
import { STOCK_VIEW, useLineStock } from '../catalogue/Balances'

/**
 * Stock for one requisition line, as the server holds it today: available, reserved and accepted kept apart. With no store the
 * stores are listed one by one; nothing is added up from a partial page.
 */
export function LineStock({ itemId, storeId }: { itemId: string; storeId?: string }) {
  const { ctx, can } = useAccess()
  const q = useLineStock(itemId, storeId, today(ctx?.timezone))
  if (!itemId) return <span className="text-foreground-muted">Choose an item</span>
  if (!can(STOCK_VIEW)) return <span className="text-foreground-muted">Not visible to your role</span>
  if (q.status === 'loading' || q.status === 'idle') return <span className="text-foreground-muted">Loading…</span>
  if (q.status !== 'ready') return <span className="text-foreground-muted">Not available</span>
  const rows = q.data.items
  if (rows.length === 0) return <span>None in stock</span>
  return (
    <span className="flex flex-col gap-[2px]">
      {rows.slice(0, 3).map((b) => (
        <span key={b.store_id}>
          Available <strong>{qty(b.available, b.unit)}</strong> · reserved {qty(b.reserved)} · accepted {qty(b.accepted)}
        </span>
      ))}
      {(rows.length > 3 || q.data.next_cursor) && <span className="text-foreground-muted">More stores hold it; choose a store to narrow.</span>}
    </span>
  )
}

/**
 * Orders still to be delivered for this item (issued or partly received), linked to the order register. The contract has no
 * inbound quantity on a balance, so the orders are counted and linked rather than summed.
 */
export function Inbound({ itemId }: { itemId: string }) {
  const { projectId, can } = useAccess()
  const allowed = can(viewPermission('order')) && Boolean(itemId)
  const issued = useP5Query(`inb:${projectId}:${itemId}:issued`, (signal) => docs.list(projectId, { kind: 'order', item_id: itemId, status: 'issued', limit: 100 }, { signal }), allowed)
  const partial = useP5Query(`inb:${projectId}:${itemId}:partial`, (signal) => docs.list(projectId, { kind: 'order', item_id: itemId, status: 'partial', limit: 100 }, { signal }), allowed)
  if (!itemId) return <span className="text-foreground-muted">—</span>
  if (!can(viewPermission('order'))) return <span className="text-foreground-muted">Not visible to your role</span>
  if (issued.status !== 'ready' || partial.status !== 'ready')
    return <span className="text-foreground-muted">{issued.status === 'loading' || partial.status === 'loading' ? 'Loading…' : 'Not available'}</span>
  const n = issued.data.items.length + partial.data.items.length
  const more = Boolean(issued.data.next_cursor || partial.data.next_cursor)
  const base = screen('P10').path
  return (
    <span className="flex flex-col gap-[2px]">
      {n === 0 ? (
        <span>No open orders</span>
      ) : (
        <>
          <Link className="text-brand hover:underline" to={`${base}?item=${itemId}&status=issued`}>
            {issued.data.items.length}
            {issued.data.next_cursor ? '+' : ''} issued
          </Link>
          <Link className="text-brand hover:underline" to={`${base}?item=${itemId}&status=partial`}>
            {partial.data.items.length}
            {partial.data.next_cursor ? '+' : ''} partly received
          </Link>
        </>
      )}
      {more && <span className="text-foreground-muted">More than shown</span>}
    </span>
  )
}
