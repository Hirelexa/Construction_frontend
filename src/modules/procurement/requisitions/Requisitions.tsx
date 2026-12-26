import { useState } from 'react'
import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, Segmented, Textarea } from '@shared/components'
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
  OptionSelect,
  qty,
  RecordHeader,
  Register,
  docPath,
  screen,
  sumMoney,
  today,
  useAccess,
  useDraft,
  useOptionLabel,
  useRecord,
  viewPermission,
  Workspace,
  type Status,
} from '../core'
import { DecimalInput, EDITABLE, Facts, RecordRoute, unitRate, useCanPrepare } from '../setup/kit'
import { Inbound, LineStock } from './parts'

type Req = rc5.Rc5Requisition
type Need = rc5.Rc5Need
type Dim = rc5.Rc5Dim
type ReqRecord = rc5.Rc5RequisitionRecord

export const REQ_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'partial', 'fulfilled', 'closed', 'cancelled']
const P05 = screen('P05').path

/** P05 Purchase requisitions. */
export function RequisitionsPage() {
  return (
    <Routes>
      <Route index element={<RequisitionHome />} />
      <Route path="new" element={<NewRequisition />} />
      <Route path=":id" element={<RecordRoute screenId="P05" kind="requisition" render={(id) => <RequisitionDetail id={id} />} />} />
    </Routes>
  )
}

function RequisitionHome() {
  const nav = useNavigate()
  const prepare = useCanPrepare('requisition')
  return (
    <Workspace
      id="P05"
      actions={
        prepare ? (
          <Button variant="primary" onClick={() => nav(`${P05}/new`)}>
            New requisition
          </Button>
        ) : undefined
      }
    >
      <Register kind="requisition" statuses={REQ_STATUSES} filters={['status', 'search', 'dates', 'item', 'store']} />
    </Workspace>
  )
}

const blankDim = (): Dim => ({
  department_id: '',
  cost_code_id: '',
  cost_center_id: '',
  budget_plan_id: '',
  budget_line_key: '',
  budget_month: '',
})
export const blankNeed = (): Need => ({
  key: newLineKey(),
  item_id: '',
  quantity: '',
  estimated_rate: '',
  needed_on: '',
  dimensions: blankDim(),
  specification: '',
})

function NewRequisition() {
  const nav = useNavigate()
  const { ctx } = useAccess()
  const initial: Req = { requested_on: today(ctx?.timezone), priority: 'normal', justification: '', lines: [blankNeed()], documents: [] }
  return (
    <Workspace id="P05" record="New requisition">
      <Card>
        <RequisitionEditor initial={initial} onSaved={(r) => nav(docPath('requisition', r.id))} onCancel={() => nav(P05)} />
      </Card>
    </Workspace>
  )
}

export function RequisitionEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Req
  existing?: ReqRecord
  onSaved: (r: ReqRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('requisition', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('requisition')
  const d = draft.data
  const e = draft.fields
  const set = (patch: Partial<Req>) => draft.setData((x) => ({ ...x, ...patch }))
  const setLine = (key: string, patch: Partial<Need>) =>
    draft.setData((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }))
  const removeLine = (key: string) => draft.setData((x) => ({ ...x, lines: x.lines.filter((l) => l.key !== key) }))
  const estimates = d.lines.map((l) => lineEstimate(l.quantity, l.estimated_rate))
  const total = sumMoney(estimates)
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Requested on" required error={e.requested_on}>
          <Input type="date" value={d.requested_on} onChange={(ev) => set({ requested_on: ev.target.value })} />
        </FormField>
        <div className="flex flex-col gap-[6px]">
          <span className="text-label font-medium text-foreground-body">Priority *</span>
          <Segmented
            label="Priority"
            options={[
              { id: 'normal', label: 'Normal' },
              { id: 'urgent', label: 'Urgent' },
            ]}
            value={d.priority}
            onChange={(p) => set({ priority: p })}
          />
        </div>
      </div>
      <FormField label="Justification" required error={e.justification}>
        <Textarea maxLength={1000} value={d.justification} onChange={(ev) => set({ justification: ev.target.value })} />
      </FormField>
      <section className="flex flex-col gap-3" aria-label="Lines">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-subheading font-semibold">Lines ({d.lines.length})</h3>
          <Button size="sm" onClick={() => set({ lines: [...d.lines, blankNeed()] })}>
            Add line
          </Button>
        </div>
        {e.lines && <p className="text-caption text-danger">{e.lines}</p>}
        {d.lines.map((l, i) => (
          <NeedEditor
            key={l.key}
            n={i + 1}
            line={l}
            errors={e}
            path={`lines.${i}`}
            impact={draft.preview?.impact.find((x) => x.line_key === l.key)}
            onChange={(p) => setLine(l.key, p)}
            onRemove={d.lines.length > 1 ? () => removeLine(l.key) : undefined}
          />
        ))}
        <p className="text-body">
          Estimated total (guidance only; the server preview is authoritative): <Money value={total} strong />
        </p>
      </section>
      <div className="flex flex-col gap-1">
        <span className="text-label font-medium">Supporting files</span>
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

function NeedEditor({
  n,
  line,
  errors,
  path,
  impact,
  onChange,
  onRemove,
}: {
  n: number
  line: Need
  errors: Record<string, string>
  path: string
  impact?: rc5.Rc5Impact
  onChange: (p: Partial<Need>) => void
  onRemove?: () => void
}) {
  const f = (k: string) => errors[`${path}.${k}`]
  const dim = line.dimensions
  const setDim = (p: Partial<Dim>) => onChange({ dimensions: { ...dim, ...p } })
  const est = lineEstimate(line.quantity, line.estimated_rate)
  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line p-4">
      <legend className="px-1 text-label font-semibold">Line {n}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Item or service" required error={f('item_id')}>
          <OptionSelect kind="item" value={line.item_id} onChange={(v) => onChange({ item_id: v })} />
        </FormField>
        <FormField label="Quantity (base unit)" required error={f('quantity')}>
          <DecimalInput places={3} value={line.quantity} onChange={(v) => onChange({ quantity: v })} />
        </FormField>
        <FormField label="Estimated unit rate (INR)" required error={f('estimated_rate')}>
          <DecimalInput places={4} value={line.estimated_rate} onChange={(v) => onChange({ estimated_rate: v })} />
        </FormField>
        <FormField label="Needed on" required error={f('needed_on')}>
          <Input type="date" value={line.needed_on} onChange={(ev) => onChange({ needed_on: ev.target.value })} />
        </FormField>
        <FormField label="Site store" error={f('store_id')}>
          <OptionSelect kind="store" value={line.store_id ?? ''} placeholder="No store (service or direct to site)" onChange={(v) => onChange({ store_id: v || undefined })} />
        </FormField>
      </div>
      <FormField label="Specification" required error={f('specification')}>
        <Textarea maxLength={500} value={line.specification} onChange={(ev) => onChange({ specification: ev.target.value })} />
      </FormField>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Department" required error={f('dimensions.department_id')}>
          <OptionSelect kind="department" value={dim.department_id} onChange={(v) => setDim({ department_id: v })} />
        </FormField>
        <FormField label="Cost code" required error={f('dimensions.cost_code_id')}>
          <OptionSelect kind="cost_code" value={dim.cost_code_id} onChange={(v) => setDim({ cost_code_id: v })} />
        </FormField>
        <FormField label="Cost centre" required error={f('dimensions.cost_center_id')}>
          <OptionSelect kind="cost_center" value={dim.cost_center_id} onChange={(v) => setDim({ cost_center_id: v })} />
        </FormField>
        <FormField label="Budget plan" required error={f('dimensions.budget_plan_id')}>
          <OptionSelect kind="budget_plan" value={dim.budget_plan_id} onChange={(v) => setDim({ budget_plan_id: v, budget_line_key: '' })} />
        </FormField>
        <FormField label="Budget line" required error={f('dimensions.budget_line_key')}>
          <OptionSelect
            kind="budget_line"
            parentId={dim.budget_plan_id || undefined}
            disabled={!dim.budget_plan_id}
            value={dim.budget_line_key}
            placeholder={dim.budget_plan_id ? 'Choose…' : 'Choose a budget plan first'}
            onChange={(v) => setDim({ budget_line_key: v })}
          />
        </FormField>
        <FormField label="Budget month" required error={f('dimensions.budget_month')}>
          <Input type="month" value={dim.budget_month} onChange={(ev) => setDim({ budget_month: ev.target.value })} />
        </FormField>
        <FormField label="WBS element" error={f('dimensions.wbs_id')}>
          <OptionSelect kind="wbs" value={dim.wbs_id ?? ''} placeholder="Not mapped" onChange={(v) => setDim({ wbs_id: v || undefined })} />
        </FormField>
        <FormField label="BOQ line" error={f('dimensions.boq_line_id')}>
          <OptionSelect kind="boq_line" value={dim.boq_line_id ?? ''} placeholder="Not mapped" onChange={(v) => setDim({ boq_line_id: v || undefined })} />
        </FormField>
      </div>
      <dl className="grid gap-3 rounded-control bg-canvas px-3 py-2 text-caption sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-foreground-muted">Estimate (guidance)</dt>
          <dd>
            <Money value={est} />
          </dd>
        </div>
        <div>
          <dt className="text-foreground-muted">Stock</dt>
          <dd>
            <LineStock itemId={line.item_id} storeId={line.store_id} />
          </dd>
        </div>
        <div>
          <dt className="text-foreground-muted">Inbound orders</dt>
          <dd>
            <Inbound itemId={line.item_id} />
          </dd>
        </div>
        <div>
          <dt className="text-foreground-muted">Budget authority (from preview)</dt>
          <dd>
            {impact ? (
              <span>
                Available <Money value={impact.budget_available} /> → after <Money value={impact.resulting_available} strong />
              </span>
            ) : (
              <span className="text-foreground-muted">Preview to see</span>
            )}
          </dd>
        </div>
      </dl>
      {onRemove && (
        <Button size="sm" variant="danger" className="self-start" onClick={onRemove}>
          Remove line {n}
        </Button>
      )}
    </fieldset>
  )
}

/** The lines of a requisition, read-only, with stock and inbound beside each. */
export function NeedTable({ lines }: { lines: readonly Need[] }) {
  const item = useOptionLabel('item')
  const store = useOptionLabel('store')
  const dept = useOptionLabel('department')
  const line = useOptionLabel('budget_line')
  return (
    <>
      <div className="hidden md:block">
        <DataTable
          embedded
          rowKey={(l) => l.key}
          rows={lines}
          columns={[
            { id: 'i', header: 'Item', render: (l) => item(l.item_id) },
            { id: 's', header: 'Specification', render: (l) => l.specification },
            { id: 'q', header: 'Quantity', render: (l) => qty(l.quantity) },
            { id: 'r', header: 'Est. rate', render: (l) => unitRate(l.estimated_rate) },
            { id: 'e', header: 'Estimate', render: (l) => <Money value={lineEstimate(l.quantity, l.estimated_rate)} /> },
            { id: 'n', header: 'Needed on', render: (l) => localDate(l.needed_on) },
            { id: 'st', header: 'Store', render: (l) => (l.store_id ? store(l.store_id) : '—') },
            { id: 'd', header: 'Department', render: (l) => dept(l.dimensions.department_id) },
            { id: 'b', header: 'Budget line', render: (l) => `${line(l.dimensions.budget_line_key)} · ${l.dimensions.budget_month}` },
            { id: 'w', header: 'WBS / BOQ', render: (l) => (l.dimensions.wbs_id || l.dimensions.boq_line_id ? 'Mapped' : '—') },
            { id: 'k', header: 'Stock', render: (l) => <LineStock itemId={l.item_id} storeId={l.store_id} /> },
            { id: 'o', header: 'Inbound', render: (l) => <Inbound itemId={l.item_id} /> },
          ]}
        />
      </div>
      <ul className="flex flex-col divide-y divide-line md:hidden">
        {lines.map((l) => (
          <li key={l.key} className="flex flex-col gap-1 py-3 text-caption">
            <span className="text-body font-medium">{item(l.item_id)}</span>
            <span>{l.specification}</span>
            <span>
              {qty(l.quantity)} by {localDate(l.needed_on)} · estimate <Money value={lineEstimate(l.quantity, l.estimated_rate)} />
            </span>
            <span className="text-foreground-muted">
              {dept(l.dimensions.department_id)} · {line(l.dimensions.budget_line_key)} · {l.dimensions.budget_month}
            </span>
            <LineStock itemId={l.item_id} storeId={l.store_id} />
          </li>
        ))}
      </ul>
    </>
  )
}

/** P05 requisition detail: lines, files, fulfilment and history. Reusable by the approvals screen. */
export function RequisitionDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const { can } = useAccess()
  const q = useRecord('requisition', id)
  const prepare = useCanPrepare('requisition')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The requisition">
        {(r) => (
          <>
            <RecordHeader kind="requisition" record={r} actions={<ActionBar kind="requisition" record={r} onDone={done} />}>
              <div className="flex flex-wrap items-center gap-2">
                {r.data.priority === 'urgent' && <Badge tone="danger">Urgent</Badge>}
                {prepare && EDITABLE.has(r.status) && !editing && (
                  <Button size="sm" onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {r.status === 'submitted' && (
                  <Link className="text-caption text-brand hover:underline" to={`${screen('P06').path}/${r.id}`}>
                    Open budget review
                  </Link>
                )}
              </div>
              {editing ? (
                <RequisitionEditor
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
                      ['Requested on', localDate(r.data.requested_on)],
                      ['Priority', r.data.priority === 'urgent' ? 'Urgent' : 'Normal'],
                      ['Justification', r.data.justification],
                      ['Estimated total (guidance)', <Money key="t" value={sumMoney(r.data.lines.map((l) => lineEstimate(l.quantity, l.estimated_rate)))} />],
                    ]}
                  />
                  <NeedTable lines={r.data.lines} />
                  <div>
                    <h3 className="mb-1 text-label font-semibold">Files</h3>
                    <EvidenceList ids={r.data.documents} />
                  </div>
                </>
              )}
            </RecordHeader>
            {can(viewPermission('rfq')) && (
              <Register kind="rfq" prefix="rfq." fixed={{ source_id: r.id }} filters={[]} title={<h2 className="text-subheading font-semibold">Requests for quotation from this requisition</h2>} empty={{ title: 'Not sourced yet' }} />
            )}
            {can(viewPermission('order')) && (
              <Register kind="order" prefix="po." fixed={{ source_id: r.id }} filters={[]} title={<h2 className="text-subheading font-semibold">Orders fulfilling it</h2>} empty={{ title: 'No orders yet' }} />
            )}
            <AuditTrail subjectId={r.id} />
          </>
        )}
      </Boundary>
    </div>
  )
}

