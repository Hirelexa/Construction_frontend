import { useEffect, useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, Tabs, Textarea } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  AuditTrail,
  Boundary,
  docPath,
  docs,
  DraftFooter,
  editPermission,
  EvidenceList,
  EvidenceUpload,
  localDate,
  Money,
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
  useListFilters,
  useOptionLabel,
  useP5Query,
  useRecord,
  viewPermission,
  Workspace,
  type RecordOf,
  type Status,
} from '../core'
import { DecimalInput, Facts } from '../setup/kit'
import { DEAD, DocPicker, Estimate, ExceptionPanel, isPositive, linkButton, Notice, RefLink } from './parts'

type Adjustment = rc5.Rc5Adjustment

const KIND: Record<Adjustment['kind'], { word: string; effect: string }> = {
  credit: { word: 'Supplier credit note', effect: 'Reduces what is owed to the supplier.' },
  debit: { word: 'Supplier debit note', effect: 'Increases what is owed to the supplier.' },
  retention_release: { word: 'Retention release', effect: 'Makes retained money payable, without another expense.' },
  withholding_remittance: {
    word: 'Withholding remittance',
    effect: 'Records evidence that withheld tax was remitted. It is actual only once the bank clears it.',
  },
}
const ADJ_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'posted', 'cancelled', 'reversed']
const EDITABLE = new Set<Status>(['draft', 'returned'])
const BILLED: readonly Status[] = ['posted', 'partial', 'disputed', 'cleared']

/** P19 Credits, debits and retention: notes, returns awaiting credit, retention releases and withholding remittances. */
export function AdjustmentsPage() {
  return (
    <Routes>
      <Route index element={<AdjustmentHome />} />
      <Route path="new" element={<NewAdjustment />} />
      <Route path=":id" element={<AdjustmentRoute />} />
    </Routes>
  )
}

function AdjustmentHome() {
  const { can } = useAccess()
  const f = useListFilters('v.')
  const tab = f.get('tab') || 'notes'
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace
      id="P19"
      actions={
        can(editPermission('adjustment')) && (
          <Link className={linkButton} to="new">
            New note
          </Link>
        )
      }
    >
      <Tabs
        label="Adjustment views"
        variant="line"
        active={tab}
        onChange={(t) => f.set('tab', t === 'notes' ? '' : t)}
        items={[
          { id: 'notes', label: 'Notes and releases' },
          { id: 'returns', label: 'Returns awaiting credit' },
          { id: 'retention', label: 'Retention' },
          { id: 'withholding', label: 'Withholding' },
        ]}
      />
      {tab === 'notes' && (
        <Register
          kind="adjustment"
          statuses={ADJ_STATUSES}
          filters={['status', 'search', 'dates', 'vendor', 'source']}
          columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
          empty={{ title: 'No notes match', hint: 'Credit and debit notes, retention releases and withholding remittances appear here.' }}
        />
      )}
      {tab === 'returns' && <ReturnsAwaitingCredit />}
      {tab === 'retention' && <LiabilityTrack which="retention" />}
      {tab === 'withholding' && <LiabilityTrack which="withholding" />}
    </Workspace>
  )
}

function NewAdjustment() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const kind = (params.get('kind') as Adjustment['kind'] | null) ?? 'credit'
  return (
    <Workspace id="P19" record={`New ${KIND[kind]?.word.toLowerCase() ?? 'note'}`}>
      <AdjustmentEditor
        preset={{ kind: KIND[kind] ? kind : 'credit', invoiceId: params.get('invoice') ?? '', returnId: params.get('return') ?? '' }}
        onSaved={(r) => navigate(docPath('adjustment', r.id, screen('P19').path))}
        onCancel={() => navigate(screen('P19').path)}
      />
    </Workspace>
  )
}

function AdjustmentRoute() {
  const { id = '' } = useParams()
  const rec = useRecord('adjustment', id)
  const r = rec.data
  return (
    <Workspace id="P19" record={r?.reference ?? 'Adjustment'} chips={[r && `Version ${r.version}`, r && KIND[r.data.kind].word]}>
      <AdjustmentDetail id={id} />
    </Workspace>
  )
}

/** One credit/debit note, retention release or withholding remittance (P19; embedded by P27). */
export function AdjustmentDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('adjustment', id)
  return (
    <Boundary state={rec} what="The adjustment">
      {(r) => (
        <AdjustmentView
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

function AdjustmentView({ record, onChanged, onReload }: { record: RecordOf<'adjustment'>; onChanged: () => void; onReload: () => void }) {
  const { can } = useAccess()
  const here = useHere()
  const [editing, setEditing] = useState(false)
  const d = record.data
  const invoice = useRecord('invoice', can(viewPermission('invoice')) ? d.invoice.id : undefined)
  const clean = useAllClean(d.documents)
  if (editing)
    return (
      <AdjustmentEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const canEdit = EDITABLE.has(record.status) && can(editPermission('adjustment'))
  const reversible = record.actions.includes('request_reversal') || record.actions.includes('reverse')
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="adjustment"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="adjustment" record={record} onDone={onChanged} hide={clean === true ? [] : ['submit']} />
            {canEdit && (
              <Button size="sm" onClick={() => setEditing(true)}>
                Edit draft
              </Button>
            )}
          </div>
        }
      >
        <Facts
          items={[
            ['Type', KIND[d.kind].word],
            ['Invoice', <RefLink key="i" r={d.invoice} from={here} label={invoice.data?.reference} />],
            d.invoice_line ? ['Invoice line', <RefLink key="l" r={d.invoice_line} from={here} label="Invoice line" />] : null,
            d.return_ref ? ['Supplier return', <RefLink key="r" r={d.return_ref} from={here} />] : null,
            ['Supplier document', d.external_ref],
            ['Date', localDate(d.on)],
            ['Amount', <Money key="a" value={d.amount} strong />],
            ['Reason', d.reason],
            ['Reversal', reversible ? 'Can be reversed through a reviewed request' : 'Not reversible in this state'],
          ]}
        />
        <p className="text-caption text-foreground-muted">{KIND[d.kind].effect}</p>
        {record.actions.includes('submit') && clean !== true && (
          <Notice tone="warning">Submit is withheld until every attached document has passed the scan.</Notice>
        )}
      </RecordHeader>
      {invoice.data && (
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Invoice liability</h2>
          <Facts
            items={[
              ['Invoice net', <Money key="n" value={invoice.data.amounts?.net} />],
              ['Invoice open now', <Money key="o" value={invoice.data.amounts?.open} strong />],
              ['Retention', <Money key="r" value={invoice.data.data.retention} />],
              ['Retention release date', localDate(invoice.data.data.retention_due)],
              ['Withholding', <Money key="w" value={invoice.data.data.withholding} />],
            ]}
          />
          <p className="mt-1 text-caption text-foreground-muted">The open amount already reflects this note once it is posted.</p>
        </Card>
      )}
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Evidence</h2>
        <EvidenceList ids={d.documents} />
      </Card>
      <ExceptionPanel sourceId={record.id} onChanged={onChanged} />
      <AuditTrail subjectId={record.id} />
    </div>
  )
}

const blankAdjustment = (on: string, kind: Adjustment['kind']): Adjustment => ({
  kind,
  invoice: { kind: 'invoice', id: '', version: 1 },
  external_ref: '',
  on,
  amount: '',
  reason: '',
  documents: [],
})

/**
 * P19 editor: type, invoice (posted, same supplier), optional invoice line and supplier return, the supplier's document number,
 * date, amount, reason and clean evidence. The preview shows the invoice's open amount before and the server's figures after.
 */
function AdjustmentEditor({
  record,
  preset,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'adjustment'>
  preset?: { kind: Adjustment['kind']; invoiceId: string; returnId: string }
  onSaved: (r: RecordOf<'adjustment'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const init = record ? record.data : blankAdjustment(today(ctx?.timezone), preset?.kind ?? 'credit')
  const [invoiceId, setInvoiceId] = useState(record?.data.invoice.id ?? preset?.invoiceId ?? '')
  const invoice = useRecord('invoice', invoiceId || undefined)
  const draft = useDraft('adjustment', init, record ? { id: record.id, version: record.version } : null)
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Adjustment>) => draft.setData((x) => ({ ...x, ...patch }))
  const item = useOptionLabel('item')
  const ret = useRecord('return', !record && preset?.returnId && !d.return_ref ? preset.returnId : undefined)
  const inv = invoice.data
  const retData = ret.status === 'ready' ? ret.data : undefined
  // A deep link from a return awaiting credit fills the return once; the chosen invoice is referenced at its current version.
  useEffect(() => {
    if (retData && !d.return_ref && preset?.returnId === retData.id)
      set({ return_ref: { kind: 'return', id: retData.id, version: retData.version } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retData?.id])
  useEffect(() => {
    if (inv && (d.invoice.id !== inv.id || d.invoice.version !== inv.version)) set({ invoice: { kind: 'invoice', id: inv.id, version: inv.version } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inv?.id, inv?.version])
  const clean = useAllClean(d.documents)
  const gate = !d.invoice.id
    ? 'Choose the invoice this note corrects.'
    : d.documents.length === 0
      ? 'Attach the supplier document.'
      : clean === null
        ? 'Waiting for the evidence scan to finish.'
        : clean === false
          ? 'Every document must pass the scan.'
          : null
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Note</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Type" required error={f.kind}>
            <NamedSelect
              label="Type"
              options={(Object.keys(KIND) as Adjustment['kind'][]).map((k) => ({ id: k, label: KIND[k].word }))}
              value={d.kind}
              onChange={(v) => set({ kind: v as Adjustment['kind'], return_ref: v === 'credit' ? d.return_ref : undefined })}
            />
          </FormField>
          <DocPicker
            kind="invoice"
            statuses={BILLED}
            value={invoiceId}
            onChange={(id) => {
              setInvoiceId(id)
              set({ invoice_line: undefined, return_ref: undefined })
            }}
            label="Invoice"
            required
            error={f['invoice'] ?? f['invoice.id']}
          />
          {inv && (
            <FormField label="Invoice line (optional)" error={f.invoice_line}>
              <NamedSelect
                label="Invoice line"
                options={inv.data.lines.map((l, i) => ({ id: l.key, label: `Line ${i + 1} · ${item(l.item_id)}` }))}
                placeholder="Whole invoice"
                value={d.invoice_line?.line_key ?? ''}
                onChange={(k) => set({ invoice_line: k ? { kind: 'invoice', id: inv.id, version: inv.version, line_key: k } : undefined })}
              />
            </FormField>
          )}
          {d.kind === 'credit' && inv && (
            <DocPicker
              kind="return"
              statuses={['posted']}
              vendorId={inv.data.vendor_id}
              value={d.return_ref?.id ?? ''}
              onChange={(id, s) => set({ return_ref: id && s ? { kind: 'return', id, version: s.version } : undefined })}
              label="Supplier return this credits (optional)"
              placeholder="None"
              error={f.return_ref}
            />
          )}
          <FormField label="Supplier document number" required error={f.external_ref}>
            <Input value={d.external_ref} maxLength={500} onChange={(e) => set({ external_ref: e.target.value })} />
          </FormField>
          <FormField label="Date" required error={f.on}>
            <Input type="date" value={d.on} min={ctx?.locked_through ?? undefined} onChange={(e) => set({ on: e.target.value })} />
          </FormField>
          <FormField label="Amount (₹)" required error={f.amount}>
            <DecimalInput places={2} value={d.amount} onChange={(v) => set({ amount: v })} label="Amount" />
          </FormField>
        </div>
        <p className="mt-2 text-caption text-foreground-muted">{KIND[d.kind].effect} Amounts are entered positive; the type sets the direction.</p>
        <div className="mt-3">
          <FormField label="Reason" required error={f.reason}>
            <Textarea maxLength={1000} value={d.reason} onChange={(e) => set({ reason: e.target.value })} />
          </FormField>
        </div>
        <div className="mt-3">
          <FormField label="Supplier document and evidence" required error={f.documents}>
            <EvidenceUpload purpose="invoice" value={d.documents} onChange={(ids) => set({ documents: ids })} />
          </FormField>
        </div>
      </Card>
      {inv && (
        <Card>
          <h2 className="mb-2 text-subheading font-semibold">Net liability before and after</h2>
          <Facts
            items={[
              ['Invoice open before', <Money key="b" value={inv.amounts?.open} />],
              [
                'After this note (server preview)',
                draft.preview?.amounts ? <Money key="a" value={draft.preview.amounts.open} strong /> : 'Preview to see',
              ],
              d.kind === 'retention_release' ? ['Retention on the invoice', <Money key="r" value={inv.data.retention} />] : null,
              d.kind === 'retention_release' ? ['Release date', localDate(inv.data.retention_due)] : null,
              d.kind === 'withholding_remittance' ? ['Withheld on the invoice', <Money key="w" value={inv.data.withholding} />] : null,
              d.kind === 'withholding_remittance' ? ['Withholding code', inv.data.withholding_code ?? '—'] : null,
            ]}
          />
          {d.kind === 'retention_release' && inv.data.retention_due && inv.data.retention_due > today(ctx?.timezone) && (
            <Notice tone="warning">The retention release date ({localDate(inv.data.retention_due)}) has not arrived yet.</Notice>
          )}
        </Card>
      )}
      {gate ? (
        <Notice tone="warning">{gate}</Notice>
      ) : (
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('adjustment'))} onReload={onReload} onSaved={(r) => onSaved(r)} />
      )}
      {onCancel && (
        <div>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      )}
    </div>
  )
}

/** Every adjustment record the person can see (bounded); `complete` is false when the list stopped early or a record failed. */
function useAdjustmentRecords() {
  const { projectId, can } = useAccess()
  return useP5Query(
    `pay-adj-all:${projectId}`,
    async () => {
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'adjustment', cursor, limit: 100 }), 500)
      const recs = await Promise.all(list.items.filter((s) => !DEAD.has(s.status)).map((s) => docs.get('adjustment', projectId, s.id).catch(() => null)))
      return { items: recs.filter((r): r is RecordOf<'adjustment'> => r !== null), complete: list.complete && recs.every(Boolean) }
    },
    can(viewPermission('adjustment')),
  )
}

/**
 * Posted supplier returns resolved by credit, with the credit notes that reference them. A return with no live credit note is
 * awaiting credit; the payable is never reduced twice.
 */
function ReturnsAwaitingCredit() {
  const { projectId, can } = useAccess()
  const vendor = useOptionLabel('vendor')
  const adj = useAdjustmentRecords()
  const q = useP5Query(
    `pay-ret-credit:${projectId}`,
    async () => {
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'return', status: 'posted', cursor, limit: 100 }), 300)
      const recs = await Promise.all(list.items.map((s) => docs.get('return', projectId, s.id).catch(() => null)))
      return {
        items: recs.filter((r): r is RecordOf<'return'> => r !== null && r.data.resolution === 'credit'),
        complete: list.complete && recs.every(Boolean),
      }
    },
    can(viewPermission('return')),
  )
  if (!can(viewPermission('return'))) return <Notice>Your role cannot read supplier returns.</Notice>
  return (
    <Card padded={false}>
      <Boundary state={q} what="Returns awaiting credit" isEmpty={(d) => d.items.length === 0} emptyTitle="No posted returns resolved by credit">
        {(d) => {
          const notes = adj.data?.items ?? []
          const rows = d.items.map((r) => ({ r, notes: notes.filter((n) => n.data.kind === 'credit' && n.data.return_ref?.id === r.id) }))
          return (
            <>
              {(!d.complete || (adj.data && !adj.data.complete)) && (
                <div className="px-4 pt-3">
                  <Notice tone="warning">Some returns or notes could not be read; this view may be incomplete.</Notice>
                </div>
              )}
              <DataTable
                embedded
                rowKey={(x) => x.r.id}
                rows={rows}
                columns={[
                  { id: 'r', header: 'Return', render: (x) => <Link className="text-brand hover:underline" to={docPath('return', x.r.id)}>{x.r.reference}</Link> },
                  { id: 'v', header: 'Supplier', render: (x) => vendor(x.r.data.vendor_id) },
                  { id: 'd', header: 'Returned', render: (x) => localDate(x.r.data.on) },
                  {
                    id: 's',
                    header: 'Credit',
                    render: (x) =>
                      adj.status !== 'ready' ? (
                        '…'
                      ) : x.notes.some((n) => n.status === 'posted') ? (
                        <Badge tone="success">Credited</Badge>
                      ) : x.notes.length > 0 ? (
                        <Badge tone="info">Credit note in progress</Badge>
                      ) : (
                        <Badge tone="warning">Awaiting credit</Badge>
                      ),
                  },
                  {
                    id: 'a',
                    header: 'Next',
                    render: (x) => {
                      if (x.notes.length > 0)
                        return (
                          <span className="flex flex-col">
                            {x.notes.map((n) => (
                              <Link key={n.id} className="text-brand hover:underline" to={docPath('adjustment', n.id)}>
                                {n.reference}
                              </Link>
                            ))}
                          </span>
                        )
                      const inv = x.r.data.lines.find((l) => l.invoice_line)?.invoice_line?.id
                      return can(editPermission('adjustment')) ? (
                        <Link
                          className="text-brand hover:underline"
                          to={`${screen('P19').path}/new?kind=credit&return=${x.r.id}${inv ? `&invoice=${inv}` : ''}`}
                        >
                          Record credit note
                        </Link>
                      ) : (
                        '—'
                      )
                    },
                  },
                ]}
              />
            </>
          )
        }}
      </Boundary>
    </Card>
  )
}

/**
 * Retained or withheld liabilities per posted invoice, apart from the ordinary payable: the amount, its release date or code,
 * what posted releases or remittances cover, and the remainder (estimate). Remittance is evidence; cash is actual only when
 * the bank clears it.
 */
function LiabilityTrack({ which }: { which: 'retention' | 'withholding' }) {
  const { projectId, can, ctx } = useAccess()
  const vendor = useOptionLabel('vendor')
  const adj = useAdjustmentRecords()
  const now = today(ctx?.timezone)
  const q = useP5Query(
    `pay-inv-billed:${projectId}`,
    async () => {
      let complete = true
      const lists = await Promise.all(
        BILLED.map((status) => allPages((cursor) => docs.list(projectId, { kind: 'invoice', status, cursor, limit: 100 }), 300)),
      )
      complete = lists.every((l) => l.complete)
      const recs = await Promise.all(lists.flatMap((l) => l.items).map((s) => docs.get('invoice', projectId, s.id).catch(() => ((complete = false), null))))
      return { items: recs.filter((r): r is RecordOf<'invoice'> => r !== null), complete }
    },
    can(viewPermission('invoice')),
  )
  const kind: Adjustment['kind'] = which === 'retention' ? 'retention_release' : 'withholding_remittance'
  if (!can(viewPermission('invoice'))) return <Notice>Your role cannot read supplier invoices.</Notice>
  return (
    <Card padded={false}>
      <div className="px-4 pt-3">
        <p className="text-caption text-foreground-muted">
          {which === 'retention'
            ? 'Retention is held back from each invoice until its release date; a release makes it payable without another expense.'
            : 'Withholding is a separate liability; a remittance records the evidence and is actual only once the bank clears it.'}
        </p>
      </div>
      <Boundary
        state={q}
        what={which === 'retention' ? 'Retention' : 'Withholding'}
        isEmpty={(d) => d.items.every((r) => !isPositive(which === 'retention' ? r.data.retention : r.data.withholding))}
        emptyTitle={which === 'retention' ? 'No posted invoice holds retention' : 'No posted invoice has withholding'}
      >
        {(d) => {
          const rows = d.items
            .filter((r) => isPositive(which === 'retention' ? r.data.retention : r.data.withholding))
            .map((r) => {
              const done = (adj.data?.items ?? []).filter((n) => n.data.kind === kind && n.data.invoice.id === r.id)
              const posted = sumMoney(done.filter((n) => n.status === 'posted').map((n) => n.data.amount))
              const held = which === 'retention' ? r.data.retention : r.data.withholding
              return { r, done, posted, held, left: posted === null ? null : subMoney(held, posted) }
            })
            .sort((a, b) => (a.r.data.retention_due ?? '9999').localeCompare(b.r.data.retention_due ?? '9999'))
          return (
            <>
              {(!d.complete || (adj.data && !adj.data.complete)) && (
                <div className="px-4 pt-3">
                  <Notice tone="warning">Some invoices or notes could not be read; this view may be incomplete.</Notice>
                </div>
              )}
              <DataTable
                embedded
                rowKey={(x) => x.r.id}
                rows={rows}
                columns={[
                  { id: 'i', header: 'Invoice', render: (x) => <Link className="text-brand hover:underline" to={docPath('invoice', x.r.id)}>{x.r.reference}</Link> },
                  { id: 'v', header: 'Supplier', render: (x) => vendor(x.r.data.vendor_id) },
                  { id: 'h', header: which === 'retention' ? 'Retained' : 'Withheld', render: (x) => <Money value={x.held} /> },
                  which === 'retention'
                    ? {
                        id: 'due',
                        header: 'Release date',
                        render: (x) => (
                          <span className="flex items-center gap-2">
                            {localDate(x.r.data.retention_due)}
                            {x.r.data.retention_due && x.r.data.retention_due <= now && isPositive(x.left) && <Badge tone="warning">Due for release</Badge>}
                          </span>
                        ),
                      }
                    : { id: 'code', header: 'Code', render: (x) => x.r.data.withholding_code ?? '—' },
                  { id: 'p', header: which === 'retention' ? 'Released (posted)' : 'Remitted (posted)', render: (x) => <Money value={x.posted} /> },
                  {
                    id: 'l',
                    header: 'Remaining',
                    render: (x) => (
                      <Estimate>
                        <Money value={x.left} />
                      </Estimate>
                    ),
                  },
                  {
                    id: 'n',
                    header: 'Notes',
                    render: (x) => (
                      <span className="flex flex-col">
                        {x.done.map((n) => (
                          <Link key={n.id} className="text-brand hover:underline" to={docPath('adjustment', n.id)}>
                            {n.reference} ({n.status})
                          </Link>
                        ))}
                        {can(editPermission('adjustment')) && isPositive(x.left) && (
                          <Link className="text-brand hover:underline" to={`${screen('P19').path}/new?kind=${kind}&invoice=${x.r.id}`}>
                            {which === 'retention' ? 'Record release' : 'Record remittance'}
                          </Link>
                        )}
                      </span>
                    ),
                  },
                ]}
              />
            </>
          )
        }}
      </Boundary>
    </Card>
  )
}
