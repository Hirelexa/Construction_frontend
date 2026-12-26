import { useState } from 'react'
import { Badge, Card, DataTable, FormField, Input } from '@shared/components'
import { operationOf, type rc5 } from '@shared/api/planning'
import { Boundary, compareDecimal, LoadMore, OptionSelect, qty, stock, today, useAccess, useOptionLabel, useP5Pages, useP5Query } from '../core'

type Balance = rc5.Rc5Balance
export const STOCK_VIEW = operationOf('rc5ListStockBalances').permission ?? ''

/** Below its reorder level (both server figures, compared exactly). */
export const isLow = (b: Balance) => compareDecimal(b.available, b.reorder_level, 3) < 0

/**
 * Material stock balances as of a date (rc5ListStockBalances): accepted, quarantine, rejected, reserved and available kept apart.
 * This is construction material in stores, not the towers, flats and parking of property inventory.
 */
export function BalanceTable({
  storeId,
  itemId,
  filters = false,
}: {
  storeId?: string
  itemId?: string
  /** Show the as-of date, store and item filters. */
  filters?: boolean
}) {
  const { projectId, ctx, can } = useAccess()
  const [asOf, setAsOf] = useState(today(ctx?.timezone))
  const [store, setStore] = useState(storeId ?? '')
  const [item, setItem] = useState(itemId ?? '')
  const storeName = useOptionLabel('store')
  const itemName = useOptionLabel('item')
  const s = storeId ?? (store || undefined)
  const i = itemId ?? (item || undefined)
  const pages = useP5Pages(
    `bal:${projectId}:${asOf}:${s ?? ''}:${i ?? ''}`,
    (cursor, signal) => stock.balances(projectId, { as_of: asOf, store_id: s, item_id: i, cursor, limit: 50 }, { signal }),
    can(STOCK_VIEW) && Boolean(asOf),
  )
  if (!can(STOCK_VIEW)) return <p className="text-caption text-foreground-muted">Your role cannot view stock balances.</p>
  const cell = (v: string, unit: string) => <span className="tabular-nums">{qty(v, unit)}</span>
  return (
    <Card padded={false}>
      <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="As of">
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
        </FormField>
        {filters && !storeId && (
          <FormField label="Store">
            <OptionSelect kind="store" value={store} onChange={setStore} placeholder="Every store" allowInactive />
          </FormField>
        )}
        {filters && !itemId && (
          <FormField label="Item">
            <OptionSelect kind="item" value={item} onChange={setItem} placeholder="Every item" allowInactive />
          </FormField>
        )}
      </div>
      <Boundary state={pages.query} what="Stock balances" isEmpty={(d) => d.items.length === 0} emptyTitle="No stock recorded for this selection">
        {() => (
          <>
            <div className="hidden md:block">
              <DataTable
                embedded
                rowKey={(b) => `${b.store_id}:${b.item_id}`}
                rows={pages.items}
                columns={[
                  { id: 's', header: 'Store', render: (b) => storeName(b.store_id) },
                  { id: 'i', header: 'Item', render: (b) => itemName(b.item_id) },
                  { id: 'a', header: 'Accepted', render: (b) => cell(b.accepted, b.unit) },
                  { id: 'q', header: 'Quarantine', render: (b) => cell(b.quarantine, b.unit) },
                  { id: 'r', header: 'Rejected', render: (b) => cell(b.rejected, b.unit) },
                  { id: 'z', header: 'Reserved', render: (b) => cell(b.reserved, b.unit) },
                  { id: 'v', header: 'Available', render: (b) => <strong>{cell(b.available, b.unit)}</strong> },
                  { id: 'o', header: 'Reorder level', render: (b) => cell(b.reorder_level, b.unit) },
                  { id: 'l', header: 'Level', render: (b) => (isLow(b) ? <Badge tone="warning">Low stock</Badge> : 'OK') },
                ]}
              />
            </div>
            <ul className="flex flex-col divide-y divide-line md:hidden">
              {pages.items.map((b) => (
                <li key={`${b.store_id}:${b.item_id}`} className="flex flex-col gap-1 px-4 py-3 text-caption">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-body">{itemName(b.item_id)}</span>
                    {isLow(b) && <Badge tone="warning">Low stock</Badge>}
                  </div>
                  <span className="text-foreground-muted">{storeName(b.store_id)}</span>
                  <span>
                    Available <strong>{qty(b.available, b.unit)}</strong> · accepted {qty(b.accepted)} · reserved {qty(b.reserved)}
                  </span>
                  <span className="text-foreground-muted">
                    Quarantine {qty(b.quarantine)} · rejected {qty(b.rejected)} · reorder at {qty(b.reorder_level)}
                  </span>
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

/** One item's balance in one store (or across stores) today, for a requisition line. Null while not permitted or unknown. */
export function useLineStock(itemId: string, storeId: string | undefined, asOf: string) {
  const { projectId, can } = useAccess()
  return useP5Query(
    `bal1:${projectId}:${asOf}:${storeId ?? ''}:${itemId}`,
    (signal) => stock.balances(projectId, { as_of: asOf, item_id: itemId, store_id: storeId, limit: 100 }, { signal }),
    can(STOCK_VIEW) && Boolean(itemId) && Boolean(asOf),
  )
}
