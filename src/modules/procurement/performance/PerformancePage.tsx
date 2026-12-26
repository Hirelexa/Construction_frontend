import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { rc5 } from '@shared/api/planning'
import { Badge, Card, DataTable, FormField, Input, type Column } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  Boundary,
  ExportButton,
  LoadMore,
  localDate,
  Money,
  OptionSelect,
  screen,
  sourcing,
  today,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  Workspace,
} from '../core'

type Metric = rc5.Rc5Metric

/**
 * P26 Supplier performance (rc5ListPerformance): order value, overdue amount, on-time delivery, rejection rate and sample count
 * per supplier for one date range. A rate the server could not compute is shown as too few samples, never as a poor rating;
 * nothing is ranked or totalled here.
 */
export function PerformancePage() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters()
  const here = useHere()
  const vendor = useOptionLabel('vendor')
  const end = f.get('end') || today(ctx?.timezone)
  const start = f.get('start') || `${end.slice(0, 4)}-01-01`
  const vendorId = f.get('vendor')
  const [format, setFormat] = useState<'csv' | 'xlsx'>('csv')
  const badRange = start > end
  const pages = useP5Pages(
    `perf:${projectId}:${start}:${end}:${vendorId}`,
    (cursor) => sourcing.performance(projectId, { start, end, vendor_id: vendorId || undefined, cursor, limit: 50 }),
    !badRange,
  )
  const orders = (m: Metric) =>
    `${screen('P10').path}?vendor=${m.vendor_id}&start=${start}&end=${end}&from=${encodeURIComponent(here)}`

  const cols: Column<Metric>[] = [
    { id: 'v', header: 'Supplier', render: (m) => vendor(m.vendor_id) },
    { id: 'o', header: 'Orders', render: (m) => m.orders },
    { id: 'val', header: 'Order value', render: (m) => <Money value={m.ordered} /> },
    { id: 'od', header: 'Overdue', render: (m) => <Money value={m.overdue} /> },
    { id: 'ot', header: 'On-time delivery', render: (m) => <Rate value={m.on_time_rate} samples={m.sample_size} /> },
    { id: 'rj', header: 'Rejection rate', render: (m) => <Rate value={m.rejection_rate} samples={m.sample_size} /> },
    { id: 'n', header: 'Samples', render: (m) => m.sample_size },
    { id: 'miss', header: 'Missing data', render: (m) => missingNotes(m).join('; ') || '—' },
    {
      id: 'link',
      header: 'Supporting orders',
      render: (m) => (
        <Link className="text-brand hover:underline" to={orders(m)}>
          Open orders
        </Link>
      ),
    },
  ]

  return (
    <Workspace id="P26" chips={[`${localDate(start)} to ${localDate(end)}`]}>
      <Card padded={false}>
        <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="From" required error={badRange ? 'The start must not be after the end.' : undefined}>
            <Input type="date" value={start} onChange={(e) => f.set('start', e.target.value)} />
          </FormField>
          <FormField label="To" required>
            <Input type="date" value={end} onChange={(e) => f.set('end', e.target.value)} />
          </FormField>
          <FormField label="Supplier">
            <OptionSelect kind="vendor" value={vendorId} onChange={(v) => f.set('vendor', v)} placeholder="Every supplier" />
          </FormField>
          <div className="flex flex-col gap-2">
            <FormField label="Export format">
              <NamedSelect
                options={[
                  { id: 'csv', label: 'CSV' },
                  { id: 'xlsx', label: 'Excel (XLSX)' },
                ]}
                value={format}
                onChange={(v) => setFormat(v as 'csv' | 'xlsx')}
              />
            </FormField>
            <ExportButton
              report={{ kind: 'supplier_performance', start, end, format, ...(vendorId ? { vendor_id: vendorId } : {}) }}
              scopeKey={`${projectId}:perf:${start}:${end}:${vendorId}:${format}`}
              disabled={badRange}
            />
          </div>
        </div>
        <p role="note" className="border-b border-line px-4 py-2 text-caption text-foreground-muted">
          Rates come from the server for the chosen range. Where a supplier has too few deliveries or inspections for a rate, it
          shows “too few samples”: that is not a poor rating. Suppliers are listed as the server orders them, not ranked.
        </p>
        {badRange ? null : (
          <Boundary
            state={pages.query}
            what="Supplier performance"
            isEmpty={(d) => d.items.length === 0}
            emptyTitle="No supplier activity in this range"
            emptyHint="Widen the dates or clear the supplier filter."
          >
            {() => (
              <>
                <div className="hidden md:block">
                  <DataTable embedded rowKey={(m) => m.vendor_id} rows={pages.items} columns={cols} />
                </div>
                <ul className="flex flex-col divide-y divide-line md:hidden">
                  {pages.items.map((m) => (
                    <li key={m.vendor_id} className="flex flex-col gap-2 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-foreground-ink">{vendor(m.vendor_id)}</span>
                        <span className="text-caption">{m.orders} orders</span>
                      </div>
                      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-caption">
                        <dt className="text-foreground-muted">Order value</dt>
                        <dd>
                          <Money value={m.ordered} strong />
                        </dd>
                        <dt className="text-foreground-muted">Overdue</dt>
                        <dd>
                          <Money value={m.overdue} />
                        </dd>
                        <dt className="text-foreground-muted">On-time delivery</dt>
                        <dd>
                          <Rate value={m.on_time_rate} samples={m.sample_size} />
                        </dd>
                        <dt className="text-foreground-muted">Rejection rate</dt>
                        <dd>
                          <Rate value={m.rejection_rate} samples={m.sample_size} />
                        </dd>
                        <dt className="text-foreground-muted">Samples</dt>
                        <dd>{m.sample_size}</dd>
                      </dl>
                      {missingNotes(m).length > 0 && <p className="text-caption text-foreground-muted">{missingNotes(m).join('; ')}</p>}
                      <Link className="text-caption text-brand hover:underline" to={orders(m)}>
                        Open supporting orders
                      </Link>
                    </li>
                  ))}
                </ul>
                <LoadMore pages={pages} />
              </>
            )}
          </Boundary>
        )}
      </Card>
    </Workspace>
  )
}

/** A rate exactly as the server sent it; without one (or without samples) it is "too few samples", not a score. */
function Rate({ value, samples }: { value: string | null; samples: number }) {
  if (value === null || samples === 0) return <Badge tone="neutral">Too few samples</Badge>
  return <span className="tabular-nums">{value}</span>
}

function missingNotes(m: Metric): string[] {
  const out: string[] = []
  if (m.sample_size === 0) out.push('No deliveries or inspections recorded in this range')
  if (m.on_time_rate === null && m.sample_size > 0) out.push('Delivery timing not available')
  if (m.rejection_rate === null && m.sample_size > 0) out.push('Inspection results not available')
  return out
}
