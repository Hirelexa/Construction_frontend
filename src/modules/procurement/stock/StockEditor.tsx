import { Button, Card, FormField, Input, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  compareDecimal,
  DraftFooter,
  editPermission,
  EvidenceUpload,
  newLineKey,
  OptionSelect,
  qty,
  stock,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useP5Query,
  type RecordOf,
} from '../core'
import { blankDim, DimEditor } from '../orders/parts'
import { decimalError, pad } from '../orders/qty'
import { MaterialNote } from './Ledger'

type Stock = rc5.Rc5Stock
type Line = rc5.Rc5StockLine
type StockKind = Stock['kind']

export const STOCK_KIND: Record<StockKind, { title: string; effect: string; out: boolean }> = {
  opening: { title: 'Opening balance', effect: 'Brings existing material into accepted stock, at a unit cost.', out: false },
  issue: { title: 'Issue to site', effect: 'Takes available stock out of the store for use on site, charged to the budget dimensions.', out: true },
  transfer: {
    title: 'Store transfer',
    effect: 'Moves available stock from one store to another in the same project: an out leg and an in leg, posted together.',
    out: true,
  },
  site_return: { title: 'Return from site', effect: 'Brings unused material back from site into the store.', out: false },
  adjust_in: { title: 'Adjustment in', effect: 'Corrects a count upwards, with a reason and a unit cost.', out: false },
  adjust_out: { title: 'Adjustment out', effect: 'Corrects a count downwards, with a reason. Never below zero accepted stock.', out: true },
}
const COSTED = new Set<StockKind>(['opening', 'adjust_in'])
const CHARGED = new Set<StockKind>(['issue', 'site_return'])

const blank = (on: string, kind: StockKind): Stock => ({ kind, on, store_id: '', reason: '', lines: [], documents: [] })

/**
 * P16 stock document editor: opening, site issue, store transfer, return from site and adjustments in or out, each with a reason.
 * Out-going lines show what the store holds as available on the date (server balance); nothing is updated here before the
 * server posts. A transfer needs two different stores.
 */
export function StockEditor({
  record,
  kind = 'issue',
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'stock'>
  kind?: StockKind
  onSaved: (r: RecordOf<'stock'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const draft = useDraft('stock', record?.data ?? blank(today(ctx?.timezone), kind), record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Stock>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (i: number, patch: Partial<Line>) => draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const sameStore = d.kind === 'transfer' && d.destination_id && d.destination_id === d.store_id
  const clean = useAllClean(d.documents)
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Movement</h2>
        <fieldset>
          <legend className="text-label font-medium text-foreground-body">Kind *</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(STOCK_KIND) as StockKind[]).map((k) => (
              <label key={k} className={`flex cursor-pointer flex-col gap-1 rounded-control border p-3 ${d.kind === k ? 'border-brand bg-pale' : 'border-line'}`}>
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name="stock-kind"
                    checked={d.kind === k}
                    disabled={Boolean(record)}
                    onChange={() =>
                      draft.setData((x) => ({
                        ...x,
                        kind: k,
                        destination_id: k === 'transfer' ? x.destination_id : undefined,
                        lines: x.lines.map((l) => ({
                          ...l,
                          unit_cost: COSTED.has(k) ? l.unit_cost : undefined,
                          dimensions: CHARGED.has(k) ? l.dimensions : undefined,
                        })),
                      }))
                    }
                  />
                  {STOCK_KIND[k].title}
                </span>
                <span className="text-caption text-foreground-muted">{STOCK_KIND[k].effect}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label={d.kind === 'transfer' ? 'From store' : 'Store'} required error={f['store_id']}>
            <OptionSelect kind="store" value={d.store_id} onChange={(v) => set({ store_id: v })} />
          </FormField>
          {d.kind === 'transfer' && (
            <FormField label="To store" required error={f['destination_id'] ?? (sameStore ? 'Choose a different store' : undefined)}>
              <OptionSelect kind="store" value={d.destination_id ?? ''} onChange={(v) => set({ destination_id: v || undefined })} />
            </FormField>
          )}
          <FormField label="Date" required error={f['on']}>
            <Input type="date" value={d.on} min={ctx?.locked_through ?? undefined} onChange={(e) => set({ on: e.target.value })} />
          </FormField>
        </div>
        <div className="mt-3">
          <FormField label="Reason" required error={f['reason'] ?? (d.reason && d.reason.trim().length < 3 ? 'At least three characters' : undefined)}>
            <Textarea maxLength={1000} value={d.reason} onChange={(e) => set({ reason: e.target.value })} />
          </FormField>
        </div>
        <div className="mt-2">
          <MaterialNote />
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading font-semibold">Lines ({d.lines.length})</h2>
          <Button
            size="sm"
            onClick={() =>
              draft.setData((x) => ({
                ...x,
                lines: [...x.lines, { key: newLineKey(), item_id: '', quantity: '', ...(COSTED.has(x.kind) ? { unit_cost: '' } : {}) }],
              }))
            }
          >
            Add line
          </Button>
        </div>
        {f['lines'] && <p role="alert" className="mb-2 text-caption text-danger">{f['lines']}</p>}
        <ol className="flex flex-col gap-3">
          {d.lines.map((l, i) => (
            <li key={l.key} className="rounded-control border border-line p-3">
              <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]">
                <FormField label="Item" required error={f[`lines.${i}.item_id`]}>
                  <OptionSelect kind="item" value={l.item_id} onChange={(v) => setLine(i, { item_id: v })} />
                </FormField>
                <FormField label="Quantity" required error={f[`lines.${i}.quantity`] ?? (l.quantity ? decimalError(l.quantity, 'qty') : undefined)}>
                  <Input inputMode="decimal" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} onBlur={(e) => setLine(i, { quantity: pad(e.target.value, 3) })} />
                  {STOCK_KIND[d.kind].out && d.store_id && l.item_id && <Available storeId={d.store_id} itemId={l.item_id} on={d.on} quantity={l.quantity} />}
                </FormField>
                {COSTED.has(d.kind) ? (
                  <FormField label="Unit cost (₹)" required error={f[`lines.${i}.unit_cost`] ?? (l.unit_cost ? decimalError(l.unit_cost, 'rate') : undefined)}>
                    <Input
                      inputMode="decimal"
                      value={l.unit_cost ?? ''}
                      onChange={(e) => setLine(i, { unit_cost: e.target.value })}
                      onBlur={(e) => setLine(i, { unit_cost: pad(e.target.value, 4) })}
                    />
                  </FormField>
                ) : (
                  <span />
                )}
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Remove line ${i + 1}`}
                  onClick={() => draft.setData((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}
                >
                  Remove
                </Button>
              </div>
              {CHARGED.has(d.kind) && (
                <div className="mt-3">
                  <label className="flex items-center gap-2 text-caption">
                    <input
                      type="checkbox"
                      checked={Boolean(l.dimensions)}
                      onChange={(e) => setLine(i, { dimensions: e.target.checked ? blankDim() : undefined })}
                    />
                    Charge to budget dimensions
                  </label>
                  {l.dimensions && (
                    <div className="mt-2">
                      <DimEditor value={l.dimensions} prefix={`lines.${i}.dimensions`} errors={f} onChange={(dim) => setLine(i, { dimensions: dim })} />
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Supporting documents</h2>
        <EvidenceUpload purpose="other" label="Add the count sheet, issue slip or approval" value={d.documents} onChange={(ids) => set({ documents: ids })} />
        {clean === false && <p className="mt-2 text-caption text-warning">Some files are not clean yet; posting waits for the scan.</p>}
      </Card>

      <Card>
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('stock'))} onSaved={onSaved} onReload={onReload} />
        {onCancel && (
          <Button className="mt-3" variant="ghost" onClick={onCancel}>
            Close without saving
          </Button>
        )}
      </Card>
    </div>
  )
}

/** Available stock of one item at one store on the date, from the server (no local deduction). */
function Available({ storeId, itemId, on, quantity }: { storeId: string; itemId: string; on: string; quantity: string }) {
  const { projectId, can } = useAccess()
  const q = useP5Query(
    `avail:${projectId}:${storeId}:${itemId}:${on}`,
    (signal) => stock.balances(projectId, { as_of: on, store_id: storeId, item_id: itemId, limit: 1 }, { signal }),
    can('procurement_stock:view') && Boolean(on),
  )
  if (q.status !== 'ready') return null
  const b = q.data.items[0]
  if (!b) return <span className="text-caption text-warning">Nothing held at this store on that date.</span>
  const short = decimalError(quantity, 'qty') === undefined && compareDecimal(quantity, b.available, 3) > 0
  return (
    <span className={`text-caption ${short ? 'text-danger' : 'text-foreground-muted'}`}>
      Available {qty(b.available, b.unit)} (reserved {qty(b.reserved)}, quarantine {qty(b.quarantine)})
      {short && ' — more than available'}
    </span>
  )
}
