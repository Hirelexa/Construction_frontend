import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input, Tabs } from '@shared/components'
import type { rc5 } from '@shared/api/planning'
import {
  ActionBar,
  AuditTrail,
  Boundary,
  docPath,
  DraftFooter,
  inr,
  localDate,
  RecordHeader,
  Register,
  screen,
  useAccess,
  useDraft,
  useOptionLabel,
  useRecord,
  Workspace,
  type Status,
} from '../core'
import { ReferenceRegister } from './References'
import {
  asPercent,
  DecimalInput,
  EDITABLE,
  Facts,
  FractionInput,
  IntInput,
  OptionChecklist,
  RecordRoute,
  Section,
  useCanPrepare,
  yesNo,
} from './kit'

type Policy = rc5.Rc5Policy
type PolicyRecord = rc5.Rc5PolicyRecord

const POLICY_STATUSES: readonly Status[] = ['draft', 'submitted', 'returned', 'rejected', 'approved', 'active', 'suspended', 'superseded', 'cancelled']

/** P02 Policies and approval setup: procurement policy versions and approved reference values. */
export function SetupPage() {
  return (
    <Routes>
      <Route index element={<SetupHome />} />
      <Route path="new" element={<NewPolicy />} />
      <Route path=":id" element={<RecordRoute screenId="P02" kind="policy" render={(id) => <PolicyDetail id={id} />} />} />
    </Routes>
  )
}

/** Procurement policy is not RC4 departmental budget authority; the two are configured and approved separately. */
function DistinctNote() {
  return (
    <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
      This is the project's purchasing policy: quotations, tolerances, inspection, exceptions, reminders and which approval workflows
      apply. Departmental budget authority (who may spend how much against which budget line) stays in RC4 FP&A and is not changed here.
    </p>
  )
}

const TABS = [
  { id: 'policy', label: 'Procurement policy' },
  { id: 'category', label: 'Categories' },
  { id: 'unit', label: 'Units' },
  { id: 'tax_code', label: 'Tax codes' },
] as const

function SetupHome() {
  const [params, setParams] = useSearchParams()
  const nav = useNavigate()
  const tab = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'policy') as (typeof TABS)[number]['id']
  const prepare = useCanPrepare('policy')
  return (
    <Workspace
      id="P02"
      actions={
        prepare && tab === 'policy' ? (
          <Button variant="primary" onClick={() => nav(`${screen('P02').path}/new`)}>
            New policy version
          </Button>
        ) : undefined
      }
    >
      <Tabs
        label="Setup sections"
        items={TABS}
        active={tab}
        onChange={(id) =>
          setParams(
            (p) => {
              const n = new URLSearchParams(p)
              n.set('tab', id)
              return n
            },
            { replace: true },
          )
        }
      />
      {tab === 'policy' ? (
        <>
          <DistinctNote />
          <ActivePolicy />
          <Register kind="policy" statuses={POLICY_STATUSES} filters={['status', 'search', 'dates']} title={<h2 className="text-subheading font-semibold">Policy versions</h2>} />
        </>
      ) : (
        <ReferenceRegister kind={tab} />
      )}
    </Workspace>
  )
}

function ActivePolicy() {
  const { ctx } = useAccess()
  const q = useRecord('policy', ctx?.policy_id ?? undefined)
  if (!ctx) return null
  if (!ctx.policy_id)
    return (
      <Card>
        <p role="status" className="text-body">
          No procurement policy is active for this project. Work that needs one (quotation minimums, exceptions, approvals) is refused by
          the server until a version is approved and activated.
        </p>
      </Card>
    )
  return (
    <Section
      title="Active policy"
      actions={
        q.data ? (
          <Link className="text-caption text-brand hover:underline" to={docPath('policy', q.data.id)}>
            Open {q.data.reference}
          </Link>
        ) : undefined
      }
    >
      <Boundary state={q} what="The active policy">
        {(r) => <PolicyFacts data={r.data} />}
      </Boundary>
    </Section>
  )
}

/** The settings as label/value rows, shared by the detail and the active-versus-proposed comparison. */
function usePolicyRows() {
  const workflow = useOptionLabel('workflow')
  return (d: Policy): [string, string][] => [
    ['Effective from', localDate(d.effective_on)],
    ['Minimum quotations per RFQ', String(d.quote_minimum)],
    ['Approval amount threshold', inr(d.min_approval)],
    ['Quote price tolerance', asPercent(d.price_tolerance) ?? d.price_tolerance],
    ['Receipt quantity tolerance', asPercent(d.quantity_tolerance) ?? d.quantity_tolerance],
    ['Quality inspection required', yesNo(d.require_qc)],
    ['Direct purchase exception allowed', yesNo(d.allow_direct)],
    ['Non-PO invoice exception allowed', yesNo(d.allow_non_po)],
    ['Reminder lead time', `${d.reminder_days} day${d.reminder_days === 1 ? '' : 's'}`],
    ['Approval workflows', d.workflow_ids.map((w) => workflow(w)).join(', ') || '—'],
    ['Currency', d.currency],
  ]
}

function PolicyFacts({ data }: { data: Policy }) {
  const rows = usePolicyRows()
  return <Facts items={rows(data)} />
}

/** P02 detail of one policy version; reusable by the approvals screen. */
export function PolicyDetail({ id, onChanged }: { id: string; onChanged?: () => void }) {
  const { ctx } = useAccess()
  const q = useRecord('policy', id)
  const prepare = useCanPrepare('policy')
  const [editing, setEditing] = useState(false)
  const done = () => {
    q.reload()
    onChanged?.()
  }
  return (
    <div className="flex flex-col gap-4">
      <Boundary state={q} what="The policy">
        {(r) => {
          const isActive = ctx?.policy_id === r.id
          return (
            <>
              <RecordHeader kind="policy" record={r} actions={<ActionBar kind="policy" record={r} onDone={done} />}>
                <div className="flex flex-wrap items-center gap-2">
                  {isActive ? <Badge tone="success">Active policy</Badge> : <Badge tone="info">Proposed or earlier version</Badge>}
                  {prepare && EDITABLE.has(r.status) && !editing && (
                    <Button size="sm" onClick={() => setEditing(true)}>
                      Edit this version
                    </Button>
                  )}
                </div>
                <DistinctNote />
                {editing ? (
                  <PolicyEditor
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
                  <PolicyFacts data={r.data} />
                )}
              </RecordHeader>
              {!isActive && ctx?.policy_id && <CompareWithActive activeId={ctx.policy_id} proposed={r} />}
              <AuditTrail subjectId={r.id} />
            </>
          )
        }}
      </Boundary>
    </div>
  )
}

function CompareWithActive({ activeId, proposed }: { activeId: string; proposed: PolicyRecord }) {
  const q = useRecord('policy', activeId)
  const rows = usePolicyRows()
  return (
    <Section title="Active versus this version">
      <Boundary state={q} what="The active policy">
        {(active) => {
          const a = rows(active.data)
          const p = rows(proposed.data)
          const table = a.map(([k, v], i) => ({ k, active: v, proposed: p[i][1], changed: v !== p[i][1] }))
          return (
            <DataTable
              embedded
              rowKey={(r) => r.k}
              rows={table}
              columns={[
                { id: 'k', header: 'Setting', render: (r) => r.k },
                { id: 'a', header: `Active (${active.reference})`, render: (r) => r.active },
                { id: 'p', header: `This version (${proposed.reference})`, render: (r) => r.proposed },
                { id: 'c', header: 'Change', render: (r) => (r.changed ? <Badge tone="warning">Changed</Badge> : 'Same') },
              ]}
            />
          )
        }}
      </Boundary>
    </Section>
  )
}

const BLANK: Policy = {
  effective_on: '',
  quote_minimum: Number.NaN,
  require_qc: false,
  allow_direct: false,
  allow_non_po: false,
  price_tolerance: '',
  quantity_tolerance: '',
  min_approval: '',
  reminder_days: Number.NaN,
  workflow_ids: [],
  currency: 'INR',
}

function NewPolicy() {
  const { ctx, ctxState } = useAccess()
  const nav = useNavigate()
  const active = useRecord('policy', ctx?.policy_id ?? undefined)
  // A new version starts from the active settings (with its own effective date to choose), never from invented defaults.
  const waiting = (!ctx && ctxState.status === 'loading') || (Boolean(ctx?.policy_id) && active.status === 'loading')
  return (
    <Workspace id="P02" record="New policy version">
      <DistinctNote />
      {waiting ? (
        <Card>
          <p role="status">Loading the active policy…</p>
        </Card>
      ) : (
        <Card>
          <PolicyEditor
            initial={active.status === 'ready' ? { ...active.data.data, effective_on: '' } : BLANK}
            onSaved={(r) => nav(docPath('policy', r.id))}
            onCancel={() => nav(screen('P02').path)}
          />
        </Card>
      )}
    </Workspace>
  )
}

function PolicyEditor({
  initial,
  existing,
  onSaved,
  onCancel,
  onReload,
}: {
  initial: Policy
  existing?: PolicyRecord
  onSaved: (r: PolicyRecord) => void
  onCancel?: () => void
  onReload?: () => void
}) {
  const draft = useDraft('policy', initial, existing ? { id: existing.id, version: existing.version } : null)
  const prepare = useCanPrepare('policy')
  const d = draft.data
  const set = (patch: Partial<Policy>) => draft.setData((x) => ({ ...x, ...patch }))
  const e = draft.fields
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Effective from" required error={e.effective_on}>
          <Input type="date" value={d.effective_on} onChange={(ev) => set({ effective_on: ev.target.value })} />
        </FormField>
        <FormField label="Minimum quotations per RFQ" required error={e.quote_minimum}>
          <IntInput min={1} value={d.quote_minimum} onChange={(v) => set({ quote_minimum: v })} />
        </FormField>
        <FormField label="Approval amount threshold (INR)" required error={e.min_approval}>
          <DecimalInput places={2} value={d.min_approval} onChange={(v) => set({ min_approval: v })} />
        </FormField>
        <FormField label="Quote price tolerance (fraction)" required error={e.price_tolerance}>
          <FractionInput value={d.price_tolerance} onChange={(v) => set({ price_tolerance: v })} />
        </FormField>
        <FormField label="Receipt quantity tolerance (fraction)" required error={e.quantity_tolerance}>
          <FractionInput value={d.quantity_tolerance} onChange={(v) => set({ quantity_tolerance: v })} />
        </FormField>
        <FormField label="Reminder lead time (days)" required error={e.reminder_days}>
          <IntInput min={0} value={d.reminder_days} onChange={(v) => set({ reminder_days: v })} />
        </FormField>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-label font-medium text-foreground-body">Inspection and exceptions</legend>
        <label className="flex items-center gap-2 text-body">
          <input type="checkbox" checked={d.require_qc} onChange={(ev) => set({ require_qc: ev.target.checked })} />
          Goods need a quality inspection before they are accepted into stock
        </label>
        <label className="flex items-center gap-2 text-body">
          <input type="checkbox" checked={d.allow_direct} onChange={(ev) => set({ allow_direct: ev.target.checked })} />
          Direct purchase without quotations may be requested (still needs a requisition, justification and independent approval)
        </label>
        <label className="flex items-center gap-2 text-body">
          <input type="checkbox" checked={d.allow_non_po} onChange={(ev) => set({ allow_non_po: ev.target.checked })} />
          Non-PO supplier invoices may be entered (needs a reason, coding, evidence, budget and an additional approval)
        </label>
        <p className="text-caption text-foreground-muted">Exceptions left unticked are refused.</p>
      </fieldset>
      <OptionChecklist
        kind="workflow"
        legend="Approval workflows that apply"
        values={d.workflow_ids}
        onChange={(ids) => set({ workflow_ids: ids })}
        error={e.workflow_ids}
      />
      <p className="text-caption text-foreground-muted">
        Workflows are the existing approval policies of this organization and project. The server refuses a gap, an overlap or a
        binding that would let a preparer approve their own work.
      </p>
      <DraftFooter
        draft={draft}
        revising={Boolean(existing)}
        canEdit={prepare}
        onReload={onReload}
        onSaved={(r) => onSaved(r)}
      />
      {onCancel && (
        <Button variant="ghost" className="self-start" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  )
}
