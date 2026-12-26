import { useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, Textarea } from '@shared/components'
import { type rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  AuditTrail,
  Boundary,
  compareDecimal,
  docs,
  DraftFooter,
  EvidenceList,
  EvidenceUpload,
  ExportButton,
  localDate,
  newLineKey,
  qty,
  RecordHeader,
  Register,
  docPath,
  screen,
  stamp,
  StatusBadge,
  today,
  useAccess,
  useDraft,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  Workspace,
  type Status,
} from '../core'
import { DecimalInput, EDITABLE, Facts, fromLocalInput, OptionChecklist, RecordRoute, Section, sumQty, toLocalInput, useCanPrepare } from '../setup/kit'
import { BidNote, DocPicker, NeedLabel, useNeed } from './shared'

type Rfq = rc5.Rc5Rfq
type Invite = rc5.Rc5Invite
type RfqRecord = rc5.Rc5RfqRecord

export const RFQ_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'issued', 'closed', 'cancelled']
const P07 = screen('P07').path

/** P07 Requests for quotation. */
export function RfqsPage() {
  return (
    <Routes>
      <Route index element={<RfqHome />} />
      <Route path="new" element={<NewRfq />} />
      <Route path=":id" element={<RecordRoute screenId="P07" kind="rfq" render={(id) => <RfqDetail id={id} />} />} />
    </Routes>
  )
}

function RfqHome() {
  const nav = useNavigate()
  const prepare = useCanPrepare('rfq')
  return (
    <Workspace
      id="P07"
      actions={
        prepare ? (
          <Button variant="primary" onClick={() => nav(`${P07}/new`)}>
            New RFQ
          </Button>
        ) : undefined
      }
    >
      <Register kind="rfq" statuses={RFQ_STATUSES} filters={['status', 'search', 'dates', 'vendor', 'item']} />
    </Workspace>
  )
}

function NewRfq() {
  const nav = useNavigate()
  const { ctx } = useAccess()
  const initial: Rfq = { issued_on: today(ctx?.timezone), closes_at: '', suppliers: [], terms: '', lines: [], documents: [] }
  return (
    <Workspace id="P07" record="New RFQ">
      <Card>
        <RfqEditor initial={initial} onSaved={(r) => nav(docPath('rfq', r.id))} onCancel={() => nav(P07)} />
      </Card>
    </Workspace>
  )
}

const needKey = (r: rc5.Rc5Ref) => `${r.id}:${r.line_key ?? ''}`

function RfqEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Rfq
  existing?: RfqRecord
  onSaved: (r: RfqRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('rfq', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('rfq')
  const [source, setSource] = useState('')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Rfq>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (key: string, patch: Partial<Invite>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  const add = (need: rc5.Rc5Ref, quantity: string) =>
    draft.setData((x) => ({ ...x, lines: [...x.lines, { key: newLineKey(), need, quantity }] }))
  const remove = (key: string) => draft.setData((x) => ({ ...x, lines: x.lines.filter((l) => l.key !== key) }))
  // Invitation lines grouped by requisition line, so a split of one need stays together.
  const groups = new Map<string, Invite[]>()
  for (const l of d.lines) groups.set(needKey(l.need), [...(groups.get(needKey(l.need)) ?? []), l])
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Issue date" required error={e.issued_on}>
          <Input type="date" value={d.issued_on} onChange={(ev) => set({ issued_on: ev.target.value })} />
        </FormField>
        <FormField label="Bidding closes at" required error={e.closes_at}>
          <Input type="datetime-local" value={toLocalInput(d.closes_at)} onChange={(ev) => set({ closes_at: fromLocalInput(ev.target.value) })} />
        </FormField>
      </div>
      <FormField label="Commercial terms" required error={e.terms}>
        <Textarea maxLength={500} value={d.terms} onChange={(ev) => set({ terms: ev.target.value })} />
      </FormField>
      <OptionChecklist kind="vendor" legend="Suppliers invited" values={d.suppliers} onChange={(ids) => set({ suppliers: ids })} error={e.suppliers} />
      <section className="flex flex-col gap-3" aria-label="Invitation lines">
        <h3 className="text-subheading font-semibold">Lines ({d.lines.length})</h3>
        {e.lines && <p className="text-caption text-danger">{e.lines}</p>}
        <div className="rounded-card border border-line p-4">
          <FormField label="Add lines from an approved requisition">
            <DocPicker kind="requisition" statuses={['approved', 'partial']} label="Requisition" value={source} onChange={setSource} />
          </FormField>
          {source && <SourceLines reqId={source} taken={new Set(d.lines.map((l) => needKey(l.need)))} onAdd={add} />}
        </div>
        {[...groups.entries()].map(([k, lines]) => (
          <NeedGroup
            key={k}
            lines={lines}
            errors={e}
            index={(key) => d.lines.findIndex((l) => l.key === key)}
            onQuantity={(key, v) => setLine(key, { quantity: v })}
            onSplit={() => add(lines[0].need, '')}
            onRemove={remove}
          />
        ))}
      </section>
      <div className="flex flex-col gap-1">
        <span className="text-label font-medium">Drawings and specifications for bidders</span>
        <EvidenceUpload purpose="other" value={d.documents} onChange={(ids) => set({ documents: ids })} />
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

/** The lines of one approved requisition, to invite. Each is added once; a split is made on the added line. */
function SourceLines({ reqId, taken, onAdd }: { reqId: string; taken: Set<string>; onAdd: (need: rc5.Rc5Ref, quantity: string) => void }) {
  const q = useRecord('requisition', reqId)
  const item = useOptionLabel('item')
  return (
    <Boundary state={q} what="The requisition">
      {(r) => (
        <ul className="mt-3 flex flex-col divide-y divide-line">
          {r.data.lines.map((l) => {
            const ref: rc5.Rc5Ref = { kind: 'requisition', id: r.id, version: r.version, line_key: l.key }
            const added = taken.has(needKey(ref))
            return (
              <li key={l.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-caption">
                <span>
                  <span className="font-medium">{item(l.item_id)}</span> · {qty(l.quantity)} by {localDate(l.needed_on)} · {l.specification}
                </span>
                <Button size="sm" disabled={added} onClick={() => onAdd(ref, l.quantity)}>
                  {added ? 'Added' : 'Invite'}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
    </Boundary>
  )
}

function NeedGroup({
  lines,
  errors,
  index,
  onQuantity,
  onSplit,
  onRemove,
}: {
  lines: Invite[]
  errors: Record<string, string>
  index: (key: string) => number
  onQuantity: (key: string, v: string) => void
  onSplit: () => void
  onRemove: (key: string) => void
}) {
  const { line } = useNeed(lines[0].need)
  const invited = sumQty(lines.map((l) => l.quantity))
  const over = invited && line ? compareDecimal(invited, line.quantity, 3) > 0 : false
  return (
    <fieldset className="flex flex-col gap-2 rounded-card border border-line p-4">
      <legend className="px-1">
        <NeedLabel need={lines[0].need} />
      </legend>
      {lines.map((l, n) => {
        const i = index(l.key)
        return (
          <div key={l.key} className="flex flex-wrap items-end gap-2">
            <FormField label={lines.length > 1 ? `Lot ${n + 1} quantity` : 'Quantity to invite'} required error={errors[`lines.${i}.quantity`] ?? errors[`lines.${i}.need`]}>
              <DecimalInput places={3} value={l.quantity} onChange={(v) => onQuantity(l.key, v)} />
            </FormField>
            <Button size="sm" variant="danger" onClick={() => onRemove(l.key)}>
              Remove
            </Button>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-3 text-caption">
        <Button size="sm" onClick={onSplit}>
          Split into another lot
        </Button>
        <span>
          Invited {invited ? qty(invited) : '—'}
          {line ? ` of ${qty(line.quantity)} requested` : ''} (guidance; the server checks what remains unsourced)
        </span>
        {over && <Badge tone="warning">More than requested</Badge>}
      </div>
    </fieldset>
  )
}

/** P07 RFQ detail: invitation, lines, supplier responses, PDF and history. Reusable by the approvals screen. */
export function RfqDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const q = useRecord('rfq', id)
  const prepare = useCanPrepare('rfq')
  const prepareQuote = useCanPrepare('quote')
  const prepareAward = useCanPrepare('award')
  const vendor = useOptionLabel('vendor')
  const { ctx } = useAccess()
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The RFQ">
        {(r) => (
          <>
            <RecordHeader kind="rfq" record={r} actions={<ActionBar kind="rfq" record={r} onDone={done} />}>
              <div className="flex flex-wrap items-center gap-3">
                {prepare && EDITABLE.has(r.status) && !editing && (
                  <Button size="sm" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {prepareQuote && r.status === 'issued' && (
                  <Link className="text-caption text-brand hover:underline" to={`${screen('P08').path}/new?rfq=${r.id}`}>
                    Record a quotation
                  </Link>
                )}
                {prepareAward && r.status === 'closed' && (
                  <Link className="text-caption text-brand hover:underline" to={`${screen('P09').path}/new?rfq=${r.id}`}>
                    Compare and award
                  </Link>
                )}
              </div>
              {editing ? (
                <RfqEditor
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
                      ['Issue date', localDate(r.data.issued_on)],
                      ['Bidding closes', stamp(r.data.closes_at)],
                      ['Suppliers invited', r.data.suppliers.map((v) => vendor(v)).join(', ')],
                      ['Commercial terms', r.data.terms],
                    ]}
                  />
                  <DataTable
                    embedded
                    rowKey={(l) => l.key}
                    rows={r.data.lines}
                    columns={[
                      { id: 'n', header: 'Requisition line', render: (l) => <NeedLabel need={l.need} /> },
                      { id: 'q', header: 'Invited quantity', render: (l) => qty(l.quantity) },
                    ]}
                  />
                  <div>
                    <h3 className="mb-1 text-label font-semibold">Bidder documents</h3>
                    <EvidenceList ids={r.data.documents} />
                  </div>
                </>
              )}
            </RecordHeader>
            <Section title="RFQ document">
              <div className="flex flex-col gap-2">
                <p className="text-caption text-foreground-muted">
                  The PDF is prepared for authorized download. Nothing is emailed to suppliers from this system.
                </p>
                <ExportButton
                  label="Download RFQ"
                  scopeKey={`rfq:${r.id}:${r.version}`}
                  report={{
                    kind: 'rfq_pdf',
                    start: r.data.issued_on,
                    end: (() => {
                      const close = r.data.closes_at.slice(0, 10)
                      const t = today(ctx?.timezone)
                      return close && close >= r.data.issued_on ? close : t >= r.data.issued_on ? t : r.data.issued_on
                    })(),
                    subject: { kind: 'rfq', id: r.id, version: r.version },
                    format: 'pdf',
                  }}
                />
              </div>
            </Section>
            <Responses rfq={r} />
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

/** Each invited supplier's response, from the quotations recorded against this RFQ. */
function Responses({ rfq }: { rfq: RfqRecord }) {
  const { projectId, can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const allowed = can(viewPermission('quote'))
  const q = useP5Query(
    `rfq-quotes:${projectId}:${rfq.id}`,
    () => allPages((cursor) => docs.list(projectId, { kind: 'quote', source_id: rfq.id, cursor, limit: 100 }), 500),
    allowed,
  )
  if (!allowed) return null
  return (
    <Section title="Responses">
      <BidNote />
      <Boundary state={q} what="Responses">
        {(d) => {
          const rows = rfq.data.suppliers.map((v) => ({ v, quotes: d.items.filter((s) => s.vendor_id === v) }))
          return (
            <>
              <DataTable
                embedded
                rowKey={(x) => x.v}
                rows={rows}
                columns={[
                  { id: 'v', header: 'Supplier', render: (x) => vendor(x.v) },
                  {
                    id: 's',
                    header: 'Response',
                    render: (x) =>
                      x.quotes.length === 0 ? (
                        <span className="text-foreground-muted">No quotation recorded</span>
                      ) : (
                        <span className="flex flex-col gap-1">
                          {x.quotes.map((s) => (
                            <span key={s.id} className="flex items-center gap-2">
                              <Link className="text-brand hover:underline" to={docPath('quote', s.id)}>
                                {s.reference}
                              </Link>
                              <StatusBadge status={s.status} />
                              <span className="text-caption text-foreground-muted">v{s.version}</span>
                            </span>
                          ))}
                        </span>
                      ),
                  },
                ]}
              />
              {!d.complete && <p className="mt-2 text-caption text-foreground-muted">Not every quotation could be listed; open the register for all.</p>}
            </>
          )
        }}
      </Boundary>
    </Section>
  )
}
