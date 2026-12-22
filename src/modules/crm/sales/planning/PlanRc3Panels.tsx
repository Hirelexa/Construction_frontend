import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { authedFetch } from '@shared/auth/authedFetch'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  isStaleVersion,
  moneyInput,
  planExtras,
  toPaise,
  type Plan,
  rc3,
  everyPage,
} from '@shared/api/planning'
import {
  PickerField,
  QueryBoundary,
  displayMoney,
  memberOptions,
  monthLabel,
  unitOptions,
  useDirectory,
  usePlanningCan,
  useRc2Query,
  type PickOption,
} from '@shared/planning'

const label = (s: string) => s.replaceAll('_', ' ')

/** Channel partners of the organization (existing partner list), by name. */
const partnerOptions = async (q: string): Promise<PickOption[]> => {
  const r = await authedFetch<{
    items: { id: string; name: string; company_name: string | null }[]
  }>(`/partners?rows=20${q ? `&q=${encodeURIComponent(q)}` : ''}`)
  return r.items.map((p) => ({ id: p.id, label: p.name, hint: p.company_name ?? undefined }))
}

type Row = {
  month: string
  party_kind: 'salesperson' | 'channel_partner'
  party_id: string
  party_name: string
  units: string
  value: string
}

/** Who a plan's monthly target is split between: salespeople and channel partners. Draft or returned plans only. */
export function AllocationsPanel({
  projectId,
  plan,
  onSaved,
}: {
  projectId: string
  plan: Plan
  onSaved: () => void
}) {
  const q = useRc2Query(`plan-alloc:${projectId}:${plan.id}:${plan.version}`, () =>
    planExtras.allocations(projectId, plan.id),
  )
  return (
    <section aria-labelledby="alloc-h" className="flex flex-col gap-2">
      <h2 id="alloc-h" className="text-subheading text-foreground-ink">
        Salesperson and channel partner allocation
      </h2>
      <QueryBoundary query={q} what="Allocations" operations={['getPlanAllocations']}>
        {(d) => (
          <AllocationsBody key={d.version} projectId={projectId} data={d} onSaved={onSaved} />
        )}
      </QueryBoundary>
    </section>
  )
}

function AllocationsBody({
  projectId,
  data,
  onSaved,
}: {
  projectId: string
  data: rc3.PlanAllocations
  onSaved: () => void
}) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const editable = data.editable && can('sales_planning:edit')
  const [rows, setRows] = useState<Row[]>(
    data.items.map((i) => ({
      month: i.month,
      party_kind: i.party_kind,
      party_id: i.party_id,
      party_name: i.party_name ?? 'Unnamed',
      units: String(i.units),
      value: i.value,
    })),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (i: number, patch: Partial<Row>) =>
    setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const sums = (month: string, kind: Row['party_kind']) =>
    rows
      .filter((r) => r.month === month && r.party_kind === kind)
      .reduce(
        (a, r) => ({
          u: a.u + (Number(r.units) || 0),
          v: a.v + (moneyInput(r.value) ? toPaise(moneyInput(r.value)!) : 0n),
        }),
        { u: 0, v: 0n },
      )
  const problems: string[] = []
  const seen = new Set<string>()
  rows.forEach((r, i) => {
    if (!r.month) problems.push(`Row ${i + 1}: choose the month.`)
    if (!r.party_id) problems.push(`Row ${i + 1}: choose who it is allocated to.`)
    if (!/^\d+$/.test(r.units)) problems.push(`Row ${i + 1}: units must be a whole number.`)
    if (!moneyInput(r.value))
      problems.push(`Row ${i + 1}: value needs a rupee amount (two decimals at most).`)
    const k = `${r.month}|${r.party_kind}|${r.party_id}`
    if (seen.has(k))
      problems.push(`Row ${i + 1}: this person or partner already has a line for the month.`)
    seen.add(k)
  })
  for (const m of data.months)
    for (const kind of ['salesperson', 'channel_partner'] as const) {
      const s = sums(m.month, kind)
      if (s.u > m.planned_units)
        problems.push(
          `${monthLabel(m.month)}: ${label(kind)} units (${s.u}) exceed the ${m.planned_units} planned.`,
        )
      if (s.v > toPaise(m.planned_value))
        problems.push(`${monthLabel(m.month)}: ${label(kind)} value exceeds the planned value.`)
    }
  const save = async () => {
    const body: rc3.AllocationSet = {
      expected_version: data.version,
      allocations: rows.map((r) => ({
        month: r.month,
        party_kind: r.party_kind,
        party_id: r.party_id,
        units: Number(r.units),
        value: moneyInput(r.value)!,
      })),
    }
    setBusy(true)
    setError(null)
    try {
      await planExtras.setAllocations(
        projectId,
        keys.current.keyFor('alloc', body),
        data.plan_id,
        body,
      )
      keys.current.settle('alloc')
      toast('Allocations saved; the plan is a draft again')
      onSaved()
    } catch (e) {
      setError(isStaleVersion(e) ? 'The plan changed. Reload it and try again.' : errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <DataTable
        embedded
        rowKey={(m) => m.month}
        rows={data.months}
        emptyMessage="The plan has no months."
        columns={[
          { id: 'm', header: 'Month', render: (m) => monthLabel(m.month) },
          { id: 'p', header: 'Planned units', render: (m) => m.planned_units },
          {
            id: 'sp',
            header: 'To salespeople',
            render: (m) =>
              `${sums(m.month, 'salesperson').u} (${m.planned_units - sums(m.month, 'salesperson').u} unallocated)`,
          },
          {
            id: 'cp',
            header: 'To channel partners',
            render: (m) =>
              `${sums(m.month, 'channel_partner').u} (${m.planned_units - sums(m.month, 'channel_partner').u} unallocated)`,
          },
        ]}
      />
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((r, i) => (
          <div
            key={i}
            className="grid items-end gap-2 md:grid-cols-[130px_150px_1fr_90px_140px_auto]"
          >
            <FormField label="Month">
              <Select
                options={data.months.map((m) => m.month)}
                placeholder="Month"
                value={r.month}
                disabled={!editable}
                onChange={(e) => set(i, { month: e.target.value })}
              />
            </FormField>
            <FormField label="Kind">
              <Select
                options={['salesperson', 'channel_partner']}
                value={r.party_kind}
                disabled={!editable}
                onChange={(e) =>
                  set(i, {
                    party_kind: e.target.value as Row['party_kind'],
                    party_id: '',
                    party_name: '',
                  })
                }
              />
            </FormField>
            <PickerField
              label={r.party_kind === 'salesperson' ? 'Salesperson' : 'Channel partner'}
              value={r.party_id}
              valueLabel={r.party_name || undefined}
              disabled={!editable}
              onChange={(id, o) => set(i, { party_id: id, party_name: o?.label ?? '' })}
              load={r.party_kind === 'salesperson' ? memberOptions(projectId) : partnerOptions}
            />
            <FormField label="Units">
              <Input
                inputMode="numeric"
                value={r.units}
                disabled={!editable}
                onChange={(e) => set(i, { units: e.target.value.trim() })}
              />
            </FormField>
            <FormField label="Value (₹)">
              <Input
                inputMode="decimal"
                value={r.value}
                disabled={!editable}
                onChange={(e) => set(i, { value: e.target.value.trim() })}
              />
            </FormField>
            {editable && (
              <Button
                size="sm"
                aria-label={`Remove allocation ${i + 1}`}
                onClick={() => setRows((x) => x.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <p className="text-desc text-foreground-muted">No allocations yet.</p>
        )}
      </div>
      {editable ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            onClick={() =>
              setRows((x) => [
                ...x,
                {
                  month: data.months[0]?.month ?? '',
                  party_kind: 'salesperson',
                  party_id: '',
                  party_name: '',
                  units: '0',
                  value: '0.00',
                },
              ])
            }
          >
            <Plus size={14} aria-hidden="true" /> Add allocation
          </Button>
          <Button variant="primary" size="sm" disabled={busy || problems.length > 0} onClick={save}>
            {busy ? 'Saving…' : 'Save allocations'}
          </Button>
          {problems[0] && <span className="text-caption text-foreground-muted">{problems[0]}</span>}
        </div>
      ) : (
        <p className="mt-2 text-caption text-foreground-muted">
          {data.editable
            ? 'Your role cannot edit allocations.'
            : `Allocations can only change while the plan is a draft or returned (it is ${label(data.status)}).`}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      <p className="mt-2 text-caption text-foreground-muted">
        Changing allocations returns the plan to draft and drops any approval in progress.
      </p>
    </Card>
  )
}

type ExRow = { unit_id: string; unit_label: string; reason: string; note: string }

/** Flats kept out of the plan, with the reason. A planned line that names an excluded flat is a blocking conflict. */
export function ExclusionsPanel({
  projectId,
  plan,
  onSaved,
}: {
  projectId: string
  plan: Plan
  onSaved: () => void
}) {
  const q = useRc2Query(`plan-excl:${projectId}:${plan.id}:${plan.version}`, () =>
    planExtras.exclusions(projectId, plan.id),
  )
  return (
    <section aria-labelledby="excl-h" className="flex flex-col gap-2">
      <h2 id="excl-h" className="text-subheading text-foreground-ink">
        Inventory exclusions
      </h2>
      <QueryBoundary query={q} what="Exclusions" operations={['getPlanExclusions']}>
        {(d) => <ExclusionsBody key={d.version} projectId={projectId} data={d} onSaved={onSaved} />}
      </QueryBoundary>
    </section>
  )
}

function ExclusionsBody({
  projectId,
  data,
  onSaved,
}: {
  projectId: string
  data: rc3.PlanExclusions
  onSaved: () => void
}) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const editable = data.editable && can('sales_planning:edit')
  const [rows, setRows] = useState<ExRow[]>(
    data.items.map((i) => ({
      unit_id: i.unit_id,
      unit_label: `Unit ${i.unit_number}`,
      reason: i.reason,
      note: i.note ?? '',
    })),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (i: number, patch: Partial<ExRow>) =>
    setRows((r) => r.map((x, n) => (n === i ? { ...x, ...patch } : x)))
  const problems: string[] = []
  const seen = new Set<string>()
  rows.forEach((r, i) => {
    if (!r.unit_id) problems.push(`Row ${i + 1}: choose the flat.`)
    if (!r.reason) problems.push(`Row ${i + 1}: choose the reason.`)
    if (r.reason === 'other' && r.note.trim().length < 3)
      problems.push(`Row ${i + 1}: a note is required for "other".`)
    if (seen.has(r.unit_id)) problems.push(`Row ${i + 1}: this flat is listed twice.`)
    seen.add(r.unit_id)
  })
  const save = async () => {
    const body: rc3.ExclusionSet = {
      expected_version: data.version,
      exclusions: rows.map((r) => ({
        unit_id: r.unit_id,
        reason: r.reason as rc3.ExclusionInput['reason'],
        ...(r.note.trim() ? { note: r.note.trim() } : {}),
      })),
    }
    setBusy(true)
    setError(null)
    try {
      await planExtras.setExclusions(
        projectId,
        keys.current.keyFor('excl', body),
        data.plan_id,
        body,
      )
      keys.current.settle('excl')
      toast('Exclusions saved; the plan is a draft again')
      onSaved()
    } catch (e) {
      setError(isStaleVersion(e) ? 'The plan changed. Reload it and try again.' : errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card>
      <div className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <div key={i} className="grid items-end gap-2 md:grid-cols-[1fr_200px_1fr_auto]">
            <PickerField
              label="Flat"
              value={r.unit_id}
              valueLabel={r.unit_label}
              disabled={!editable}
              onChange={(id, o) => set(i, { unit_id: id, unit_label: o?.label ?? '' })}
              load={unitOptions(projectId)}
            />
            <FormField label="Reason">
              <Select
                options={data.reasons.map(label)}
                placeholder="Reason"
                value={r.reason ? label(r.reason) : ''}
                disabled={!editable}
                onChange={(e) =>
                  set(i, { reason: data.reasons.find((x) => label(x) === e.target.value) ?? '' })
                }
              />
            </FormField>
            <FormField label={r.reason === 'other' ? 'Note (required)' : 'Note'}>
              <Textarea
                className="min-h-[38px]"
                maxLength={200}
                value={r.note}
                disabled={!editable}
                onChange={(e) => set(i, { note: e.target.value })}
              />
            </FormField>
            {editable && (
              <Button
                size="sm"
                aria-label={`Remove exclusion ${i + 1}`}
                onClick={() => setRows((x) => x.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        {rows.length === 0 && (
          <p className="text-desc text-foreground-muted">No flats are excluded.</p>
        )}
      </div>
      {editable ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            size="sm"
            onClick={() =>
              setRows((x) => [...x, { unit_id: '', unit_label: '', reason: '', note: '' }])
            }
          >
            <Plus size={14} aria-hidden="true" /> Exclude a flat
          </Button>
          <Button variant="primary" size="sm" disabled={busy || problems.length > 0} onClick={save}>
            {busy ? 'Saving…' : 'Save exclusions'}
          </Button>
          {problems[0] && <span className="text-caption text-foreground-muted">{problems[0]}</span>}
        </div>
      ) : (
        <p className="mt-2 text-caption text-foreground-muted">
          {data.editable
            ? 'Your role cannot edit exclusions.'
            : `Exclusions can only change while the plan is a draft or returned (it is ${label(data.status)}).`}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
    </Card>
  )
}

/** The plan's history across revisions: who changed what, why, and the effect on units and value. */
export function RevisionsPanel({ projectId, plan }: { projectId: string; plan: Plan }) {
  const dir = useDirectory(projectId)
  const q = useRc2Query(`plan-rev:${projectId}:${plan.id}:${plan.version}`, () =>
    everyPage((cursor, limit) => planExtras.revisions(projectId, plan.id, { cursor, limit })),
  )
  return (
    <section aria-labelledby="rev-h" className="flex flex-col gap-2">
      <h2 id="rev-h" className="text-subheading text-foreground-ink">
        Revision history
      </h2>
      <QueryBoundary
        query={q}
        what="Revisions"
        operations={['listPlanRevisions']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No history yet"
      >
        {(d) => (
          <Card padded={false}>
            <DataTable
              rowKey={(r) => `${r.plan_id}:${r.version}:${r.action}:${r.occurred_at}`}
              rows={d.items}
              columns={[
                { id: 'v', header: 'Version', render: (r) => `v${r.version}` },
                { id: 'a', header: 'Action', render: (r) => <Badge>{label(r.action)}</Badge> },
                { id: 'w', header: 'By', render: (r) => dir.userName(r.actor_id) },
                {
                  id: 't',
                  header: 'When',
                  render: (r) => new Date(r.occurred_at).toLocaleString('en-IN'),
                },
                { id: 'why', header: 'Reason', render: (r) => r.reason ?? '—' },
                {
                  id: 'u',
                  header: 'Units',
                  render: (r) =>
                    r.units === null
                      ? '—'
                      : `${r.units}${r.units_delta ? ` (${r.units_delta > 0 ? '+' : ''}${r.units_delta})` : ''}`,
                },
                {
                  id: 'val',
                  header: 'Sales value',
                  render: (r) =>
                    r.sales_value === null
                      ? '—'
                      : `${displayMoney(r.sales_value, plan.currency)}${r.value_delta && r.value_delta !== '0.00' ? ` (${r.value_delta.startsWith('-') ? '' : '+'}${displayMoney(r.value_delta, plan.currency)})` : ''}`,
                },
              ]}
            />
          </Card>
        )}
      </QueryBoundary>
    </section>
  )
}
