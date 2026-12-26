import { Badge, DataTable } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import { lineEstimate, localDate, Money, qty, sumMoney, useOptionLabel } from '../core'

type Row = { key: string; a?: rc5.Rc5OrderLine; b?: rc5.Rc5OrderLine }

const same = (a?: rc5.Rc5OrderLine, b?: rc5.Rc5OrderLine) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Two versions of an order side by side, line by line (matched on the stable line key): quantity, rate, discount, tax rate,
 * delivery date and the base estimate, with added, removed and changed lines named in words. Schedule totals are compared
 * below. Estimates only; the server's figures are on each version.
 */
export function LineCompare({
  before,
  after,
  beforeLabel,
  afterLabel,
}: {
  before: rc5.Rc5Order
  after: rc5.Rc5Order
  beforeLabel: string
  afterLabel: string
}) {
  const item = useOptionLabel('item')
  const keys = [...new Set([...before.lines.map((l) => l.key), ...after.lines.map((l) => l.key)])]
  const rows: Row[] = keys.map((key) => ({
    key,
    a: before.lines.find((l) => l.key === key),
    b: after.lines.find((l) => l.key === key),
  }))
  const pair = (a: string | undefined, b: string | undefined, fmt: (v: string) => string = (v) => v) => (
    <span className={a !== b ? 'font-semibold' : ''}>
      {a === undefined ? '—' : fmt(a)} → {b === undefined ? '—' : fmt(b)}
    </span>
  )
  const total = (o: rc5.Rc5Order) => sumMoney(o.schedule.map((t) => t.amount))
  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-foreground-muted">
        {beforeLabel} → {afterLabel}
      </p>
      <DataTable
        rowKey={(r) => r.key}
        rows={rows}
        emptyMessage="No lines"
        columns={[
          { id: 'i', header: 'Item', render: (r) => item((r.b ?? r.a)?.item_id) },
          {
            id: 'c',
            header: 'Change',
            render: (r) =>
              !r.a ? <Badge tone="info">Added</Badge> : !r.b ? <Badge tone="danger">Removed</Badge> : same(r.a, r.b) ? <Badge>Unchanged</Badge> : <Badge tone="warning">Changed</Badge>,
          },
          { id: 'q', header: 'Quantity', render: (r) => pair(r.a?.cost.quantity, r.b?.cost.quantity, (v) => qty(v)) },
          { id: 'r', header: 'Unit rate (₹)', render: (r) => pair(r.a?.cost.unit_rate, r.b?.cost.unit_rate) },
          { id: 'd', header: 'Discount (₹)', render: (r) => pair(r.a?.cost.discount, r.b?.cost.discount) },
          { id: 't', header: 'Tax rate', render: (r) => pair(r.a?.cost.tax_rate, r.b?.cost.tax_rate) },
          { id: 'w', header: 'Delivery', render: (r) => pair(r.a?.delivery_on, r.b?.delivery_on, localDate) },
          {
            id: 'e',
            header: 'Base estimate',
            render: (r) => (
              <span>
                <Money value={r.a ? lineEstimate(r.a.cost.quantity, r.a.cost.unit_rate, r.a.cost.discount) : null} /> →{' '}
                <Money value={r.b ? lineEstimate(r.b.cost.quantity, r.b.cost.unit_rate, r.b.cost.discount) : null} />
              </span>
            ),
          },
        ]}
      />
      <p className="text-caption">
        Schedule total: <Money value={total(before)} /> → <Money value={total(after)} strong />
        {before.terms !== after.terms && <span className="ml-2 text-foreground-muted">Commercial terms changed.</span>}
      </p>
    </div>
  )
}
