import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, Tabs, Textarea } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  allPages,
  AuditTrail,
  Boundary,
  compareDecimal,
  docPath,
  DraftFooter,
  editPermission,
  EvidenceList,
  EvidenceUpload,
  localDate,
  Money,
  payables,
  RecordHeader,
  Register,
  screen,
  subMoney,
  today,
  useAccess,
  useAllClean,
  useDraft,
  useHere,
  useListFilters,
  useOptionLabel,
  useP5Query,
  useRecord,
  Workspace,
  type RecordOf,
  type Status,
} from '../core'
import { DecimalInput, Facts } from '../setup/kit'
import { DocPicker, Estimate, isMoney, isPositive, linkButton, Notice, RefLink } from './parts'
import { TraceTable } from './trace'

type Advance = rc5.Rc5Advance
const ADV_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'scheduled', 'recorded', 'partial', 'cleared', 'cancelled']
const EDITABLE = new Set<Status>(['draft', 'returned'])
const NOT_SPEND =
  'An advance is an early portion of the order’s payment schedule, not a second expenditure: the order already holds the commitment, and invoices later offset only the cleared, unused part.'

/** P20 Supplier advances: register and open balances (`index`), request (`new`, `?order=`) and one advance (`:id`). */
export function AdvancesPage() {
  return (
    <Routes>
      <Route index element={<AdvanceHome />} />
      <Route path="new" element={<NewAdvance />} />
      <Route path=":id" element={<AdvanceRoute />} />
    </Routes>
  )
}

function AdvanceHome() {
  const { can } = useAccess()
  const f = useListFilters('v.')
  const tab = f.get('tab') || 'register'
  const vendor = useOptionLabel('vendor')
  return (
    <Workspace
      id="P20"
      actions={
        can(editPermission('advance')) && (
          <Link className={linkButton} to="new">
            Request advance
          </Link>
        )
      }
    >
      <Notice>{NOT_SPEND}</Notice>
      <Tabs
        label="Advance views"
        variant="line"
        active={tab}
        onChange={(t) => f.set('tab', t === 'register' ? '' : t)}
        items={[
          { id: 'register', label: 'Advances' },
          { id: 'open', label: 'Open balances' },
        ]}
      />
      {tab === 'register' ? (
        <Register
          kind="advance"
          statuses={ADV_STATUSES}
          filters={['status', 'search', 'dates', 'vendor', 'source']}
          columns={[{ id: 'vendor', header: 'Supplier', render: (s) => vendor(s.vendor_id) }]}
          empty={{ title: 'No advances match', hint: 'An advance is requested against an advance term in an approved order’s schedule.' }}
        />
      ) : (
        <OpenAdvances />
      )}
    </Workspace>
  )
}

/** Advance open items (rc5ListPayables, every page): paid, pending bank, cleared and overdue, apart. */
function OpenAdvances() {
  const { projectId, can, ctx } = useAccess()
  const vendor = useOptionLabel('vendor')
  const here = useHere()
  const asOf = today(ctx?.timezone)
  const q = useP5Query(
    `pay-adv-open:${projectId}:${asOf}`,
    () => allPages((cursor) => payables.openItems(projectId, { as_of: asOf, cursor, limit: 100 })),
    can('procurement_ap:view'),
  )
  if (!can('procurement_ap:view')) return <Notice>Your role cannot read payable balances.</Notice>
  return (
    <Card padded={false}>
      <Boundary state={q} what="Open advances" isEmpty={(d) => !d.items.some((i) => i.source.kind === 'advance')} emptyTitle="No open advance balances">
        {(d) => (
          <>
            {!d.complete && (
              <div className="px-4 pt-3">
                <Notice tone="warning">The list stopped before the end; some advances are not shown.</Notice>
              </div>
            )}
            <DataTable
              embedded
              rowKey={(i) => `${i.source.id}:${i.source.line_key ?? ''}`}
              rows={d.items.filter((i) => i.source.kind === 'advance')}
              columns={[
                { id: 's', header: 'Advance', render: (i) => <RefLink r={i.source} from={here} /> },
                { id: 'v', header: 'Supplier', render: (i) => vendor(i.vendor_id) },
                {
                  id: 'd',
                  header: 'Due',
                  render: (i) => (
                    <span className="flex items-center gap-2">
                      {localDate(i.due_on)}
                      {i.bucket !== 'current' && <Badge tone="danger">Overdue</Badge>}
                    </span>
                  ),
                },
                { id: 'g', header: 'Approved', render: (i) => <Money value={i.gross} /> },
                { id: 'r', header: 'Reserved', render: (i) => <Money value={i.reserved} /> },
                { id: 'p', header: 'Recorded, pending bank', render: (i) => <Money value={i.recorded} /> },
                { id: 'c', header: 'Cleared', render: (i) => <Money value={i.cleared} /> },
                { id: 'o', header: 'Outstanding', render: (i) => <Money value={i.outstanding} strong /> },
              ]}
            />
          </>
        )}
      </Boundary>
    </Card>
  )
}

function NewAdvance() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  return (
    <Workspace id="P20" record="New supplier advance">
      <AdvanceEditor
        orderId={params.get('order') ?? ''}
        onSaved={(r) => navigate(docPath('advance', r.id, screen('P20').path))}
        onCancel={() => navigate(screen('P20').path)}
      />
    </Workspace>
  )
}

function AdvanceRoute() {
  const { id = '' } = useParams()
  const rec = useRecord('advance', id)
  const r = rec.data
  return (
    <Workspace id="P20" record={r?.reference ?? 'Supplier advance'} chips={[r && `Version ${r.version}`, r && `Due ${localDate(r.data.due_on)}`]}>
      <AdvanceDetail id={id} />
    </Workspace>
  )
}

/** One supplier advance (P20; embedded by P27): its order term and cap, then approved, paid, applied and recoverable balances. */
export function AdvanceDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const rec = useRecord('advance', id)
  return (
    <Boundary state={rec} what="The supplier advance">
      {(r) => (
        <AdvanceView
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

const termOf = (o: RecordOf<'order'> | undefined, key: string) => o?.data.schedule.find((t) => t.key === key)

function AdvanceView({ record, onChanged, onReload }: { record: RecordOf<'advance'>; onChanged: () => void; onReload: () => void }) {
  const { can, ctx } = useAccess()
  const here = useHere()
  const [editing, setEditing] = useState(false)
  const d = record.data
  const order = useRecord('order', d.order.id)
  const clean = useAllClean(d.documents)
  if (editing)
    return (
      <AdvanceEditor
        record={record}
        onReload={onReload}
        onCancel={() => setEditing(false)}
        onSaved={() => {
          setEditing(false)
          onChanged()
        }}
      />
    )
  const term = termOf(order.data, d.term_key)
  const a = record.amounts
  const recoverable = a ? subMoney(a.cleared, a.advance_used) : null
  const now = today(ctx?.timezone)
  const unpaidOverdue = d.due_on < now && a !== null && compareDecimal(a.cleared, d.amount, 2) < 0 && !['draft', 'cancelled', 'rejected'].includes(record.status)
  const canEdit = EDITABLE.has(record.status) && can(editPermission('advance'))
  return (
    <div className="flex flex-col gap-4">
      <RecordHeader
        kind="advance"
        record={record}
        actions={
          <div className="flex flex-col items-end gap-2">
            <ActionBar kind="advance" record={record} onDone={onChanged} hide={clean === false ? ['submit'] : []} />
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
            ['Order', <RefLink key="o" r={d.order} from={here} label={order.data?.reference} />],
            ['Advance term', term ? `${localDate(term.due_on)} · scheduled cap ${''}` : 'Not readable'],
            ['Scheduled cap', <Money key="c" value={term?.amount} />],
            ['Requested', <Money key="r" value={d.amount} strong />],
            ['Due', localDate(d.due_on)],
            ['Reason', d.reason],
          ]}
        />
        <Notice>{NOT_SPEND}</Notice>
      </RecordHeader>
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Balances</h2>
        <Facts
          items={[
            ['Scheduled cap', <Money key="1" value={term?.amount} />],
            ['Approved', ['draft', 'submitted', 'returned', 'rejected', 'cancelled'].includes(record.status) ? 'Not approved' : <Money key="2" value={d.amount} />],
            ['Paid and cleared by the bank', <Money key="3" value={a?.cleared} />],
            ['Applied to invoices', <Money key="4" value={a?.advance_used} />],
            [
              'Recoverable (cleared, not yet applied)',
              <Estimate key="5">
                <Money value={recoverable} />
              </Estimate>,
            ],
            ['Open', <Money key="6" value={a?.open} />],
          ]}
        />
        {unpaidOverdue && <Notice tone="warning">Due on {localDate(d.due_on)} and not fully cleared by the bank yet.</Notice>}
        {isPositive(recoverable) && order.data && ['closed', 'cancelled'].includes(order.data.status) && (
          <Notice tone="danger">The order is {order.data.status} with an unapplied cleared advance: it is overdue for recovery from the supplier.</Notice>
        )}
        <p className="mt-2 text-caption text-foreground-muted">
          Only the cleared, unused portion can be offset on an invoice. Payment follows the normal proposal and bank workflow.
        </p>
        {record.status === 'approved' && can(editPermission('payment')) && (
          <Link className="mt-2 inline-block text-brand hover:underline" to={`${screen('P22').path}/new?vendor=${order.data?.data.vendor_id ?? ''}`}>
            Propose the payment
          </Link>
        )}
      </Card>
      <Card>
        <h2 className="mb-2 text-subheading font-semibold">Evidence</h2>
        <EvidenceList ids={d.documents} />
      </Card>
      <TraceTable sourceId={record.id} title="Payment and bank status" />
      <AuditTrail subjectId={record.id} />
    </div>
  )
}

/** P20 editor: an approved order, one of its advance terms (cap and due date), the amount, reason and evidence. */
function AdvanceEditor({
  record,
  orderId: presetOrder,
  onSaved,
  onCancel,
  onReload,
}: {
  record?: RecordOf<'advance'>
  orderId?: string
  onSaved: (r: RecordOf<'advance'>) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const { ctx, can } = useAccess()
  const [orderId, setOrderId] = useState(record?.data.order.id ?? presetOrder ?? '')
  const order = useRecord('order', orderId || undefined)
  const draft = useDraft(
    'advance',
    record?.data ?? ({ order: { kind: 'order', id: '', version: 1 }, term_key: '', amount: '', due_on: today(ctx?.timezone), reason: '', documents: [] } as Advance),
    record ? { id: record.id, version: record.version } : null,
  )
  const d = draft.data
  const f = draft.fields
  const set = (patch: Partial<Advance>) => draft.setData((x) => ({ ...x, ...patch }))
  const o = order.data
  const terms = (o?.data.schedule ?? []).filter((t) => t.kind === 'advance')
  const term = terms.find((t) => t.key === d.term_key)
  const over = term && isMoney(d.amount) && compareDecimal(d.amount, term.amount, 2) > 0
  const clean = useAllClean(d.documents)
  const pickTerm = (k: string) => {
    const t = terms.find((x) => x.key === k)
    if (!o) return
    set({ order: { kind: 'order', id: o.id, version: o.version }, term_key: k, ...(t ? { due_on: t.due_on, amount: d.amount || t.amount } : {}) })
  }
  const gate = !d.term_key
    ? 'Choose an advance term of the order.'
    : over
      ? 'The amount is more than the scheduled cap of this term.'
      : clean === false
        ? 'Every document must pass the scan.'
        : clean === null
          ? 'Waiting for the evidence scan to finish.'
          : null
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <h2 className="mb-3 text-subheading font-semibold">Advance</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <DocPicker
            kind="order"
            statuses={['approved', 'issued', 'partial']}
            value={orderId}
            onChange={(id) => {
              setOrderId(id)
              set({ term_key: '' })
            }}
            label="Purchase order"
            required
            error={f['order']}
          />
          {o && (
            <FormField label="Advance term" required error={f.term_key}>
              <NamedSelect
                label="Advance term"
                options={terms.map((t) => ({ id: t.key, label: `Due ${localDate(t.due_on)} · cap ₹${t.amount}` }))}
                placeholder={terms.length ? 'Choose…' : 'This order has no advance term'}
                value={d.term_key}
                disabled={terms.length === 0}
                onChange={pickTerm}
              />
            </FormField>
          )}
          <FormField label="Amount (₹)" required error={over ? 'More than the scheduled cap' : f.amount}>
            <DecimalInput places={2} value={d.amount} onChange={(v) => set({ amount: v })} label="Amount" />
          </FormField>
          <FormField label="Due on" required error={f.due_on}>
            <Input type="date" value={d.due_on} onChange={(e) => set({ due_on: e.target.value })} />
          </FormField>
        </div>
        {term && (
          <p className="mt-2 text-caption text-foreground-muted">
            Scheduled cap <Money value={term.amount} />, due {localDate(term.due_on)}. {NOT_SPEND}
          </p>
        )}
        <div className="mt-3">
          <FormField label="Reason" required error={f.reason}>
            <Textarea maxLength={1000} value={d.reason} onChange={(e) => set({ reason: e.target.value })} />
          </FormField>
        </div>
        <div className="mt-3">
          <FormField label="Supporting documents" error={f.documents}>
            <EvidenceUpload purpose="payment" value={d.documents} onChange={(ids) => set({ documents: ids })} />
          </FormField>
        </div>
      </Card>
      {gate ? (
        <Notice tone="warning">{gate}</Notice>
      ) : (
        <DraftFooter draft={draft} revising={Boolean(record)} canEdit={can(editPermission('advance'))} onReload={onReload} onSaved={(r) => onSaved(r)} />
      )}
      {onCancel && (
        <div>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
      )}
    </div>
  )
}
