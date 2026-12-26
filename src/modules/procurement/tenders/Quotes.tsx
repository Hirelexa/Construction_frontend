import { useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, DataTable, FormField, Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  DraftFooter,
  EvidenceList,
  EvidenceUpload,
  lineEstimate,
  localDate,
  Money,
  newLineKey,
  qty,
  RecordHeader,
  Register,
  docPath,
  screen,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useOptionLabel,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { asPercent, CodeSelect, DecimalInput, EDITABLE, Facts, FractionInput, RecordRoute, unitRate, useCanPrepare } from '../setup/kit'
import { BidNote, DocPicker, InviteLabel, NeedLabel } from './shared'

type Quote = rc5.Rc5Quote
type Offer = rc5.Rc5Offer
type Cost = rc5.Rc5Cost
type QuoteRecord = rc5.Rc5QuoteRecord

const QUOTE_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'expired', 'cancelled', 'superseded']
const P08 = screen('P08').path

/** P08 Supplier quotation register. */
export function QuotesPage() {
  return (
    <Routes>
      <Route index element={<QuoteHome />} />
      <Route path="new" element={<NewQuote />} />
      <Route path=":id" element={<RecordRoute screenId="P08" kind="quote" render={(id) => <QuoteDetail id={id} />} />} />
    </Routes>
  )
}

function QuoteHome() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const prepare = useCanPrepare('quote')
  const rfq = params.get('rfq') ?? undefined
  return (
    <Workspace
      id="P08"
      actions={
        prepare ? (
          <Button variant="primary" onClick={() => nav(`${P08}/new${rfq ? `?rfq=${rfq}` : ''}`)}>
            Record quotation
          </Button>
        ) : undefined
      }
    >
      <BidNote />
      <Register kind="quote" statuses={QUOTE_STATUSES} filters={['status', 'search', 'dates', 'vendor']} fixed={rfq ? { source_id: rfq } : undefined} />
    </Workspace>
  )
}

const blankQuote = (quotedOn: string): Quote => ({
  rfq: { kind: 'rfq', id: '', version: 0 },
  vendor_id: '',
  vendor_reference: '',
  quoted_on: quotedOn,
  valid_until: '',
  payment_terms: '',
  lines: [],
  documents: [],
})

function NewQuote() {
  const nav = useNavigate()
  const { ctx } = useAccess()
  const [params] = useSearchParams()
  const initial = blankQuote(today(ctx?.timezone))
  const rfq = params.get('rfq')
  if (rfq) initial.rfq = { kind: 'rfq', id: rfq, version: 0 }
  return (
    <Workspace id="P08" record="New quotation">
      <Card>
        <QuoteEditor initial={initial} onSaved={(r) => nav(docPath('quote', r.id))} onCancel={() => nav(P08)} />
      </Card>
    </Workspace>
  )
}

const offerFor = (rfq: rc5.Rc5RfqRecord, inv: rc5.Rc5Invite): Offer => ({
  key: newLineKey(),
  invitation: { kind: 'rfq', id: rfq.id, version: rfq.version, line_key: inv.key },
  cost: { quantity: inv.quantity, unit_rate: '', discount: '0.00', tax_rate: '', freight: '0.00', other: '0.00' },
  delivery_on: '',
})

function QuoteEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Quote
  existing?: QuoteRecord
  onSaved: (r: QuoteRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('quote', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('quote')
  const vendor = useOptionLabel('vendor')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Quote>) => draft.setData((x) => ({ ...x, ...patch }))
  const rfqQ = useRecord('rfq', d.rfq.id || undefined)
  const rfq = rfqQ.status === 'ready' ? rfqQ.data : undefined
  // A newly chosen RFQ fills its version and one offer line per invitation; an existing quotation keeps its lines.
  useEffect(() => {
    if (!rfq || rfq.id !== d.rfq.id || d.rfq.version !== 0 || d.lines.length > 0) return
    draft.setData((x) => ({ ...x, rfq: { kind: 'rfq', id: rfq.id, version: rfq.version }, lines: rfq.data.lines.map((inv) => offerFor(rfq, inv)) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rfq?.id, rfq?.version, d.rfq.id, d.rfq.version])
  const setOffer = (key: string, patch: Partial<Offer>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  const setCost = (key: string, patch: Partial<Cost>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, cost: { ...l.cost, ...patch } } : l)) }))
  const quoted = new Set(d.lines.map((l) => l.invitation.line_key))
  const missing = rfq?.data.lines.filter((inv) => !quoted.has(inv.key)) ?? []
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="RFQ" required error={e.rfq ?? e['rfq.id']}>
          <DocPicker
            kind="rfq"
            statuses={['issued', 'closed']}
            label="RFQ"
            value={d.rfq.id}
            disabled={Boolean(existing)}
            onChange={(id) => set({ rfq: { kind: 'rfq', id, version: 0 }, lines: [], vendor_id: '' })}
          />
        </FormField>
        <FormField label="Supplier" required error={e.vendor_id}>
          <NamedSelect
            placeholder={rfq ? 'Choose an invited supplier' : 'Choose the RFQ first'}
            disabled={!rfq}
            options={(rfq?.data.suppliers ?? []).map((v) => ({ id: v, label: vendor(v) }))}
            value={d.vendor_id}
            onChange={(v) => set({ vendor_id: v })}
          />
        </FormField>
        <FormField label="Supplier's quotation reference" required error={e.vendor_reference}>
          <Input value={d.vendor_reference} maxLength={500} spellCheck={false} onChange={(ev) => set({ vendor_reference: ev.target.value })} />
        </FormField>
        <FormField label="Quoted on" required error={e.quoted_on}>
          <Input type="date" value={d.quoted_on} onChange={(ev) => set({ quoted_on: ev.target.value })} />
        </FormField>
        <FormField label="Valid until" required error={e.valid_until}>
          <Input type="date" value={d.valid_until} min={d.quoted_on || undefined} onChange={(ev) => set({ valid_until: ev.target.value })} />
        </FormField>
        <FormField label="Payment terms" required error={e.payment_terms}>
          <Input value={d.payment_terms} maxLength={500} onChange={(ev) => set({ payment_terms: ev.target.value })} />
        </FormField>
      </div>
      <section className="flex flex-col gap-3" aria-label="Offer lines">
        <h3 className="text-subheading font-semibold">Offer lines ({d.lines.length})</h3>
        {e.lines && <p className="text-caption text-danger">{e.lines}</p>}
        {d.lines.map((l, i) => (
          <OfferEditor
            key={l.key}
            offer={l}
            invite={rfq?.data.lines.find((inv) => inv.key === l.invitation.line_key)}
            errors={e}
            path={`lines.${i}`}
            onOffer={(p) => setOffer(l.key, p)}
            onCost={(p) => setCost(l.key, p)}
            onRemove={() => draft.setData((x) => ({ ...x, lines: x.lines.filter((o) => o.key !== l.key) }))}
          />
        ))}
        {rfq && missing.length > 0 && (
          <div className="flex flex-col gap-1 rounded-control bg-canvas px-3 py-2 text-caption">
            <span>Invitation lines not quoted by this supplier:</span>
            {missing.map((inv) => (
              <span key={inv.key} className="flex flex-wrap items-center gap-2">
                <NeedLabel need={inv.need} link={false} />
                <Button size="sm" onClick={() => set({ lines: [...d.lines, offerFor(rfq, inv)] })}>
                  Add offer
                </Button>
              </span>
            ))}
          </div>
        )}
      </section>
      <div className="flex flex-col gap-1">
        <span className="text-label font-medium">Original offer (as received from the supplier)</span>
        <EvidenceUpload purpose="quote" value={d.documents} onChange={(ids) => set({ documents: ids })} label="Attach the original offer" />
      </div>
      <DraftFooter draft={draft} revising={Boolean(existing)} canEdit={prepare} onReload={onReload} onSaved={(r) => onSaved(r)} />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}

function OfferEditor({
  offer,
  invite,
  errors,
  path,
  onOffer,
  onCost,
  onRemove,
}: {
  offer: Offer
  invite?: rc5.Rc5Invite
  errors: Record<string, string>
  path: string
  onOffer: (p: Partial<Offer>) => void
  onCost: (p: Partial<Cost>) => void
  onRemove: () => void
}) {
  const f = (k: string) => errors[`${path}.${k}`]
  const c = offer.cost
  const base = lineEstimate(c.quantity, c.unit_rate, c.discount)
  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line p-4">
      <legend className="px-1">
        {invite ? <NeedLabel need={invite.need} link={false} /> : <span className="text-foreground-muted">Invitation line</span>}
      </legend>
      {invite && <p className="text-caption text-foreground-muted">Invited quantity {qty(invite.quantity)}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Quantity offered" required error={f('cost.quantity')}>
          <DecimalInput places={3} value={c.quantity} onChange={(v) => onCost({ quantity: v })} />
        </FormField>
        <FormField label="Unit price (INR, before tax)" required error={f('cost.unit_rate')}>
          <DecimalInput places={4} value={c.unit_rate} onChange={(v) => onCost({ unit_rate: v })} />
        </FormField>
        <FormField label="Discount (INR)" required error={f('cost.discount')}>
          <DecimalInput places={2} value={c.discount} onChange={(v) => onCost({ discount: v })} />
        </FormField>
        <FormField label="Tax code" error={f('cost.tax_code')}>
          <CodeSelect kind="tax_code" value={c.tax_code ?? ''} placeholder="None" onChange={(v) => onCost({ tax_code: v || undefined })} />
        </FormField>
        <FormField label="Tax rate (fraction)" required error={f('cost.tax_rate')}>
          <FractionInput value={c.tax_rate} onChange={(v) => onCost({ tax_rate: v })} />
        </FormField>
        <FormField label="Freight (INR)" required error={f('cost.freight')}>
          <DecimalInput places={2} value={c.freight} onChange={(v) => onCost({ freight: v })} />
        </FormField>
        <FormField label="Other charges (INR)" required error={f('cost.other')}>
          <DecimalInput places={2} value={c.other} onChange={(v) => onCost({ other: v })} />
        </FormField>
        <FormField label="Delivery by" required error={f('delivery_on')}>
          <Input type="date" value={offer.delivery_on} onChange={(ev) => onOffer({ delivery_on: ev.target.value })} />
        </FormField>
        <FormField label="Warranty" error={f('warranty')}>
          <Input value={offer.warranty ?? ''} maxLength={500} onChange={(ev) => onOffer({ warranty: ev.target.value || undefined })} />
        </FormField>
      </div>
      <p className="text-caption">
        Base estimate (quantity × price − discount, guidance only): <Money value={base} />. Tax, landed cost and totals come from the server
        preview.
      </p>
      <Button size="sm" variant="danger" className="self-start" onClick={onRemove}>
        Not quoted
      </Button>
    </fieldset>
  )
}

/** P08 quotation detail: offer lines, validity, original offer, versions and eligibility. Reusable by the approvals screen. */
export function QuoteDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('quote', id)
  const prepare = useCanPrepare('quote')
  const vendor = useOptionLabel('vendor')
  const { ctx } = useAccess()
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <BidNote />
      <Boundary state={q} what="The quotation">
        {(r) => {
          const expired = r.data.valid_until < today(ctx?.timezone)
          return (
            <>
              <RecordHeader kind="quote" record={r} actions={<QuoteActions r={r} onDone={done} />}>
                {prepare && EDITABLE.has(r.status) && !editing && (
                  <Button size="sm" className="self-start" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {editing ? (
                  <QuoteEditor
                    key={r.version}
                    initial={r.data}
                    existing={r}
                    onCancel={() => setEditing(false)}
                    onReload={done}
                    onSaved={() => {
                      setEditing(false)
                      done()
                    }}
                  />
                ) : (
                  <>
                    <Facts
                      items={[
                        ['Supplier', vendor(r.data.vendor_id)],
                        ['Supplier reference', r.data.vendor_reference],
                        ['RFQ', <Link key="r" className="text-brand hover:underline" to={docPath('rfq', r.data.rfq.id)}>Open RFQ (version {r.data.rfq.version})</Link>],
                        ['Quoted on', localDate(r.data.quoted_on)],
                        ['Valid until', `${localDate(r.data.valid_until)}${expired ? ' (validity passed)' : ''}`],
                        ['Payment terms', r.data.payment_terms],
                      ]}
                    />
                    <OfferTable lines={r.data.lines} />
                    <div>
                      <h3 className="mb-1 text-label font-semibold">Original offer</h3>
                      <EvidenceList ids={r.data.documents} />
                    </div>
                  </>
                )}
              </RecordHeader>
              <AuditTrail subjectId={r.id} />
            </>
          )
        }}
      </Boundary>
    </div>
  )
}

/** Submit waits for a clean original offer; withdrawal and decisions as the server lists them. */
function QuoteActions({ r, onDone }: { r: QuoteRecord; onDone: () => void }) {
  const clean = useAllClean(r.data.documents)
  const ok = clean === true && r.data.documents.length > 0
  return (
    <div className="flex flex-col gap-1">
      <ActionBar kind="quote" record={r} onDone={onDone} hide={ok ? [] : ['submit']} />
      {r.actions.includes('submit') && !ok && (
        <p className="text-caption text-foreground-muted">
          {r.data.documents.length === 0
            ? 'Attach the original offer before submitting.'
            : clean === null
              ? 'Submit is offered once the offer has finished scanning.'
              : 'The attached offer is not clean: replace it before submitting.'}
        </p>
      )}
    </div>
  )
}

function OfferTable({ lines }: { lines: readonly Offer[] }) {
  return (
    <DataTable
      embedded
      rowKey={(l) => l.key}
      rows={lines}
      columns={[
        { id: 'i', header: 'Invitation', render: (l) => <InviteLabel invitation={l.invitation} /> },
        { id: 'q', header: 'Quantity', render: (l) => qty(l.cost.quantity) },
        { id: 'r', header: 'Unit price', render: (l) => unitRate(l.cost.unit_rate) },
        { id: 'd', header: 'Discount', render: (l) => <Money value={l.cost.discount} /> },
        { id: 't', header: 'Tax', render: (l) => `${l.cost.tax_code ? `${l.cost.tax_code} · ` : ''}${asPercent(l.cost.tax_rate) ?? l.cost.tax_rate}` },
        { id: 'f', header: 'Freight', render: (l) => <Money value={l.cost.freight} /> },
        { id: 'o', header: 'Other', render: (l) => <Money value={l.cost.other} /> },
        { id: 'b', header: 'Base estimate', render: (l) => <Money value={lineEstimate(l.cost.quantity, l.cost.unit_rate, l.cost.discount)} /> },
        { id: 'w', header: 'Delivery', render: (l) => localDate(l.delivery_on) },
        { id: 'y', header: 'Warranty', render: (l) => l.warranty ?? '—' },
      ]}
    />
  )
}
