import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, FormField, Input, Textarea } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  compareDecimal,
  DraftFooter,
  editPermission,
  EvidenceUpload,
  lineEstimate,
  localDate,
  Money,
  newLineKey,
  OptionSelect,
  qty,
  subMoney,
  sumMoney,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useOptionLabel,
  useP5Query,
  type RecordOf,
} from '../core'
import { blankDim, DimEditor, DocPicker, RefLink } from './parts'
import { decimalError, pad } from './qty'
import { loadAwardCandidates, loadRequisitionCandidates, sourceKeyOf, type Candidate } from './sources'
import { LineCompare } from './compare'

type Order = rc5.Rc5Order
type Line = rc5.Rc5OrderLine
type Term = rc5.Rc5Term

const TERM_LABEL: Record<Term['kind'], string> = {
  advance: 'Advance',
  delivery: 'On delivery',
  milestone: 'Milestone',
  balance: 'Balance',
}

const blankOrder = (on: string): Order => ({
  vendor_id: '',
  ordered_on: on,
  mode: 'competitive',
  terms: '',
  lines: [],
  schedule: [],
  documents: [],
})

/**
 * P10/P11 order editor: one supplier, lines taken only from an approved award or a reviewed requisition (each line keeps its
 * source references and stable key), costs, taxes, delivery dates, store and dimensions, the payment schedule and documents.
 * Three uses: a new order, a revision of a draft or returned order, and an amendment (a new order that `replaces` an issued one,
 * with a reason). The schedule-to-gross check is guidance against the server preview; the server decides.
 */
export function OrderEditor({
  record,
  amendmentOf,
  award,
  requisition,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'order'>
  amendmentOf?: RecordOf<'order'>
  award?: string
  requisition?: string
  onSaved: (r: RecordOf<'order'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { projectId, ctx, can } = useAccess()
  const vendorName = useOptionLabel('vendor')
  const itemName = useOptionLabel('item')
  const initial: Order = record
    ? record.data
    : amendmentOf
      ? {
          ...amendmentOf.data,
          ordered_on: today(ctx?.timezone),
          replaces: { kind: 'order', id: amendmentOf.id, version: amendmentOf.version },
          amendment_reason: '',
        }
      : blankOrder(today(ctx?.timezone))
  const draft = useDraft('order', initial, record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Order>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (i: number, patch: Partial<Line>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const setCost = (i: number, patch: Partial<rc5.Rc5Cost>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, cost: { ...l.cost, ...patch } } : l)) }))
  const setTerm = (i: number, patch: Partial<Term>) =>
    draft.setData((x) => ({ ...x, schedule: x.schedule.map((t, j) => (j === i ? { ...t, ...patch } : t)) }))

  // Source of new lines: an approved award (competitive) or a reviewed requisition (direct).
  const [tab, setTab] = useState<'award' | 'requisition'>(requisition ? 'requisition' : 'award')
  const [awardId, setAwardId] = useState(award ?? '')
  const [reqId, setReqId] = useState(requisition ?? '')
  const sourceId = tab === 'award' ? awardId : reqId
  const src = useP5Query(
    `order-src:${projectId}:${tab}:${sourceId}`,
    () => (tab === 'award' ? loadAwardCandidates(projectId, sourceId) : loadRequisitionCandidates(projectId, sourceId)),
    Boolean(sourceId),
  )
  const hasAward = d.lines.some((l) => l.award_line)
  const hasDirect = d.lines.some((l) => !l.award_line)
  const refusal = (c: Candidate): string | null => {
    if (d.lines.some((l) => sourceKeyOf(l) === c.sourceKey)) return 'Already on this order'
    if (c.line.award_line) {
      if (hasDirect) return 'This order holds direct-purchase lines; award lines need their own order'
      if (d.vendor_id && c.vendorId !== d.vendor_id) return 'Awarded to another supplier: one supplier per order'
    } else if (hasAward) return 'This order holds award lines; a direct purchase needs its own order'
    return null
  }
  const add = (cs: readonly Candidate[]) =>
    draft.setData((x) => {
      let next = x
      for (const c of cs) {
        const vendor = c.vendorId ?? next.vendor_id
        if (next.lines.some((l) => sourceKeyOf(l) === c.sourceKey)) continue
        if (c.line.award_line && next.vendor_id && c.vendorId !== next.vendor_id) continue
        next = {
          ...next,
          vendor_id: vendor,
          mode: c.line.award_line ? 'competitive' : 'direct',
          lines: [...next.lines, { key: newLineKey(), ...c.line }],
        }
      }
      return next
    })
  // A deep link from an approved award (or reviewed requisition) fills the order once, for a single supplier only.
  const prefilled = useRef(false)
  useEffect(() => {
    if (prefilled.current || src.status !== 'ready' || record || amendmentOf || d.lines.length > 0) return
    if (!(award || requisition)) return
    prefilled.current = true
    const vendors = new Set(src.data.candidates.map((c) => c.vendorId))
    if (tab === 'requisition' || vendors.size === 1) add(src.data.candidates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src.status])

  const scheduleTotal = sumMoney(d.schedule.map((t) => t.amount))
  const gross = draft.preview?.amounts?.gross ?? null
  const clean = useAllClean(d.documents)
  const direct = d.mode === 'direct'
  const canEdit = can(editPermission('order'))

  return (
    <div className="flex flex-col gap-4">
      {amendmentOf && (
        <Card>
          <h2 className="text-subheading font-semibold">Amendment of {amendmentOf.reference}</h2>
          <p className="mt-1 text-caption text-foreground-muted">
            An issued order is never edited. This prepares a replacement that references version {amendmentOf.version}; once approved
            and issued it supersedes the open balance. Received, accepted and billed history stays with the original.
          </p>
          <div className="mt-3">
            <FormField label="Reason for the amendment" required error={f['amendment_reason']}>
              <Textarea maxLength={1000} value={d.amendment_reason ?? ''} onChange={(e) => set({ amendment_reason: e.target.value })} />
            </FormField>
          </div>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Supplier and terms</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Supplier" required error={f['vendor_id']}>
            <OptionSelect kind="vendor" value={d.vendor_id} disabled={hasAward} onChange={(v) => set({ vendor_id: v })} />
          </FormField>
          <FormField label="Order date" required error={f['ordered_on']}>
            <Input type="date" value={d.ordered_on} onChange={(e) => set({ ordered_on: e.target.value })} />
          </FormField>
          <FormField label="Purchase route" required error={f['mode']}>
            <NamedSelect
              label="Purchase route"
              options={[
                { id: 'competitive', label: 'Competitive (from an approved award)' },
                { id: 'direct', label: 'Direct purchase (from a reviewed requisition)' },
              ]}
              value={d.mode}
              disabled={d.lines.length > 0}
              onChange={(v) => set({ mode: v as Order['mode'] })}
            />
          </FormField>
        </div>
        {hasAward && <p className="mt-2 text-caption text-foreground-muted">The supplier comes from the award lines. Remove them to change it.</p>}
        {direct && (
          <div className="mt-3">
            <FormField label="Direct purchase justification" required error={f['justification']}>
              <Textarea maxLength={1000} value={d.justification ?? ''} onChange={(e) => set({ justification: e.target.value || undefined })} />
            </FormField>
            <p className="mt-1 text-caption text-foreground-muted">
              A direct purchase still needs a reviewed requisition, policy eligibility and an independent approval.
            </p>
          </div>
        )}
        <div className="mt-3">
          <FormField label="Commercial terms" required error={f['terms']}>
            <Textarea maxLength={500} value={d.terms} onChange={(e) => set({ terms: e.target.value })} />
          </FormField>
        </div>
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Add lines from a source</h2>
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Source of lines">
          <Button size="sm" variant={tab === 'award' ? 'primary' : 'outline'} aria-pressed={tab === 'award'} onClick={() => setTab('award')}>
            Approved award
          </Button>
          <Button
            size="sm"
            variant={tab === 'requisition' ? 'primary' : 'outline'}
            aria-pressed={tab === 'requisition'}
            onClick={() => setTab('requisition')}
          >
            Reviewed requisition (direct)
          </Button>
        </div>
        {tab === 'award' ? (
          <DocPicker kind="award" statuses={['approved']} label="Award" value={awardId} onChange={(id) => setAwardId(id)} />
        ) : (
          <DocPicker kind="requisition" statuses={['approved']} label="Requisition" value={reqId} onChange={(id) => setReqId(id)} />
        )}
        {sourceId && src.status === 'loading' && <p className="mt-2 text-caption">Tracing the source lines…</p>}
        {sourceId && (src.status === 'denied' || src.status === 'error' || src.status === 'notfound' || src.status === 'unavailable') && (
          <p role="alert" className="mt-2 text-caption text-danger">
            The source lines could not be read. Tracing an award needs access to its quotations, RFQ and requisitions.
          </p>
        )}
        {src.status === 'ready' && (
          <div className="mt-3 flex flex-col gap-2">
            {src.data.note && (
              <p className="text-caption text-foreground-muted">
                {tab === 'award' ? 'Selection reason' : 'Requisition justification'}: {src.data.note}
              </p>
            )}
            {src.data.problems.map((p) => (
              <p key={p} role="alert" className="text-caption text-warning">
                {p}
              </p>
            ))}
            {[...new Set(src.data.candidates.map((c) => c.vendorId ?? ''))].map((v) => {
              const group = src.data.candidates.filter((c) => (c.vendorId ?? '') === v)
              const open = group.filter((c) => !refusal(c))
              return (
                <div key={v || 'direct'} className="rounded-control border border-line p-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{v ? vendorName(v) : 'Supplier chosen on this order'}</span>
                    <Button size="sm" disabled={open.length === 0} onClick={() => add(open)}>
                      Add {open.length} line{open.length === 1 ? '' : 's'}
                    </Button>
                  </div>
                  <ul className="flex flex-col gap-1">
                    {group.map((c) => {
                      const why = refusal(c)
                      return (
                        <li key={c.sourceKey} className="flex flex-wrap items-center justify-between gap-2 text-caption">
                          <span>
                            {itemName(c.line.item_id)} · {qty(c.line.cost.quantity)} at ₹{c.line.cost.unit_rate} · due{' '}
                            {localDate(c.line.delivery_on)}
                          </span>
                          {why ? (
                            <span className="text-foreground-muted">{why}</span>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => add([c])}>
                              Add
                            </Button>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
            {new Set(src.data.candidates.map((c) => c.vendorId)).size > 1 && (
              <p className="text-caption text-foreground-muted">
                This award is split between suppliers. Each supplier needs its own order; lines of another supplier are refused here.
              </p>
            )}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Lines ({d.lines.length})</h2>
        {f['lines'] && <p role="alert" className="mb-2 text-caption text-danger">{f['lines']}</p>}
        {d.lines.length === 0 && <p className="text-caption text-foreground-muted">Add lines from an approved award or a reviewed requisition.</p>}
        <ol className="flex flex-col gap-3">
          {d.lines.map((l, i) => {
            const p = `lines.${i}`
            const base = lineEstimate(l.cost.quantity, l.cost.unit_rate, l.cost.discount)
            return (
              <li key={l.key} className="rounded-control border border-line p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {i + 1}. {itemName(l.item_id)}
                    </span>
                    {l.award_line ? <Badge tone="info">Award line</Badge> : <Badge tone="warning">Direct</Badge>}
                    <span className="text-caption">
                      Need <RefLink r={l.need} />
                      {l.award_line && (
                        <>
                          {' '}
                          · <RefLink r={l.award_line} />
                        </>
                      )}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label={`Remove line ${i + 1}`}
                    onClick={() => draft.setData((x) => ({ ...x, lines: x.lines.filter((y) => y.key !== l.key) }))}
                  >
                    Remove
                  </Button>
                </div>
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <FormField label="Quantity" required error={f[`${p}.cost.quantity`] ?? (l.cost.quantity ? decimalError(l.cost.quantity, 'qty') : undefined)}>
                    <Input inputMode="decimal" value={l.cost.quantity} onChange={(e) => setCost(i, { quantity: e.target.value })} onBlur={(e) => setCost(i, { quantity: pad(e.target.value, 3) })} />
                  </FormField>
                  <FormField label="Unit rate (₹)" required error={f[`${p}.cost.unit_rate`] ?? (l.cost.unit_rate ? decimalError(l.cost.unit_rate, 'rate') : undefined)}>
                    <Input inputMode="decimal" value={l.cost.unit_rate} onChange={(e) => setCost(i, { unit_rate: e.target.value })} onBlur={(e) => setCost(i, { unit_rate: pad(e.target.value, 4) })} />
                  </FormField>
                  <FormField label="Discount (₹)" required error={f[`${p}.cost.discount`] ?? decimalError(l.cost.discount, 'money')}>
                    <Input inputMode="decimal" value={l.cost.discount} onChange={(e) => setCost(i, { discount: e.target.value })} onBlur={(e) => setCost(i, { discount: pad(e.target.value, 2) })} />
                  </FormField>
                  <FormField label="Tax code" error={f[`${p}.cost.tax_code`]}>
                    <OptionSelect kind="tax_code" value={l.cost.tax_code ?? ''} placeholder="None" onChange={(v) => setCost(i, { tax_code: v || undefined })} />
                  </FormField>
                  <FormField label="Tax rate (fraction)" required error={f[`${p}.cost.tax_rate`] ?? decimalError(l.cost.tax_rate, 'fraction')}>
                    <Input inputMode="decimal" value={l.cost.tax_rate} onChange={(e) => setCost(i, { tax_rate: e.target.value })} />
                  </FormField>
                  <FormField label="Freight (₹)" required error={f[`${p}.cost.freight`] ?? decimalError(l.cost.freight, 'money')}>
                    <Input inputMode="decimal" value={l.cost.freight} onChange={(e) => setCost(i, { freight: e.target.value })} onBlur={(e) => setCost(i, { freight: pad(e.target.value, 2) })} />
                  </FormField>
                  <FormField label="Other charges (₹)" required error={f[`${p}.cost.other`] ?? decimalError(l.cost.other, 'money')}>
                    <Input inputMode="decimal" value={l.cost.other} onChange={(e) => setCost(i, { other: e.target.value })} onBlur={(e) => setCost(i, { other: pad(e.target.value, 2) })} />
                  </FormField>
                  <FormField label="Expected delivery" required error={f[`${p}.delivery_on`]}>
                    <Input type="date" value={l.delivery_on} onChange={(e) => setLine(i, { delivery_on: e.target.value })} />
                  </FormField>
                  <FormField label="Deliver to store" error={f[`${p}.store_id`]}>
                    <OptionSelect kind="store" value={l.store_id ?? ''} placeholder="Not a store delivery" onChange={(v) => setLine(i, { store_id: v || undefined })} />
                  </FormField>
                  <div className="flex flex-col justify-end">
                    <span className="text-caption text-foreground-muted">Base (estimate)</span>
                    <Money value={base} />
                  </div>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-caption text-brand">Budget dimensions</summary>
                  <div className="mt-2">
                    <DimEditor value={l.dimensions ?? blankDim()} prefix={`${p}.dimensions`} errors={f} onChange={(dim) => setLine(i, { dimensions: dim })} />
                  </div>
                </details>
              </li>
            )
          })}
        </ol>
        <p className="mt-2 text-caption text-foreground-muted">
          Base estimates are quantity × rate less discount, rounded half-up. Tax, charges and totals come from the server preview.
        </p>
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading font-semibold">Payment schedule</h2>
          <Button
            size="sm"
            onClick={() =>
              draft.setData((x) => ({
                ...x,
                schedule: [...x.schedule, { key: newLineKey(), kind: x.schedule.length ? 'balance' : 'advance', due_on: x.ordered_on, amount: '' }],
              }))
            }
          >
            Add term
          </Button>
        </div>
        {f['schedule'] && <p role="alert" className="mb-2 text-caption text-danger">{f['schedule']}</p>}
        <ol className="flex flex-col gap-2">
          {d.schedule.map((t, i) => (
            <li key={t.key} className="grid items-end gap-3 rounded-control border border-line p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <FormField label="Term" required error={f[`schedule.${i}.kind`]}>
                <NamedSelect
                  label={`Term ${i + 1}`}
                  options={(Object.keys(TERM_LABEL) as Term['kind'][]).map((k) => ({ id: k, label: TERM_LABEL[k] }))}
                  value={t.kind}
                  onChange={(v) => setTerm(i, { kind: v as Term['kind'] })}
                />
              </FormField>
              <FormField label="Due on" required error={f[`schedule.${i}.due_on`]}>
                <Input type="date" value={t.due_on} onChange={(e) => setTerm(i, { due_on: e.target.value })} />
              </FormField>
              <FormField label="Amount (₹)" required error={f[`schedule.${i}.amount`] ?? (t.amount ? decimalError(t.amount, 'money') : undefined)}>
                <Input inputMode="decimal" value={t.amount} onChange={(e) => setTerm(i, { amount: e.target.value })} onBlur={(e) => setTerm(i, { amount: pad(e.target.value, 2) })} />
              </FormField>
              <Button
                size="sm"
                variant="danger"
                aria-label={`Remove term ${i + 1}`}
                onClick={() => draft.setData((x) => ({ ...x, schedule: x.schedule.filter((y) => y.key !== t.key) }))}
              >
                Remove
              </Button>
            </li>
          ))}
        </ol>
        <ScheduleCheck total={scheduleTotal} gross={gross} />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Documents</h2>
        <EvidenceUpload purpose="order" value={d.documents} onChange={(ids) => set({ documents: ids })} />
        {clean === false && <p className="mt-2 text-caption text-warning">Some files are not clean yet; submission waits for the scan.</p>}
      </Card>

      {amendmentOf && (
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Effect of the amendment on lines</h2>
          <LineCompare before={amendmentOf.data} after={d} beforeLabel={`v${amendmentOf.version} (issued)`} afterLabel="This amendment" />
          <p className="mt-2 text-caption text-foreground-muted">
            The server preview below shows the commitment change and remaining quantities; nothing already received or billed is
            released.
          </p>
        </Card>
      )}

      <Card>
        <DraftFooter
          draft={draft}
          revising={Boolean(record)}
          canEdit={canEdit}
          onSaved={(r) => onSaved(r)}
          onReload={onReload}
          saveLabel={amendmentOf ? 'Save amendment draft' : undefined}
        />
        {onCancel && (
          <Button className="mt-3" variant="ghost" onClick={onCancel}>
            Close without saving
          </Button>
        )}
      </Card>
    </div>
  )
}

/** Schedule total against the server's gross (guidance; the server validates that terms equal gross). */
export function ScheduleCheck({ total, gross }: { total: string | null; gross: string | null }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 text-caption">
      <span>
        Schedule total: <Money value={total} strong />
      </span>
      {gross === null ? (
        <span className="text-foreground-muted">Preview to compare with the server's gross.</span>
      ) : total === null ? (
        <span className="text-warning">Some amounts are missing or not valid.</span>
      ) : compareDecimal(total, gross, 2) === 0 ? (
        <Badge tone="success">Matches gross <Money value={gross} /></Badge>
      ) : (
        <Badge tone="warning">
          Differs from gross <Money value={gross} /> by <Money value={subMoney(total, gross)} />
        </Badge>
      )}
    </div>
  )
}
