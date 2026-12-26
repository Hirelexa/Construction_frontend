import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, SearchField } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  compareDecimal,
  docPath,
  docs,
  editPermission,
  ExportButton,
  LoadMore,
  localDate,
  Money,
  OptionSelect,
  payables,
  qty,
  RecordHeader,
  screen,
  STATUS_LABEL,
  StatusBadge,
  today,
  useAccess,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Pages,
  useP5Query,
  useRecord,
  Workspace,
  type RecordOf,
  type Status,
} from '../core'
import { LineCompare } from './compare'
import { OPEN_ORDER } from './OrderDetail'
import { OrderEditor } from './OrderEditor'
import { useItemInfo, useOrderProgress } from './parts'
import { subQty, isPositive } from './qty'

const TRACK_STATUSES: readonly Status[] = ['approved', 'issued', 'partial', 'fulfilled', 'closed', 'cancelled', 'superseded']

/** P11 Amendments and delivery tracking: open orders with delays (`index`) and one order's timeline and changes (`:id`). */
export function TrackingPage() {
  return (
    <Routes>
      <Route index element={<TrackingList />} />
      <Route path=":id" element={<TrackingDetail />} />
    </Routes>
  )
}

function TrackingList() {
  const { projectId, ctx } = useAccess()
  const f = useListFilters()
  const here = useHere()
  const vendor = useOptionLabel('vendor')
  const now = today(ctx?.timezone)
  const status = (f.get('status') || 'issued') as Status
  const late = f.get('late') === '1'
  const query = { kind: 'order' as const, status, search: f.get('search') || undefined, vendor_id: f.get('vendor') || undefined }
  const pages = useP5Pages(`track:${projectId}:${JSON.stringify(query)}`, (cursor, signal) =>
    docs.list(projectId, { ...query, cursor, limit: 50 }, { signal }),
  )
  const isLate = (due: string | null, s: Status) => Boolean(due && due < now && OPEN_ORDER.has(s))
  const rows = late ? pages.items.filter((s) => isLate(s.due_on, s.status)) : pages.items
  const start = f.get('start') || `${now.slice(0, 4)}-01-01`
  const end = f.get('end') || now
  return (
    <Workspace id="P11" chips={[`Today ${localDate(now)}`]}>
      <Card padded={false}>
        <div className="grid gap-3 border-b border-line px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Search">
            <SearchField value={f.get('search')} onChange={(e) => f.set('search', e.target.value)} onClear={() => f.set('search', '')} placeholder="Order reference" />
          </FormField>
          <FormField label="Status">
            <NamedSelect options={TRACK_STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s] }))} value={status} onChange={(v) => f.set('status', v)} />
          </FormField>
          <FormField label="Supplier">
            <OptionSelect kind="vendor" value={f.get('vendor')} placeholder="Any supplier" onChange={(v) => f.set('vendor', v)} />
          </FormField>
          <label className="flex items-end gap-2 pb-2 text-body">
            <input type="checkbox" checked={late} onChange={(e) => f.set('late', e.target.checked ? '1' : '')} />
            Late deliveries only
          </label>
        </div>
        {late && (
          <p role="note" className="border-b border-line px-4 py-2 text-caption text-foreground-muted">
            Showing open orders whose next due date has passed, among the {pages.items.length} loaded. Load more to check the rest.
          </p>
        )}
        <Boundary state={pages.query} what="Orders" isEmpty={(d) => d.items.length === 0} emptyTitle="No orders in this state">
          {() => (
            <>
              <div className="hidden md:block">
                <DataTable
                  embedded
                  rowKey={(s) => s.id}
                  rows={rows}
                  emptyMessage="No late orders on the loaded pages"
                  columns={[
                    {
                      id: 'ref',
                      header: 'Order',
                      render: (s) => (
                        <Link className="text-brand hover:underline" to={`${s.id}?from=${encodeURIComponent(here)}`}>
                          {s.reference}
                        </Link>
                      ),
                    },
                    { id: 'v', header: 'Supplier', render: (s) => vendor(s.vendor_id) },
                    { id: 's', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
                    { id: 'ver', header: 'Version', render: (s) => `v${s.version}` },
                    { id: 'o', header: 'Ordered', render: (s) => localDate(s.event_on) },
                    {
                      id: 'due',
                      header: 'Next due',
                      render: (s) => (
                        <span className="flex items-center gap-2">
                          {localDate(s.due_on)}
                          {isLate(s.due_on, s.status) && <Badge tone="danger">Late</Badge>}
                        </span>
                      ),
                    },
                    { id: 'a', header: 'Amount', render: (s) => <Money value={s.amount} /> },
                    { id: 'open', header: 'Open', render: (s) => <Money value={s.open} /> },
                  ]}
                />
              </div>
              <ul className="flex flex-col divide-y divide-line md:hidden">
                {rows.map((s) => (
                  <li key={s.id} className="flex flex-col gap-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <Link className="font-medium text-brand hover:underline" to={`${s.id}?from=${encodeURIComponent(here)}`}>
                        {s.reference}
                      </Link>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="text-caption">{vendor(s.vendor_id)}</p>
                    <p className="flex justify-between text-caption">
                      <span>
                        Due {localDate(s.due_on)} {isLate(s.due_on, s.status) && <Badge tone="danger">Late</Badge>}
                      </span>
                      <Money value={s.open} strong />
                    </p>
                  </li>
                ))}
              </ul>
              <LoadMore pages={pages} />
            </>
          )}
        </Boundary>
      </Card>
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Orders report</h2>
        <div className="mb-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="From">
            <Input type="date" value={start} onChange={(e) => f.set('start', e.target.value)} />
          </FormField>
          <FormField label="To">
            <Input type="date" value={end} onChange={(e) => f.set('end', e.target.value)} />
          </FormField>
        </div>
        <ExportButton
          label="Export orders"
          scopeKey={`${projectId}:${start}:${end}:${f.get('vendor')}`}
          report={{ kind: 'orders', start, end, format: 'xlsx', ...(f.get('vendor') ? { vendor_id: f.get('vendor') } : {}) }}
        />
      </Card>
    </Workspace>
  )
}

/** The versions of an order back through `previous_id` (or `replaces`), oldest first. Stops at one the person cannot read. */
function useRevisionChain(record: RecordOf<'order'> | undefined) {
  const { projectId } = useAccess()
  return useP5Query(
    `order-chain:${projectId}:${record?.id ?? ''}:${record?.version ?? ''}`,
    async () => {
      const r0 = record as RecordOf<'order'>
      const chain: RecordOf<'order'>[] = [r0]
      let prev = r0.previous_id ?? r0.data.replaces?.id ?? null
      let complete = true
      while (prev && chain.length < 20) {
        try {
          const r = await docs.get('order', projectId, prev)
          if (chain.some((c) => c.id === r.id && c.version === r.version)) break
          chain.push(r)
          prev = r.previous_id ?? r.data.replaces?.id ?? null
        } catch {
          complete = false
          break
        }
      }
      return { chain: chain.reverse(), complete: complete && !prev }
    },
    Boolean(record),
  )
}

function TrackingDetail() {
  const { id = '' } = useParams()
  const rec = useRecord('order', id)
  const r = rec.data
  return (
    <Workspace id="P11" record={r?.reference ?? 'Order tracking'} chips={[r && `Version ${r.version}`]}>
      <Boundary state={rec} what="The order">
        {(o) => <Tracking record={o} reload={rec.reload} />}
      </Boundary>
    </Workspace>
  )
}

function Tracking({ record, reload }: { record: RecordOf<'order'>; reload: () => void }) {
  const { ctx, can } = useAccess()
  const navigate = useNavigate()
  const [amending, setAmending] = useState(false)
  const now = today(ctx?.timezone)
  const canAmend = OPEN_ORDER.has(record.status) && can(editPermission('order'))
  if (amending)
    return (
      <OrderEditor
        amendmentOf={record}
        onCancel={() => setAmending(false)}
        onSaved={(r) => navigate(docPath('order', r.id, `${screen('P11').path}/${record.id}`))}
      />
    )
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="order"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="order" record={record} onDone={reload} only={['request_cancel', 'cancel', 'close']} />
            <div className="flex flex-wrap gap-2">
              {canAmend && (
                <Button size="sm" onClick={() => setAmending(true)}>
                  Prepare amendment
                </Button>
              )}
              <Link className="text-caption text-brand hover:underline" to={docPath('order', record.id)}>
                Open the order
              </Link>
            </div>
          </div>
        }
      >
        <p className="text-caption text-foreground-muted">
          Cancellation is requested here and decided by another person; the order stays effective until then, and nothing already
          received or billed is released. Closing records the disposal of the remaining (residual) quantity.
        </p>
      </RecordHeader>
      <Progress record={record} now={now} />
      <Obligations orderId={record.id} asOf={now} />
      <Revisions record={record} />
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Linked documents</h2>
        <Linked orderId={record.id} />
      </Card>
      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** Ordered against received, damaged, accepted and rejected per line, with delays. Guidance from posted documents. */
function Progress({ record, now }: { record: RecordOf<'order'>; now: string }) {
  const item = useOptionLabel('item')
  const info = useItemInfo(record.data.lines.map((l) => l.item_id))
  const p = useOrderProgress(record)
  return (
    <Card padded={false}>
      <h2 className="px-4 pt-4 text-subheading font-semibold">Delivery and acceptance by line</h2>
      <Boundary state={p} what="Receipts and inspections">
        {(d) => (
          <>
            {!d.complete && (
              <p role="note" className="mx-4 mt-2 rounded-control bg-warning-soft px-3 py-2 text-caption">
                Some receipts or inspections could not be read with your access, so these figures may be understated.
              </p>
            )}
            <DataTable
              embedded
              rowKey={(l) => l.key}
              rows={record.data.lines}
              columns={[
                { id: 'i', header: 'Item', render: (l) => item(l.item_id) },
                { id: 'o', header: 'Ordered', render: (l) => qty(l.cost.quantity, info(l.item_id)?.unit) },
                { id: 'd', header: 'Delivered', render: (l) => qty(d.lines.get(l.key)?.delivered ?? '0.000') },
                { id: 'dm', header: 'Damaged', render: (l) => qty(d.lines.get(l.key)?.damaged ?? '0.000') },
                { id: 'a', header: 'Accepted', render: (l) => qty(d.lines.get(l.key)?.accepted ?? '0.000') },
                { id: 'r', header: 'Rejected', render: (l) => qty(d.lines.get(l.key)?.rejected ?? '0.000') },
                {
                  id: 'rest',
                  header: 'Not yet delivered',
                  render: (l) => qty(subQty(l.cost.quantity, d.lines.get(l.key)?.delivered ?? '0.000')),
                },
                {
                  id: 'w',
                  header: 'Expected',
                  render: (l) => {
                    const rest = subQty(l.cost.quantity, d.lines.get(l.key)?.delivered ?? '0.000')
                    const late = l.delivery_on < now && isPositive(rest) && OPEN_ORDER.has(record.status)
                    return (
                      <span className="flex items-center gap-2">
                        {localDate(l.delivery_on)}
                        {late && <Badge tone="danger">Late</Badge>}
                      </span>
                    )
                  },
                },
              ]}
            />
            <p className="px-4 py-2 text-caption text-foreground-muted">
              From posted receipts and inspections you can see. The server decides the remaining quantity on every receipt preview.
            </p>
          </>
        )}
      </Boundary>
    </Card>
  )
}

/**
 * The order's obligation portions (rc5ListObligations with the order as source): planned, open commitment, received unbilled,
 * billed (consumed), payable, recorded pending bank, cleared and future cash. Stages are columns of one portion and are never
 * added together.
 */
function Obligations({ orderId, asOf }: { orderId: string; asOf: string }) {
  const { projectId, can } = useAccess()
  const allowed = can('procurement_ap:view')
  const pages = useP5Pages(
    `order-oblig:${projectId}:${orderId}:${asOf}`,
    (cursor) => payables.obligations(projectId, { as_of: asOf, source_id: orderId, cursor, limit: 100 }),
    allowed,
  )
  return (
    <Card padded={false}>
      <div className="px-4 pt-4">
        <h2 className="text-subheading font-semibold">Committed, billed and residual</h2>
        <p className="text-caption text-foreground-muted">The order's own totals are in the header above; these are its dated portions.</p>
      </div>
      {!allowed ? (
        <p className="px-4 py-3 text-caption text-foreground-muted">Obligation portions need accounts-payable view access.</p>
      ) : (
        <Boundary state={pages.query} what="Obligations" isEmpty={(d) => d.items.length === 0} emptyTitle="No obligations recorded for this order yet">
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(t) => t.obligation_key}
                rows={pages.items}
                columns={[
                  { id: 'k', header: 'Portion', render: (t) => t.obligation_key.slice(0, 12) },
                  { id: 'e', header: 'Expected', render: (t) => localDate(t.expected_on) },
                  { id: 'p', header: 'Planned', render: (t) => <Money value={t.planned} /> },
                  { id: 'c', header: 'Open commitment', render: (t) => <Money value={t.committed} /> },
                  { id: 'u', header: 'Received unbilled', render: (t) => <Money value={t.unbilled} /> },
                  { id: 'b', header: 'Billed (consumed)', render: (t) => <Money value={t.consumed} /> },
                  { id: 'y', header: 'Payable', render: (t) => <Money value={t.payable} /> },
                  { id: 'r', header: 'Recorded, pending bank', render: (t) => <Money value={t.recorded} /> },
                  { id: 'cl', header: 'Cleared', render: (t) => (t.bank_history_available ? <Money value={t.cleared} /> : 'Bank history unavailable') },
                  {
                    id: 'f',
                    header: 'Future cash',
                    render: (t) => (
                      <span className="flex items-center gap-2">
                        <Money value={t.future_cash} strong />
                        {t.forecast_stale && <Badge tone="warning">Forecast stale</Badge>}
                      </span>
                    ),
                  },
                ]}
              />
              <LoadMore pages={pages} />
              <p className="px-4 py-2 text-caption text-foreground-muted">
                Each row is one dated portion. Received unbilled is part of the commitment, not extra cash; columns are stages and are
                never added together.
              </p>
            </>
          )}
        </Boundary>
      )}
    </Card>
  )
}

/** Version timeline and a side-by-side comparison of any two versions. */
function Revisions({ record }: { record: RecordOf<'order'> }) {
  const chain = useRevisionChain(record)
  const [a, setA] = useState('')
  const [b, setB] = useState('')
  return (
    <Card>
      <h2 className="mb-2 text-subheading font-semibold">Versions and amendments</h2>
      <Boundary state={chain} what="Versions">
        {(c) => {
          const tag = (r: RecordOf<'order'>) => `${r.id}:${r.version}`
          const left = c.chain.find((r) => tag(r) === a) ?? c.chain[Math.max(0, c.chain.length - 2)]
          const right = c.chain.find((r) => tag(r) === b) ?? c.chain[c.chain.length - 1]
          const options = c.chain.map((r) => ({ id: tag(r), label: `${r.reference} v${r.version} · ${STATUS_LABEL[r.status]}` }))
          return (
            <div className="flex flex-col gap-4">
              {!c.complete && <p className="text-caption text-warning">Earlier versions exist that you cannot open.</p>}
              <ol className="flex flex-col gap-2 border-l-2 border-line pl-4">
                {c.chain.map((r) => (
                  <li key={tag(r)} className="text-body">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link className="font-medium text-brand hover:underline" to={docPath('order', r.id)}>
                        {r.reference} v{r.version}
                      </Link>
                      <StatusBadge status={r.status} />
                      <span className="text-caption text-foreground-muted">ordered {localDate(r.data.ordered_on)}</span>
                      <Money value={r.amounts?.gross ?? null} />
                    </div>
                    {r.data.amendment_reason && <p className="text-caption">Amendment: {r.data.amendment_reason}</p>}
                  </li>
                ))}
              </ol>
              {c.chain.length > 1 && left && right && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormField label="Compare">
                      <NamedSelect label="Earlier version" options={options} value={tag(left)} onChange={setA} />
                    </FormField>
                    <FormField label="With">
                      <NamedSelect label="Later version" options={options} value={tag(right)} onChange={setB} />
                    </FormField>
                  </div>
                  <LineCompare before={left.data} after={right.data} beforeLabel={`v${left.version}`} afterLabel={`v${right.version}`} />
                  {left.amounts && right.amounts && (
                    <p className="text-caption">
                      Server gross <Money value={left.amounts.gross} /> → <Money value={right.amounts.gross} strong />
                      {compareDecimal(left.amounts.committed, right.amounts.committed, 2) !== 0 && (
                        <>
                          {' '}
                          · commitment <Money value={left.amounts.committed} /> → <Money value={right.amounts.committed} strong />
                        </>
                      )}
                    </p>
                  )}
                </>
              )}
            </div>
          )
        }}
      </Boundary>
    </Card>
  )
}

/** Receipts, invoices and returns that name this order as their source, newest first. */
function Linked({ orderId }: { orderId: string }) {
  const { projectId } = useAccess()
  const q = useP5Query(`order-linked:${projectId}:${orderId}`, (signal) =>
    Promise.all(
      (['receipt', 'invoice', 'advance'] as const).map((kind) =>
        docs.list(projectId, { kind, source_id: orderId, limit: 50 }, { signal }).then(
          (p) => p.items,
          () => [],
        ),
      ),
    ).then((all) => all.flat().sort((x, y) => (x.event_on < y.event_on ? 1 : -1))),
  )
  return (
    <Boundary state={q} what="Linked documents" isEmpty={(d) => d.length === 0} emptyTitle="Nothing recorded against this order yet">
      {(items) => (
        <ul className="flex flex-col divide-y divide-line">
          {items.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-body">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-caption text-foreground-muted">{localDate(s.event_on)}</span>
                <Link className="text-brand hover:underline" to={docPath(s.kind as 'receipt', s.id)}>
                  {s.reference}
                </Link>
                <span className="text-caption">{s.label}</span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge status={s.status} />
                <Money value={s.amount} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Boundary>
  )
}
