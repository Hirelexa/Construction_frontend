import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, Checkbox, DataTable, FormField, Input, Segmented, Textarea } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  AuditTrail,
  Boundary,
  compareDecimal,
  docPath,
  docs,
  DraftFooter,
  editPermission,
  EvidenceList,
  EvidenceUpload,
  lineEstimate,
  localDate,
  Money,
  newLineKey,
  OptionSelect,
  qty,
  RecordHeader,
  Register,
  screen,
  subMoney,
  sumMoney,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useHere,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  Workspace,
  type RecordOf,
  type Status,
} from '../core'
import { CodeSelect, DecimalInput, Facts, FractionInput, unitRate } from '../setup/kit'
import { blankDim, DEAD, DimEditor, DimView, DocPicker, Estimate, ExceptionPanel, isMoney, isPositive, linkButton, Notice, RefLink } from './parts'
import { MatchView, matchPath, PostWithFreshMatch } from './Matching'
import { TraceTable } from './trace'

type Invoice = rc5.Rc5Invoice
type Line = rc5.Rc5BillLine

export const INVOICE_STATUSES: readonly Status[] = [
  'draft',
  'submitted',
  'returned',
  'rejected',
  'approved',
  'posted',
  'disputed',
  'partial',
  'cleared',
  'cancelled',
  'reversed',
]
const EDITABLE = new Set<Status>(['draft', 'returned'])

/** P17 Supplier invoices: register (`index`), capture (`new`) and one invoice (`:id`). */
export function InvoicesPage() {
  return (
    <Routes>
      <Route index element={<InvoiceList />} />
      <Route path="new" element={<NewInvoice />} />
      <Route path=":id" element={<InvoiceRoute />} />
    </Routes>
  )
}

function InvoiceList() {
  const { can } = useAccess()
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace
      id="P17"
      actions={
        can(editPermission('invoice')) && (
          <Link className={linkButton} to="new">
            Capture invoice
          </Link>
        )
      }
    >
      <Register
        kind="invoice"
        statuses={INVOICE_STATUSES}
        filters={['status', 'search', 'dates', 'vendor', 'source']}
        columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
        empty={{ title: 'No supplier invoices match', hint: 'Capture an invoice against accepted order lines, or through the controlled non-PO path.' }}
      />
    </Workspace>
  )
}

function NewInvoice() {
  const navigate = useNavigate()
  return (
    <Workspace id="P17" record="New supplier invoice">
      <InvoiceEditor onSaved={(r) => navigate(docPath('invoice', r.id, screen('P17').path))} onCancel={() => navigate(screen('P17').path)} />
    </Workspace>
  )
}

function InvoiceRoute() {
  const { id = '' } = useParams()
  const rec = useRecord('invoice', id)
  const r = rec.data
  return (
    <Workspace id="P17" record={r?.reference ?? 'Supplier invoice'} chips={[r && `Version ${r.version}`, r && `Supplier invoice ${r.data.invoice_no}`]}>
      <InvoiceDetail id={id} />
    </Workspace>
  )
}

/** One supplier invoice (P17; embedded by P27): header, lines and lots, deductions, evidence, server match, actions, history. */
export function InvoiceDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('invoice', id)
  return (
    <Boundary state={rec} what="The supplier invoice">
      {(r) => (
        <InvoiceView
          record={r}
          onReload={rec.reload}
          onChanged={() => {
            rec.reload()
            onChanged?.()
          }}
        />
      )}
    </Boundary>
  )
}

function InvoiceView({ record, onChanged, onReload }: { record: RecordOf<'invoice'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const here = useHere()
  const [editing, setEditing] = useState(false)
  const d = record.data
  const dups = useDuplicates(d.vendor_id, d.invoice_no, record.id)
  const clean = useAllClean(d.documents)
  if (editing)
    return (
      <InvoiceEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const canEdit = EDITABLE.has(record.status) && can(editPermission('invoice'))
  const dupList = dups.status === 'ready' ? dups.data : []
  const holdSubmit = dupList.length > 0 || clean !== true
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="invoice"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="invoice" record={record} onDone={onChanged} hide={holdSubmit ? ['post', 'submit'] : ['post']} />
            <PostWithFreshMatch record={record} onDone={onChanged} />
            {canEdit && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <InvoiceFacts record={record} />
        {record.actions.includes('submit') && holdSubmit && (
          <Notice tone="warning">
            {dupList.length > 0
              ? 'Submit is withheld: another live invoice from this supplier carries the same invoice number.'
              : clean === false
                ? 'Submit is withheld: every attached document must pass the scan.'
                : 'Submit is withheld until the evidence scan finishes.'}
          </Notice>
        )}
        <DuplicateList dups={dupList} />
      </RecordHeader>

      <Card padded={false}>
        <h2 className="px-4 pt-4 text-subheading font-semibold">Lines</h2>
        <BillLines invoice={d} from={here} />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Deductions and offsets</h2>
        <Deductions invoice={d} />
      </Card>

      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Evidence</h2>
        <EvidenceList ids={d.documents} />
      </Card>

      {d.mode === 'po' && record.status !== 'draft' && (
        <>
          <MatchView invoiceId={record.id} />
          <p className="-mt-2 text-caption">
            <Link className="text-brand hover:underline" to={matchPath(record.id, here)}>
              Open in matching and disputes
            </Link>
          </p>
        </>
      )}
      <ExceptionPanel sourceId={record.id} onChanged={onChanged} />
      {!['draft', 'submitted', 'returned', 'rejected', 'cancelled'].includes(record.status) && <TraceTable sourceId={record.id} />}
      <AuditTrail subjectId={record.id} />
    </div>
  )
}

export function InvoiceFacts({ record }: { record: RecordOf<'invoice'> }) {
  const vendor = useOptionLabel('vendor')
  const d = record.data
  return (
    <div className="flex flex-col gap-3">
      <Facts
        items={[
          ['Supplier', vendor(d.vendor_id)],
          ['Supplier invoice number', d.invoice_no],
          ['Invoice date', localDate(d.invoice_on)],
          ['Received', localDate(d.received_on)],
          ['Due', localDate(d.due_on)],
          ['Route', d.mode === 'po' ? <Badge tone="info">Against purchase orders</Badge> : <Badge tone="warning">Non-PO exception</Badge>],
          ['Declared gross', <Money key="g" value={d.declared_gross} strong />],
        ]}
      />
      {d.mode === 'non_po' && (
        <Notice tone="warning">
          Non-PO reason: {d.exception_reason ?? 'none recorded'}. This needs coding, evidence, budget and the additional approval
          the policy names.
        </Notice>
      )}
      {record.amounts && d.declared_gross && compareDecimal(record.amounts.gross, d.declared_gross, 2) !== 0 && (
        <Notice tone="danger">
          The server&apos;s gross <Money value={record.amounts.gross} /> differs from the declared gross. The invoice cannot be posted
          until they agree.
        </Notice>
      )}
    </div>
  )
}

function BillLines({ invoice, from }: { invoice: Invoice; from: string }) {
  const item = useOptionLabel('item')
  return (
    <DataTable
      embedded
      rowKey={(l) => l.key}
      rows={invoice.lines}
      columns={[
        {
          id: 'i',
          header: 'Item',
          render: (l) => (
            <span className="flex flex-col">
              <span>{item(l.item_id)}</span>
              <DimView d={l.dimensions} />
            </span>
          ),
        },
        { id: 'o', header: 'Order line', render: (l) => (l.order_line ? <RefLink r={l.order_line} from={from} /> : 'Non-PO') },
        {
          id: 'a',
          header: 'Accepted lots',
          render: (l) =>
            l.accepted_lines.length === 0 ? (
              '—'
            ) : (
              <span className="flex flex-col text-caption">
                {l.accepted_lines.map((r) => (
                  <RefLink key={`${r.id}:${r.line_key}`} r={r} from={from} />
                ))}
              </span>
            ),
        },
        { id: 'q', header: 'Quantity', render: (l) => qty(l.cost.quantity) },
        { id: 'r', header: 'Unit rate', render: (l) => unitRate(l.cost.unit_rate) },
        { id: 'd', header: 'Discount', render: (l) => <Money value={l.cost.discount} /> },
        { id: 't', header: 'Tax', render: (l) => `${l.cost.tax_code ?? '—'} · ${l.cost.tax_rate}` },
        { id: 'f', header: 'Freight', render: (l) => <Money value={l.cost.freight} /> },
        { id: 'x', header: 'Other', render: (l) => <Money value={l.cost.other} /> },
        {
          id: 'b',
          header: 'Base',
          render: (l) => (
            <Estimate>
              <Money value={lineEstimate(l.cost.quantity, l.cost.unit_rate, l.cost.discount)} />
            </Estimate>
          ),
        },
      ]}
    />
  )
}

function Deductions({ invoice }: { invoice: Invoice }) {
  return (
    <div className="flex flex-col gap-3">
      <Facts
        items={[
          ['Retention', <Money key="r" value={invoice.retention} />],
          ['Retention release date', localDate(invoice.retention_due)],
          ['Withholding', <Money key="w" value={invoice.withholding} />],
          ['Withholding code', invoice.withholding_code ?? '—'],
        ]}
      />
      {invoice.advance_offsets.length > 0 ? (
        <ul className="flex flex-col gap-1 text-body">
          {invoice.advance_offsets.map((o) => (
            <li key={o.advance.id} className="flex flex-wrap gap-2">
              <RefLink r={o.advance} />
              <span>offset</span>
              <Money value={o.amount} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-caption text-foreground-muted">No advance offsets.</p>
      )}
      <p className="text-caption text-foreground-muted">
        Net due to the supplier is gross less retention, withholding and cleared advance offsets; the server&apos;s figure is above.
        Retained and withheld amounts are tracked as separate liabilities.
      </p>
    </div>
  )
}

/** Normalized supplier invoice number: case, spaces and separators do not make a new invoice. */
const normalize = (s: string) => s.trim().toUpperCase().replace(/[\s\-/._]/g, '')

/**
 * Live invoices of the same supplier carrying the same normalized number (rc5ListDocuments kind=invoice search=<number>, then
 * each candidate's record), excluding this one. The server enforces uniqueness per organization, supplier and fiscal year.
 */
function useDuplicates(vendorId: string, invoiceNo: string, selfId?: string) {
  const { projectId, can } = useAccess()
  const n = normalize(invoiceNo)
  return useP5Query(
    `pay-dup:${projectId}:${vendorId}:${n}:${selfId ?? ''}`,
    async () => {
      const page = await docs.list(projectId, { kind: 'invoice', search: invoiceNo.trim(), vendor_id: vendorId, limit: 50 })
      const candidates = page.items.filter((s) => s.id !== selfId && !DEAD.has(s.status)).slice(0, 20)
      const recs = await Promise.all(candidates.map((s) => docs.get('invoice', projectId, s.id).catch(() => null)))
      return recs.filter((r): r is RecordOf<'invoice'> => r !== null && normalize(r.data.invoice_no) === n)
    },
    Boolean(vendorId && n) && can(viewPermission('invoice')),
  )
}

function DuplicateList({ dups }: { dups: readonly RecordOf<'invoice'>[] }) {
  if (dups.length === 0) return null
  return (
    <div role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption">
      <p className="font-semibold text-danger">Possible duplicate supplier invoice</p>
      <ul className="ml-4 list-disc">
        {dups.map((r) => (
          <li key={r.id}>
            <Link className="text-brand hover:underline" to={docPath('invoice', r.id)}>
              {r.reference}
            </Link>{' '}
            · {r.data.invoice_no} · {localDate(r.data.invoice_on)} · {r.status}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The active policy's non-PO setting (ctx.policy_id). Unknown means no: an exception path is default-deny. */
function useNonPoAllowed(): { allowed: boolean; why: string | null } {
  const { projectId, ctx, can } = useAccess()
  const enabled = Boolean(ctx?.policy_id) && can(viewPermission('policy'))
  const q = useP5Query(`pay-policy:${projectId}:${ctx?.policy_id ?? ''}`, () => docs.get('policy', projectId, ctx?.policy_id as string), enabled)
  if (!ctx) return { allowed: false, why: 'Loading the project context…' }
  if (!ctx.policy_id) return { allowed: false, why: 'No procurement policy is active for this project.' }
  if (!can(viewPermission('policy'))) return { allowed: false, why: 'Your role cannot read the active policy, so the non-PO path is not offered.' }
  if (q.status !== 'ready') return { allowed: false, why: q.status === 'loading' ? 'Reading the active policy…' : 'The active policy could not be read.' }
  return q.data.data.allow_non_po ? { allowed: true, why: null } : { allowed: false, why: 'The active policy does not allow non-PO invoices.' }
}

type Lot = { ref: rc5.Rc5Ref; quantity: string | null; label: string; on: string }

/**
 * Accepted lots of one order, by order line: posted inspection lines with an accepted quantity, accepted service lines, and
 * goods receipt lines not yet inspected (eligible only where the policy auto-accepts). Oldest first, as the server allocates.
 */
function useAcceptedLots(orderId: string) {
  const { projectId, can } = useAccess()
  return useP5Query(
    `pay-lots:${projectId}:${orderId}`,
    async () => {
      let complete = true
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'receipt', source_id: orderId, status: 'posted', cursor, limit: 100 }), 200)
      complete = list.complete
      const per = new Map<string, Lot[]>()
      const push = (k: string, lot: Lot) => per.set(k, [...(per.get(k) ?? []), lot])
      for (const s of list.items) {
        const r = await docs.get('receipt', projectId, s.id).catch(() => ((complete = false), null))
        if (!r) continue
        const ins =
          r.data.kind === 'goods' && can(viewPermission('inspection'))
            ? await allPages((cursor) => docs.list(projectId, { kind: 'inspection', source_id: r.id, status: 'posted', cursor, limit: 100 }), 100)
            : { items: [], complete: true }
        complete = complete && ins.complete
        const inspections = (await Promise.all(ins.items.map((x) => docs.get('inspection', projectId, x.id).catch(() => ((complete = false), null))))).filter(
          (x): x is RecordOf<'inspection'> => x !== null,
        )
        for (const l of r.data.lines) {
          if (l.order_line.id !== orderId || !l.order_line.line_key) continue
          const k = l.order_line.line_key
          const recvRef: rc5.Rc5Ref = { kind: 'receipt', id: r.id, version: r.version, line_key: l.key }
          if (r.data.kind === 'service') {
            push(k, { ref: recvRef, quantity: subQty(l.delivered, l.damaged), label: `${r.reference} · accepted service`, on: r.data.received_on })
            continue
          }
          const qs = inspections.flatMap((i) =>
            i.data.lines.filter((q) => q.receipt_line.id === r.id && q.receipt_line.line_key === l.key).map((q) => ({ i, q })),
          )
          for (const { i, q } of qs)
            if (isPositive(q.accepted))
              push(k, {
                ref: { kind: 'inspection', id: i.id, version: i.version, line_key: q.key },
                quantity: q.accepted,
                label: `${i.reference} · inspected and accepted`,
                on: i.data.inspected_on,
              })
          if (qs.length === 0)
            push(k, {
              ref: recvRef,
              quantity: subQty(l.delivered, l.damaged),
              label: `${r.reference} · received, not inspected (only if the policy accepts without inspection)`,
              on: r.data.received_on,
            })
        }
      }
      for (const [k, v] of per) per.set(k, [...v].sort((a, b) => a.on.localeCompare(b.on)))
      return { per, complete }
    },
    Boolean(orderId) && can(viewPermission('receipt')),
  )
}
function subQty(a: string, b: string): string | null {
  const m = /^(\d+)\.(\d{3})$/
  const x = m.exec(a)
  const y = m.exec(b)
  if (!x || !y) return null
  const v = BigInt(x[1] + x[2]) - BigInt(y[1] + y[2])
  const s = (v < 0n ? -v : v).toString().padStart(4, '0')
  return `${v < 0n ? '-' : ''}${s.slice(0, -3)}.${s.slice(-3)}`
}

type Avail = { record: RecordOf<'advance'>; available: string }

/**
 * Advances of one supplier with a cleared, unused portion (the server's cleared less advance used). Only that portion may be
 * offset; the server checks again and refuses an excess or a duplicate offset.
 */
function useOffsetableAdvances(vendorId: string) {
  const { projectId, can } = useAccess()
  return useP5Query(
    `pay-adv-avail:${projectId}:${vendorId}`,
    async () => {
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'advance', vendor_id: vendorId, cursor, limit: 100 }), 200)
      const live = list.items.filter((s) => !DEAD.has(s.status) && !['draft', 'submitted', 'returned'].includes(s.status))
      const recs = await Promise.all(live.map((s) => docs.get('advance', projectId, s.id).catch(() => null)))
      const out: Avail[] = []
      for (const r of recs) {
        if (!r?.amounts) continue
        const available = subMoney(r.amounts.cleared, r.amounts.advance_used)
        if (isPositive(available)) out.push({ record: r, available })
      }
      return { items: out, complete: list.complete && recs.every(Boolean) }
    },
    Boolean(vendorId) && can(viewPermission('advance')),
  )
}

const blankInvoice = (on: string): Invoice => ({
  vendor_id: '',
  invoice_no: '',
  invoice_on: on,
  received_on: on,
  due_on: '',
  mode: 'po',
  lines: [],
  retention: '0.00',
  withholding: '0.00',
  advance_offsets: [],
  declared_gross: '',
  documents: [],
})

/**
 * P17 capture and revision: supplier, invoice number (checked for duplicates), dates, PO lines with their accepted lots or the
 * controlled non-PO path, cost, dimensions, retention with its release date, withholding with its code, cleared advance
 * offsets, declared gross and clean evidence. The server previews totals and the match; nothing posts from here.
 */
export function InvoiceEditor({
  record,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'invoice'>
  onSaved: (r: RecordOf<'invoice'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const vendorName = useOptionLabel('vendor')
  const draft = useDraft('invoice', record ? record.data : blankInvoice(today(ctx?.timezone)), record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Invoice>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (i: number, patch: Partial<Line>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }))
  const setCost = (i: number, patch: Partial<rc5.Rc5Cost>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, cost: { ...l.cost, ...patch } } : l)) }))
  const nonPo = useNonPoAllowed()
  const [checkedNo, setCheckedNo] = useState(d.invoice_no)
  const dups = useDuplicates(d.vendor_id, checkedNo, record?.id)
  const dupList = dups.status === 'ready' ? dups.data : []
  const clean = useAllClean(d.documents)
  const [orderId, setOrderId] = useState('')
  const order = useRecord('order', orderId || undefined)
  const lots = useAcceptedLots(orderId)
  const advances = useOffsetableAdvances(d.vendor_id)
  const itemName = useOptionLabel('item')

  const addOrderLine = (o: RecordOf<'order'>, l: rc5.Rc5OrderLine) =>
    draft.setData((x) => ({
      ...x,
      vendor_id: x.vendor_id || o.data.vendor_id,
      lines: [
        ...x.lines,
        {
          key: newLineKey(),
          item_id: l.item_id,
          order_line: { kind: 'order', id: o.id, version: o.version, line_key: l.key },
          accepted_lines: [],
          cost: { ...l.cost, quantity: '' },
          dimensions: l.dimensions,
        },
      ],
    }))
  const addFreeLine = () =>
    draft.setData((x) => ({
      ...x,
      lines: [
        ...x.lines,
        {
          key: newLineKey(),
          item_id: '',
          accepted_lines: [],
          cost: { quantity: '', unit_rate: '', discount: '0.00', tax_rate: '0', freight: '0.00', other: '0.00' },
          dimensions: blankDim(),
        },
      ],
    }))
  const setOffset = (adv: RecordOf<'advance'>, amount: string) =>
    draft.setData((x) => {
      const rest = x.advance_offsets.filter((o) => o.advance.id !== adv.id)
      return { ...x, advance_offsets: amount ? [...rest, { advance: { kind: 'advance', id: adv.id, version: adv.version }, amount }] : rest }
    })

  const baseEstimate = sumMoney(d.lines.map((l) => lineEstimate(l.cost.quantity, l.cost.unit_rate, l.cost.discount)))
  const offsetTotal = sumMoney(d.advance_offsets.map((o) => o.amount))
  const netEstimate =
    isMoney(d.declared_gross) && isMoney(d.retention) && isMoney(d.withholding) && offsetTotal !== null
      ? subMoney(subMoney(subMoney(d.declared_gross, d.retention), d.withholding), offsetTotal)
      : null

  const gate =
    d.documents.length === 0
      ? 'Attach the supplier invoice document.'
      : clean === null
        ? 'Waiting for the evidence scan to finish.'
        : clean === false
          ? 'Every document must pass the scan; remove the refused or failed one.'
          : dupList.length > 0
            ? 'Another live invoice from this supplier has the same number. Check it before continuing.'
            : d.mode === 'non_po' && !nonPo.allowed
              ? (nonPo.why ?? 'The non-PO path is not allowed.')
              : isPositive(d.retention) && !d.retention_due
                ? 'Retention needs a release date.'
                : isPositive(d.withholding) && !d.withholding_code
                  ? 'Withholding needs a configured code.'
                  : null

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Invoice</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Supplier" required error={f.vendor_id}>
            <OptionSelect
              kind="vendor"
              value={d.vendor_id}
              disabled={d.lines.some((l) => l.order_line)}
              onChange={(v) => set({ vendor_id: v, advance_offsets: [] })}
            />
          </FormField>
          <FormField label="Supplier invoice number" required error={f.invoice_no}>
            <Input value={d.invoice_no} maxLength={500} onChange={(e) => set({ invoice_no: e.target.value })} onBlur={() => setCheckedNo(d.invoice_no)} />
          </FormField>
          <FormField label="Invoice date" required error={f.invoice_on}>
            <Input type="date" value={d.invoice_on} onChange={(e) => set({ invoice_on: e.target.value })} />
          </FormField>
          <FormField label="Received on" required error={f.received_on}>
            <Input type="date" value={d.received_on} onChange={(e) => set({ received_on: e.target.value })} />
          </FormField>
          <FormField label="Due on" required error={f.due_on}>
            <Input type="date" value={d.due_on} onChange={(e) => set({ due_on: e.target.value })} />
          </FormField>
          <div className="flex flex-col gap-[6px]">
            <span className="text-label font-medium text-foreground-body">Route</span>
            <Segmented
              label="Invoice route"
              options={[
                { id: 'po' as const, label: 'Against purchase orders' },
                ...(nonPo.allowed || d.mode === 'non_po' ? [{ id: 'non_po' as const, label: 'Non-PO exception' }] : []),
              ]}
              value={d.mode}
              onChange={(m) => set({ mode: m, lines: [], exception_reason: m === 'non_po' ? (d.exception_reason ?? '') : undefined })}
            />
            {!nonPo.allowed && <span className="text-caption text-foreground-muted">{nonPo.why}</span>}
          </div>
        </div>
        {checkedNo && dups.status === 'loading' && <p className="mt-2 text-caption text-foreground-muted">Checking for duplicates…</p>}
        {checkedNo && dups.status === 'ready' && dupList.length === 0 && (
          <p className="mt-2 text-caption text-foreground-muted">No other live invoice from this supplier carries this number.</p>
        )}
        <div className="mt-2">
          <DuplicateList dups={dupList} />
        </div>
        {d.mode === 'non_po' && (
          <div className="mt-3">
            <FormField label="Why this invoice has no purchase order" required error={f.exception_reason}>
              <Textarea maxLength={1000} value={d.exception_reason ?? ''} onChange={(e) => set({ exception_reason: e.target.value })} />
            </FormField>
            <p className="mt-1 text-caption text-foreground-muted">
              A non-PO invoice needs coding, supporting evidence, budget and an additional approval. No purchase order is created.
            </p>
          </div>
        )}
      </Card>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading font-semibold">Lines</h2>
          {d.mode === 'non_po' && (
            <Button size="sm" onClick={addFreeLine}>
              Add line
            </Button>
          )}
        </div>
        {f.lines && <p role="alert" className="mb-2 text-caption text-danger">{f.lines}</p>}
        {d.mode === 'po' && (
          <div className="mb-4 flex flex-col gap-2 rounded-control border border-line p-3">
            <DocPicker
              kind="order"
              statuses={['issued', 'partial', 'fulfilled']}
              vendorId={d.vendor_id || undefined}
              value={orderId}
              onChange={(id) => setOrderId(id)}
              label="Purchase order (same supplier; an invoice may span several)"
            />
            {orderId && (
              <Boundary state={order} what="The order">
                {(o) =>
                  d.vendor_id && o.data.vendor_id !== d.vendor_id ? (
                    <Notice tone="danger">This order belongs to another supplier: an invoice covers one supplier only.</Notice>
                  ) : (
                    <ul className="flex flex-col divide-y divide-line">
                      {o.data.lines.map((l) => {
                        const on = d.lines.some((x) => x.order_line?.id === o.id && x.order_line.line_key === l.key)
                        const n = lots.status === 'ready' ? (lots.data.per.get(l.key)?.length ?? 0) : null
                        return (
                          <li key={l.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-body">
                            <span>
                              {itemName(l.item_id)} · ordered {qty(l.cost.quantity)} at {unitRate(l.cost.unit_rate)}
                              <span className="ml-2 text-caption text-foreground-muted">
                                {n === null ? '' : n === 0 ? 'no accepted lots yet' : `${n} accepted lot${n === 1 ? '' : 's'}`}
                              </span>
                            </span>
                            <Button size="sm" variant="outline" disabled={on} onClick={() => addOrderLine(o, l)}>
                              {on ? 'On this invoice' : 'Add line'}
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  )
                }
              </Boundary>
            )}
          </div>
        )}
        {d.lines.length === 0 && <p className="text-caption text-foreground-muted">No lines yet.</p>}
        <ol className="flex flex-col gap-4">
          {d.lines.map((l, i) => (
            <li key={l.key} className="flex flex-col gap-3 rounded-control border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  Line {i + 1}
                  {l.order_line && <span className="ml-2 text-caption text-foreground-muted">from order v{l.order_line.version}</span>}
                </span>
                <Button size="sm" variant="outline" onClick={() => draft.setData((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))}>
                  Remove line
                </Button>
              </div>
              {l.order_line ? (
                <p className="text-body">{itemName(l.item_id)}</p>
              ) : (
                <FormField label="Item or service" required error={f[`lines.${i}.item_id`]}>
                  <OptionSelect kind="item" value={l.item_id} onChange={(v) => setLine(i, { item_id: v })} />
                </FormField>
              )}
              <CostFields cost={l.cost} onChange={(p) => setCost(i, p)} errors={f} prefix={`lines.${i}.cost`} />
              <p className="text-caption">
                Base{' '}
                <Estimate>
                  <Money value={lineEstimate(l.cost.quantity || '0', l.cost.unit_rate || '0', l.cost.discount)} />
                </Estimate>
              </p>
              {l.order_line && (
                <LotPicker
                  orderId={l.order_line.id}
                  lineKey={l.order_line.line_key ?? ''}
                  value={l.accepted_lines}
                  onChange={(v) => setLine(i, { accepted_lines: v })}
                  error={f[`lines.${i}.accepted_lines`]}
                />
              )}
              <details>
                <summary className="cursor-pointer text-caption text-brand">Budget dimensions</summary>
                <div className="mt-2">
                  <DimEditor value={l.dimensions} onChange={(dim) => setLine(i, { dimensions: dim })} errors={f} prefix={`lines.${i}.dimensions`} />
                </div>
              </details>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Retention, withholding and advance offsets</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label="Retention (₹)" error={f.retention}>
            <DecimalInput places={2} value={d.retention} onChange={(v) => set({ retention: v })} label="Retention" />
          </FormField>
          <FormField label="Retention release date" required={isPositive(d.retention)} error={f.retention_due}>
            <Input type="date" value={d.retention_due ?? ''} onChange={(e) => set({ retention_due: e.target.value || undefined })} />
          </FormField>
          <FormField label="Withholding (₹)" error={f.withholding}>
            <DecimalInput places={2} value={d.withholding} onChange={(v) => set({ withholding: v })} label="Withholding" />
          </FormField>
          <FormField label="Withholding code" required={isPositive(d.withholding)} error={f.withholding_code}>
            <CodeSelect kind="tax_code" value={d.withholding_code ?? ''} onChange={(v) => set({ withholding_code: v || undefined })} />
          </FormField>
        </div>
        <h3 className="mb-1 mt-4 text-label font-semibold">Advance offsets</h3>
        {!d.vendor_id ? (
          <p className="text-caption text-foreground-muted">Choose the supplier first.</p>
        ) : (
          <Boundary
            state={advances}
            what="Cleared advances"
            isEmpty={(a) => a.items.length === 0 && d.advance_offsets.length === 0}
            emptyTitle="No cleared, unused advance for this supplier"
          >
            {(a) => (
              <div className="flex flex-col gap-2">
                {!a.complete && <Notice tone="warning">Some advances could not be read; the list may be incomplete.</Notice>}
                {a.items.map(({ record: adv, available }) => {
                  const cur = d.advance_offsets.find((o) => o.advance.id === adv.id)?.amount ?? ''
                  const over = cur && isMoney(cur) && compareDecimal(cur, available, 2) > 0
                  return (
                    <div key={adv.id} className="grid items-end gap-2 sm:grid-cols-[1fr_200px]">
                      <span className="text-body">
                        {adv.reference} · cleared and unused <Money value={available} />
                      </span>
                      <FormField label={`Offset from ${adv.reference}`} error={over ? 'More than the cleared unused amount' : f['advance_offsets']}>
                        <DecimalInput places={2} value={cur} onChange={(v) => setOffset(adv, v)} label={`Offset from ${adv.reference}`} />
                      </FormField>
                    </div>
                  )
                })}
                {d.advance_offsets
                  .filter((o) => !a.items.some((x) => x.record.id === o.advance.id))
                  .map((o) => (
                    <Notice key={o.advance.id} tone="warning">
                      An offset of <Money value={o.amount} /> uses an advance that no longer shows a cleared unused amount. The server will
                      refuse it unless it is still available.
                    </Notice>
                  ))}
              </div>
            )}
          </Boundary>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Totals and evidence</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Declared gross on the supplier invoice (₹)" required error={f.declared_gross}>
            <DecimalInput places={2} value={d.declared_gross} onChange={(v) => set({ declared_gross: v })} label="Declared gross" />
          </FormField>
          <div className="text-caption">
            <p className="text-foreground-muted">Base of the lines</p>
            <Estimate>
              <Money value={baseEstimate} />
            </Estimate>
          </div>
          <div className="text-caption">
            <p className="text-foreground-muted">Net after deductions and offsets</p>
            <Estimate>
              <Money value={netEstimate} />
            </Estimate>
          </div>
        </div>
        <p className="mt-1 text-caption text-foreground-muted">
          Estimates are guidance. Tax and gross come from the server preview, which must equal the declared gross.
        </p>
        <div className="mt-3">
          <FormField label="Supplier invoice and supporting documents" required error={f.documents}>
            <EvidenceUpload purpose="invoice" value={d.documents} onChange={(ids) => set({ documents: ids })} />
          </FormField>
        </div>
      </Card>

      {gate ? (
        <Notice tone="warning">{gate}</Notice>
      ) : (
        <DraftFooter
          draft={draft}
          revising={Boolean(record)}
          canEdit={can(editPermission('invoice'))}
          onReload={onReload}
          onSaved={(r) => onSaved(r)}
        />
      )}
      {draft.preview && d.vendor_id && (
        <p className="text-caption text-foreground-muted">
          Supplier {vendorName(d.vendor_id)}: the server matched this draft in the preview above; after saving, the full match is
          on the invoice.
        </p>
      )}
      {onCancel && (
        <div>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      )}
    </div>
  )
}

function CostFields({
  cost,
  onChange,
  errors,
  prefix,
}: {
  cost: rc5.Rc5Cost
  onChange: (p: Partial<rc5.Rc5Cost>) => void
  errors: Record<string, string>
  prefix: string
}) {
  const e = (k: string) => errors[`${prefix}.${k}`]
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <FormField label="Quantity invoiced" required error={e('quantity')}>
        <DecimalInput places={3} value={cost.quantity} onChange={(v) => onChange({ quantity: v })} label="Quantity invoiced" />
      </FormField>
      <FormField label="Unit rate (₹)" required error={e('unit_rate')}>
        <DecimalInput places={4} value={cost.unit_rate} onChange={(v) => onChange({ unit_rate: v })} label="Unit rate" />
      </FormField>
      <FormField label="Discount (₹)" error={e('discount')}>
        <DecimalInput places={2} value={cost.discount} onChange={(v) => onChange({ discount: v })} label="Discount" />
      </FormField>
      <FormField label="Tax code" error={e('tax_code')}>
        <CodeSelect kind="tax_code" value={cost.tax_code ?? ''} onChange={(v) => onChange({ tax_code: v || undefined })} />
      </FormField>
      <FormField label="Tax rate (fraction)" required error={e('tax_rate')}>
        <FractionInput value={cost.tax_rate} onChange={(v) => onChange({ tax_rate: v })} label="Tax rate" />
      </FormField>
      <FormField label="Freight (₹)" error={e('freight')}>
        <DecimalInput places={2} value={cost.freight} onChange={(v) => onChange({ freight: v })} label="Freight" />
      </FormField>
      <FormField label="Other charges (₹)" error={e('other')}>
        <DecimalInput places={2} value={cost.other} onChange={(v) => onChange({ other: v })} label="Other charges" />
      </FormField>
    </div>
  )
}

function LotPicker({
  orderId,
  lineKey,
  value,
  onChange,
  error,
}: {
  orderId: string
  lineKey: string
  value: readonly rc5.Rc5Ref[]
  onChange: (v: rc5.Rc5Ref[]) => void
  error?: string
}) {
  const lots = useAcceptedLots(orderId)
  const same = (a: rc5.Rc5Ref, b: rc5.Rc5Ref) => a.kind === b.kind && a.id === b.id && a.line_key === b.line_key
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-label font-medium text-foreground-body">Accepted lots to bill</legend>
      <Boundary state={lots} what="Accepted lots">
        {(l) => {
          const list = l.per.get(lineKey) ?? []
          return (
            <>
              {!l.complete && <Notice tone="warning">Some receipts or inspections could not be read; lots may be missing.</Notice>}
              {list.length === 0 && <p className="text-caption text-foreground-muted">Nothing accepted against this order line yet. It cannot be billed.</p>}
              {list.map((lot) => {
                const on = value.some((v) => same(v, lot.ref))
                return (
                  <Checkbox
                    key={`${lot.ref.kind}:${lot.ref.id}:${lot.ref.line_key}`}
                    checked={on}
                    onChange={(e) => onChange(e.target.checked ? [...value, lot.ref] : value.filter((v) => !same(v, lot.ref)))}
                    label={`${lot.label} · ${localDate(lot.on)} · ${qty(lot.quantity)}`}
                  />
                )
              })}
              {value
                .filter((v) => !list.some((lot) => same(lot.ref, v)))
                .map((v) => (
                  <Checkbox key={`${v.id}:${v.line_key}`} checked onChange={() => onChange(value.filter((x) => !same(x, v)))} label="A chosen lot no longer listed" />
                ))}
            </>
          )
        }}
      </Boundary>
      <p className="text-caption text-foreground-muted">
        The server allocates from the oldest chosen lot first and never bills rejected or returned quantities.
      </p>
      {error && (
        <span role="alert" className="text-caption text-danger">
          {error}
        </span>
      )}
    </fieldset>
  )
}
