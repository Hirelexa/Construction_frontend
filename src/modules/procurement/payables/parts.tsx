import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { NamedSelect } from '@shared/planning'
import { IntentKeys, type rc5 } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import {
  Boundary,
  describeError,
  docPath,
  docs,
  invalidateProcurement,
  KIND_LABEL,
  OptionSelect,
  RequestId,
  reviews,
  screen,
  useAccess,
  useOptionLabel,
  useP5Query,
  viewPermission,
  type DocKind,
  type Kind,
  type Status,
} from '../core'

/**
 * Specialist C's local kit for P17–P25: reference links, document pickers, budget dimensions, exact decimal helpers for
 * guidance, whole-day ageing and the exception panel. Nothing here computes a posted figure; the server owns every total.
 */

/** A link to a referenced record when the person can open its family; plain text otherwise. */
export function RefLink({ r, label, from }: { r: rc5.Rc5Ref; label?: string; from?: string }) {
  const { can } = useAccess()
  const text = label ?? `${KIND_LABEL[r.kind] ?? r.kind} · v${r.version}`
  if (r.kind !== 'beneficiary' && !can(viewPermission(r.kind as DocKind))) return <span>{text}</span>
  return (
    <Link className="text-brand hover:underline" to={docPath(r.kind as DocKind, r.id, from)}>
      {text}
    </Link>
  )
}

/** Pick one document of a family in the given statuses (rc5ListDocuments, first 100 per status); typing searches on the server. */
export function DocPicker({
  kind,
  statuses,
  value,
  onChange,
  vendorId,
  sourceId,
  label,
  placeholder = 'Choose…',
  disabled,
  error,
  required,
}: {
  kind: Kind
  statuses: readonly Status[]
  value: string
  onChange: (id: string, s: rc5.Rc5Summary | undefined) => void
  vendorId?: string
  sourceId?: string
  label: string
  placeholder?: string
  disabled?: boolean
  error?: string
  required?: boolean
}) {
  const { projectId } = useAccess()
  const [search, setSearch] = useState('')
  const q = useP5Query(`pay-pick:${projectId}:${kind}:${statuses.join(',')}:${vendorId ?? ''}:${sourceId ?? ''}:${search}`, (signal) =>
    Promise.all(
      statuses.map((status) =>
        docs.list(
          projectId,
          { kind, status, search: search || undefined, vendor_id: vendorId || undefined, source_id: sourceId || undefined, limit: 100 },
          { signal },
        ),
      ),
    ).then((pages) => pages.flatMap((p) => p.items)),
  )
  const items = q.data ?? []
  const unavailable = q.status === 'unavailable' || q.status === 'denied' || q.status === 'error' || q.status === 'pending'
  return (
    <FormField label={label} error={error} required={required}>
      <div className="flex flex-col gap-1">
        <Input
          aria-label={`Search ${label.toLowerCase()}`}
          placeholder="Type a reference to search"
          value={search}
          disabled={disabled}
          onChange={(e) => setSearch(e.target.value)}
        />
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

export const blankDim = (): rc5.Rc5Dim => ({
  department_id: '',
  cost_code_id: '',
  cost_center_id: '',
  budget_plan_id: '',
  budget_line_key: '',
  budget_month: '',
})

/** Budget dimensions of one line (Rc5Dim); only options the server offers this person are listed. */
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
  prefix: string
  disabled?: boolean
}) {
  const set = <F extends keyof rc5.Rc5Dim>(k: F, v: rc5.Rc5Dim[F]) => onChange({ ...value, [k]: v })
  const err = (k: string) => errors[`${prefix}.${k}`]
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
        <OptionSelect
          kind="boq_line"
          value={value.boq_line_id ?? ''}
          disabled={disabled}
          placeholder="None"
          onChange={(v) => set('boq_line_id', v || undefined)}
        />
      </FormField>
    </div>
  )
}

/** Read-only dimensions, by name. */
export function DimView({ d }: { d: rc5.Rc5Dim }) {
  const dept = useOptionLabel('department')
  const code = useOptionLabel('cost_code')
  const centre = useOptionLabel('cost_center')
  const plan = useOptionLabel('budget_plan')
  const line = useOptionLabel('budget_line', d.budget_plan_id)
  return (
    <span className="text-caption text-foreground-muted">
      {dept(d.department_id)} · {code(d.cost_code_id)} · {centre(d.cost_center_id)} · {plan(d.budget_plan_id)} / {line(d.budget_line_key)} ·{' '}
      {d.budget_month}
    </span>
  )
}

/* Exact decimal guidance (bigint, never a float). */
const PLAIN = /^-?\d+(\.\d+)?$/
function scaled(s: string, places: number): bigint {
  const t = s.trim()
  const neg = t.startsWith('-')
  const [w, f = ''] = (neg ? t.slice(1) : t).split('.')
  const v = BigInt(w || '0') * 10n ** BigInt(places) + BigInt((f + '0'.repeat(places)).slice(0, places) || '0')
  return neg ? -v : v
}
function unscaled(v: bigint, places: number): string {
  const neg = v < 0n
  const a = neg ? -v : v
  const p = 10n ** BigInt(places)
  return `${neg ? '-' : ''}${a / p}${places ? `.${String(a % p).padStart(places, '0')}` : ''}`
}
/** a − b at `places` (4 for unit rates, 3 for quantities); null when either is not a plain decimal. */
export function subDecimal(a: string | null | undefined, b: string | null | undefined, places: number): string | null {
  if (!a || !b || !PLAIN.test(a.trim()) || !PLAIN.test(b.trim())) return null
  return unscaled(scaled(a, places) - scaled(b, places), places)
}
export function sumDecimal(values: readonly (string | null | undefined)[], places: number): string | null {
  let t = 0n
  for (const v of values) {
    if (!v || !PLAIN.test(v.trim())) return null
    t += scaled(v, places)
  }
  return unscaled(t, places)
}
export const isPositive = (v: string | null | undefined): boolean => Boolean(v && PLAIN.test(v.trim()) && scaled(v, 4) > 0n)
export const isMoney = (v: string): boolean => /^(0|[1-9]\d{0,15})\.\d{2}$/.test(v.trim())

/** Whole days from `from` to `to` (YYYY-MM-DD, project-local); positive when `to` is later. */
export function wholeDays(from: string, to: string): number | null {
  const a = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10))
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : null
}
export const BUCKETS = [
  { id: 'current', label: 'Current (not yet due or due today)' },
  { id: 'd1_30', label: '1–30 days overdue' },
  { id: 'd31_60', label: '31–60 days overdue' },
  { id: 'd61_90', label: '61–90 days overdue' },
  { id: 'd91_plus', label: '91+ days overdue' },
] as const
export type Bucket = (typeof BUCKETS)[number]['id']
/** The ageing bucket of a due date at a cutoff: current includes the cutoff day itself. */
export function bucketOf(dueOn: string, asOf: string): Bucket | null {
  const d = wholeDays(dueOn, asOf)
  if (d === null) return null
  if (d <= 0) return 'current'
  if (d <= 30) return 'd1_30'
  if (d <= 60) return 'd31_60'
  if (d <= 90) return 'd61_90'
  return 'd91_plus'
}

/** A note that a figure is a client estimate for guidance, never the posted result. */
export function Estimate({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <Badge tone="neutral">Estimate</Badge>
    </span>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warning' | 'danger'; children: ReactNode }) {
  const cls = tone === 'danger' ? 'bg-danger-soft' : tone === 'warning' ? 'bg-warning-soft' : 'bg-info-soft'
  return (
    <p role={tone === 'info' ? 'note' : 'alert'} className={`rounded-control px-3 py-2 text-caption ${cls}`}>
      {children}
    </p>
  )
}

const ISSUE_TONE = { open: 'danger', assigned: 'warning', resolved: 'success' } as const
const ISSUE_WORD = { open: 'Open', assigned: 'Assigned', resolved: 'Resolved' } as const

/**
 * Exceptions the server opened for one source (rc5ListExceptions by source_id), with assign, resolve (optionally linking the
 * correcting document) and reopen for those holding procurement_exception:act (rc5ActException). History and reminders stay
 * in P28.
 */
export function ExceptionPanel({
  sourceId,
  title = 'Linked exceptions',
  corrections = ['adjustment', 'invoice', 'return'],
  onChanged,
}: {
  sourceId: string
  title?: string
  corrections?: readonly DocKind[]
  onChanged?: () => void
}) {
  const { projectId, can } = useAccess()
  const owner = useOptionLabel('user')
  const allowed = can('procurement_exception:view')
  const q = useP5Query(`pay-exc:${projectId}:${sourceId}`, () => reviews.exceptions(projectId, { source_id: sourceId, limit: 100 }), allowed)
  const [acting, setActing] = useState<{ issue: rc5.Rc5Issue; action: rc5.Rc5Fix['action'] } | null>(null)
  if (!allowed) return null
  const canAct = can('procurement_exception:act')
  return (
    <Card>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading font-semibold">{title}</h2>
        <Link className="text-caption text-brand hover:underline" to={`${screen('P28').path}?source=${sourceId}`}>
          Open in exceptions
        </Link>
      </div>
      <Boundary state={q} what="Exceptions" isEmpty={(p) => p.items.length === 0} emptyTitle="No exceptions opened for this document">
        {(p) => (
          <ul className="flex flex-col divide-y divide-line">
            {p.items.map((i) => (
              <li key={i.id} className="flex flex-col gap-2 py-2 text-body sm:flex-row sm:items-center sm:justify-between">
                <span className="flex flex-col">
                  <span className="font-medium">{i.code.replace(/_/g, ' ')}</span>
                  <span className="text-caption text-foreground-muted">{i.detail}</span>
                  <span className="text-caption text-foreground-muted">
                    Owner {i.owner_id ? owner(i.owner_id) : 'not assigned'}
                    {i.reason ? ` · ${i.reason}` : ''}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2">
                  {i.blocking ? <Badge tone="danger">Blocking</Badge> : <Badge tone="warning">For review</Badge>}
                  <Badge tone={ISSUE_TONE[i.status]}>{ISSUE_WORD[i.status]}</Badge>
                  {canAct && i.status !== 'resolved' && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setActing({ issue: i, action: 'assign' })}>
                        {i.owner_id ? 'Reassign' : 'Assign'}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setActing({ issue: i, action: 'resolve' })}>
                        Resolve
                      </Button>
                    </>
                  )}
                  {canAct && i.status === 'resolved' && (
                    <Button size="sm" variant="outline" onClick={() => setActing({ issue: i, action: 'reopen' })}>
                      Reopen
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Boundary>
      {acting && (
        <FixDialog
          issue={acting.issue}
          action={acting.action}
          corrections={corrections}
          onClose={() => setActing(null)}
          onDone={() => {
            setActing(null)
            q.reload()
            onChanged?.()
          }}
        />
      )}
    </Card>
  )
}

const FIX_WORD = { assign: 'Assign exception', resolve: 'Resolve exception', reopen: 'Reopen exception' } as const

function FixDialog({
  issue,
  action,
  corrections,
  onClose,
  onDone,
}: {
  issue: rc5.Rc5Issue
  action: rc5.Rc5Fix['action']
  corrections: readonly DocKind[]
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useAccess()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [reason, setReason] = useState('')
  const [ownerId, setOwnerId] = useState(issue.owner_id ?? '')
  const [corrKind, setCorrKind] = useState<DocKind>(corrections[0] ?? 'adjustment')
  const [corr, setCorr] = useState<rc5.Rc5Summary | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const body: rc5.Rc5Fix = {
    expected_version: issue.version,
    action,
    reason: reason.trim(),
    ...(action === 'assign' && ownerId ? { owner_id: ownerId } : {}),
    ...(action === 'resolve' && corr ? { correction: { kind: corr.kind, id: corr.id, version: corr.version } } : {}),
  }
  const ok = reason.trim().length >= 3 && (action !== 'assign' || Boolean(ownerId))
  const go = async () => {
    setBusy(true)
    setError(null)
    const intent = `fix:${issue.id}:${issue.version}:${action}`
    try {
      await reviews.actException(projectId, keys.current.keyFor(intent, body), issue.id, body)
      keys.current.settle(intent)
      invalidateProcurement()
      toast(`${FIX_WORD[action]}: done`)
      onDone()
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const stale = error instanceof ApiError && error.status === 409
  return (
    <Modal
      open
      onClose={onClose}
      title={FIX_WORD[action]}
      subtitle={`${issue.code.replace(/_/g, ' ')} · version ${issue.version}`}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>{stale ? 'Close and reload' : 'Cancel'}</Button>
          <Button variant="primary" disabled={busy || !ok || stale} onClick={() => void go()}>
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {action === 'assign' && (
          <FormField label="Owner" required>
            <OptionSelect kind="user" value={ownerId} onChange={setOwnerId} />
          </FormField>
        )}
        {action === 'resolve' && (
          <>
            <FormField label="Correcting document type">
              <NamedSelect
                options={corrections.map((k) => ({ id: k, label: KIND_LABEL[k] ?? k }))}
                value={corrKind}
                onChange={(v) => {
                  setCorrKind(v as DocKind)
                  setCorr(undefined)
                }}
              />
            </FormField>
            <DocPicker
              kind={corrKind}
              statuses={['posted', 'approved', 'submitted', 'cleared']}
              value={corr?.id ?? ''}
              onChange={(_, s) => setCorr(s)}
              label="Correcting document (optional)"
              placeholder="None"
            />
          </>
        )}
        <FormField label="Reason" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error ? (
          <div role="alert" className="text-body text-danger">
            {describeError(error)}
            <RequestId error={error} />
          </div>
        ) : null}
      </div>
    </Modal>
  )
}

/** Statuses after which a document is no longer a live candidate (for duplicate checks and offsets). */
export const DEAD = new Set<Status>(['cancelled', 'rejected', 'reversed', 'superseded'])

/** The plain link style used for header actions (matches the other P screens). */
export const linkButton =
  'inline-flex h-[38px] items-center rounded-full bg-brand px-4 text-button font-semibold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-brand/40'
