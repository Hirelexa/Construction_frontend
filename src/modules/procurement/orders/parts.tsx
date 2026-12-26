import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, FormField, Input } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import type { rc5 } from '@shared/api/planning'
import {
  allPages,
  Boundary,
  docPath,
  docs,
  KIND_LABEL,
  OptionSelect,
  reviews,
  screen,
  useAccess,
  useOptionLabel,
  useP5Query,
  viewPermission,
  type DocKind,
  type Kind,
  type RecordOf,
  type Status,
} from '../core'
import { sumQty } from './qty'

/** A link to the record a reference points at; the version shown is the one the reference was made against. */
export function RefLink({ r, label }: { r: rc5.Rc5Ref; label?: string }) {
  return (
    <Link className="text-brand hover:underline" to={docPath(r.kind as DocKind, r.id)}>
      {label ?? `${KIND_LABEL[r.kind] ?? r.kind} · v${r.version}`}
    </Link>
  )
}

/**
 * Pick one document of a family in the given statuses (rc5ListDocuments, newest first, first 100 per status). Typing searches
 * on the server. Only what the person may see is listed.
 */
export function DocPicker({
  kind,
  statuses,
  value,
  onChange,
  vendorId,
  label,
  placeholder = 'Choose…',
  disabled,
}: {
  kind: Kind
  statuses: readonly Status[]
  value: string
  onChange: (id: string, s: rc5.Rc5Summary | undefined) => void
  vendorId?: string
  label: string
  placeholder?: string
  disabled?: boolean
}) {
  const { projectId } = useAccess()
  const [search, setSearch] = useState('')
  const q = useP5Query(`pick:${projectId}:${kind}:${statuses.join(',')}:${vendorId ?? ''}:${search}`, (signal) =>
    Promise.all(
      statuses.map((status) =>
        docs.list(projectId, { kind, status, search: search || undefined, vendor_id: vendorId || undefined, limit: 100 }, { signal }),
      ),
    ).then((pages) => pages.flatMap((p) => p.items)),
  )
  const items = q.data ?? []
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error' || q.status === 'pending'
  return (
    <FormField label={label}>
      <div className="flex flex-col gap-1">
        <Input aria-label={`Search ${label.toLowerCase()}`} placeholder="Type a reference to search" value={search} onChange={(e) => setSearch(e.target.value)} />
        <NamedSelect
          label={label}
          options={items.map((s) => ({ id: s.id, label: `${s.reference} — ${s.label} (v${s.version})` }))}
          placeholder={unavailable ? 'Not available to your role' : q.status === 'loading' && !q.data ? 'Loading…' : placeholder}
          value={value}
          disabled={disabled || unavailable}
          onChange={(id) => onChange(id, items.find((s) => s.id === id))}
        />
      </div>
    </FormField>
  )
}

/**
 * Item kind (material or service) and base unit, read from the item records when the person can open the catalogue. Unknown
 * otherwise: the server still decides eligibility.
 */
export function useItemInfo(ids: readonly string[]) {
  const { projectId, can } = useAccess()
  const unique = [...new Set(ids.filter(Boolean))].sort()
  const allowed = can(viewPermission('item'))
  const q = useP5Query(
    `items-info:${projectId}:${unique.join(',')}`,
    () =>
      Promise.all(
        unique.map((id) =>
          docs.get('item', projectId, id).then(
            (r) => [id, { kind: r.data.kind, unit: r.data.unit, name: r.data.name }] as const,
            () => [id, null] as const,
          ),
        ),
      ),
    allowed && unique.length > 0,
  )
  const map = new Map(q.data ?? [])
  return (id: string): { kind: 'material' | 'service'; unit: string; name: string } | null => map.get(id) ?? null
}

/** Budget dimensions of one line (Rc5Dim). Only options the server offers this person are listed. */
export function DimEditor({
  value,
  onChange,
  errors = {},
  prefix,
  disabled,
}: {
  value: rc5.Rc5Dim
  onChange: (d: rc5.Rc5Dim) => void
  errors?: Record<string, string>
  /** The field path of this dimension block in the server's 422 messages, e.g. "lines.0.dimensions". */
  prefix: string
  disabled?: boolean
}) {
  const set = <F extends keyof rc5.Rc5Dim>(f: F, v: rc5.Rc5Dim[F]) => onChange({ ...value, [f]: v })
  const err = (f: string) => errors[`${prefix}.${f}`]
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <FormField label="Department" required error={err('department_id')}>
        <OptionSelect kind="department" value={value.department_id} disabled={disabled} onChange={(v) => set('department_id', v)} />
      </FormField>
      <FormField label="Cost code" required error={err('cost_code_id')}>
        <OptionSelect kind="cost_code" value={value.cost_code_id} disabled={disabled} onChange={(v) => set('cost_code_id', v)} />
      </FormField>
      <FormField label="Cost centre" required error={err('cost_center_id')}>
        <OptionSelect kind="cost_center" value={value.cost_center_id} disabled={disabled} onChange={(v) => set('cost_center_id', v)} />
      </FormField>
      <FormField label="Budget plan" required error={err('budget_plan_id')}>
        <OptionSelect
          kind="budget_plan"
          value={value.budget_plan_id}
          disabled={disabled}
          onChange={(v) => onChange({ ...value, budget_plan_id: v, budget_line_key: '' })}
        />
      </FormField>
      <FormField label="Budget line" required error={err('budget_line_key')}>
        <OptionSelect
          kind="budget_line"
          parentId={value.budget_plan_id || undefined}
          value={value.budget_line_key}
          disabled={disabled || !value.budget_plan_id}
          placeholder={value.budget_plan_id ? 'Choose…' : 'Choose a budget plan first'}
          onChange={(v) => set('budget_line_key', v)}
        />
      </FormField>
      <FormField label="Budget month" required error={err('budget_month')}>
        <Input type="month" value={value.budget_month} disabled={disabled} onChange={(e) => set('budget_month', e.target.value)} />
      </FormField>
      <FormField label="WBS (optional)" error={err('wbs_id')}>
        <OptionSelect kind="wbs" value={value.wbs_id ?? ''} disabled={disabled} placeholder="None" onChange={(v) => set('wbs_id', v || undefined)} />
      </FormField>
      <FormField label="BOQ line (optional)" error={err('boq_line_id')}>
        <OptionSelect kind="boq_line" value={value.boq_line_id ?? ''} disabled={disabled} placeholder="None" onChange={(v) => set('boq_line_id', v || undefined)} />
      </FormField>
    </div>
  )
}

export const blankDim = (): rc5.Rc5Dim => ({
  department_id: '',
  cost_code_id: '',
  cost_center_id: '',
  budget_plan_id: '',
  budget_line_key: '',
  budget_month: '',
})

/** Read-only dimensions, by name. */
export function DimView({ d }: { d: rc5.Rc5Dim }) {
  const dept = useOptionLabel('department')
  const code = useOptionLabel('cost_code')
  const centre = useOptionLabel('cost_center')
  const plan = useOptionLabel('budget_plan')
  const line = useOptionLabel('budget_line', d.budget_plan_id)
  const wbs = useOptionLabel('wbs')
  const boq = useOptionLabel('boq_line')
  return (
    <span className="text-caption text-foreground-muted">
      {dept(d.department_id)} · {code(d.cost_code_id)} · {centre(d.cost_center_id)} · {plan(d.budget_plan_id)} / {line(d.budget_line_key)} ·{' '}
      {d.budget_month}
      {d.wbs_id && ` · WBS ${wbs(d.wbs_id)}`}
      {d.boq_line_id && ` · BOQ ${boq(d.boq_line_id)}`}
    </span>
  )
}

/** A small label/value list used across detail pages. */
export function Facts({ rows }: { rows: readonly (readonly [string, ReactNode] | null | false)[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
      {rows.filter(Boolean).map((r) => {
        const [k, v] = r as readonly [string, ReactNode]
        return (
          <div key={k} className="min-w-0">
            <dt className="text-caption text-foreground-muted">{k}</dt>
            <dd className="text-body [overflow-wrap:anywhere]">{v}</dd>
          </div>
        )
      })}
    </dl>
  )
}

export type LineProgress = { delivered: string; damaged: string; accepted: string; rejected: string }

/**
 * What posted receipts and inspections the person can see record against each order line (guidance: the server decides the
 * remaining quantity in every preview). Receipts are those rc5ListDocuments returns for the order as source; inspections those
 * it returns for each receipt. `complete` is false when a list stopped early or a document could not be read.
 */
export function useOrderProgress(order: RecordOf<'order'> | undefined) {
  const { projectId, can } = useAccess()
  const enabled = Boolean(order) && can(viewPermission('receipt'))
  const canInspect = can(viewPermission('inspection'))
  return useP5Query(
    `order-progress:${projectId}:${order?.id ?? ''}:${order?.version ?? ''}:${canInspect}`,
    async () => {
      const o = order as RecordOf<'order'>
      const list = await allPages((cursor) => docs.list(projectId, { kind: 'receipt', source_id: o.id, cursor, limit: 100 }), 500)
      let complete = list.complete
      const posted = list.items.filter((s) => s.status === 'posted')
      const receipts = (
        await Promise.all(posted.map((s) => docs.get('receipt', projectId, s.id).catch(() => ((complete = false), null))))
      ).filter((r): r is RecordOf<'receipt'> => r !== null)
      const per = new Map<string, { delivered: string[]; damaged: string[]; accepted: string[]; rejected: string[] }>()
      const slot = (k: string) => {
        if (!per.has(k)) per.set(k, { delivered: [], damaged: [], accepted: [], rejected: [] })
        return per.get(k)!
      }
      const toOrderLine = new Map<string, string>()
      for (const r of receipts)
        for (const l of r.data.lines) {
          if (l.order_line.id !== o.id || !l.order_line.line_key) continue
          toOrderLine.set(`${r.id}:${l.key}`, l.order_line.line_key)
          slot(l.order_line.line_key).delivered.push(l.delivered)
          slot(l.order_line.line_key).damaged.push(l.damaged)
        }
      if (canInspect)
        for (const r of receipts) {
          const ins = await allPages((cursor) => docs.list(projectId, { kind: 'inspection', source_id: r.id, cursor, limit: 100 }), 500)
          complete = complete && ins.complete
          for (const s of ins.items.filter((x) => x.status === 'posted')) {
            const rec = await docs.get('inspection', projectId, s.id).catch(() => ((complete = false), null))
            for (const q of rec?.data.lines ?? []) {
              const k = toOrderLine.get(`${q.receipt_line.id}:${q.receipt_line.line_key ?? ''}`)
              if (!k) continue
              slot(k).accepted.push(q.accepted)
              slot(k).rejected.push(q.rejected)
            }
          }
        }
      else complete = false
      const lines = new Map<string, LineProgress>()
      for (const [k, v] of per)
        lines.set(k, {
          delivered: sumQty(v.delivered) ?? '0.000',
          damaged: sumQty(v.damaged) ?? '0.000',
          accepted: sumQty(v.accepted) ?? '0.000',
          rejected: sumQty(v.rejected) ?? '0.000',
        })
      return { lines, receipts: list.items, complete }
    },
    enabled,
  )
}

const ISSUE_TONE = { open: 'danger', assigned: 'warning', resolved: 'success' } as const

/**
 * Exceptions the server opened for one source document (rc5ListExceptions by source_id): a late delivery, a failed inspection or
 * a credit awaited after a return. Each links to P28, where it is assigned and resolved.
 */
export function LinkedExceptions({ sourceId, title = 'Linked exceptions' }: { sourceId: string; title?: string }) {
  const { projectId, can } = useAccess()
  const allowed = can('procurement_exception:view')
  const q = useP5Query(`exc:${projectId}:${sourceId}`, () => reviews.exceptions(projectId, { source_id: sourceId, limit: 50 }), allowed)
  if (!allowed) return null
  return (
    <Card>
      <h2 className="mb-2 text-subheading font-semibold">{title}</h2>
      <Boundary state={q} what="Exceptions" isEmpty={(p) => p.items.length === 0} emptyTitle="No exceptions opened for this document">
        {(p) => (
          <ul className="flex flex-col divide-y divide-line">
            {p.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-body">
                <span className="flex flex-col">
                  <span className="font-medium">{i.code.replace(/_/g, ' ')}</span>
                  <span className="text-caption text-foreground-muted">{i.detail}</span>
                </span>
                <span className="flex items-center gap-2">
                  {i.blocking && <Badge tone="danger">Blocking</Badge>}
                  <Badge tone={ISSUE_TONE[i.status]}>{i.status === 'open' ? 'Open' : i.status === 'assigned' ? 'Assigned' : 'Resolved'}</Badge>
                  <Link className="text-caption text-brand hover:underline" to={`${screen('P28').path}?source=${sourceId}`}>
                    Open in exceptions
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Boundary>
    </Card>
  )
}
