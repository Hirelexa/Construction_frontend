import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  EmptyState,
  FormField,
  Textarea,
} from '@shared/components'
import type { rc4 } from '@shared/api/planning'
import { displayMoney, type PagedState } from './uiTypes'
import ActionDialog from '../spcf/ActionDialog'
import { compactInr } from './money'
import { useFpna } from './fpnaState'
import { label } from './format'
import { entityName, maskIds } from './humanize'
import { sourceHref } from './sourceLink'

const STATUS_TONE: Record<string, BadgeTone> = {
  draft: 'neutral',
  submitted: 'info',
  returned: 'warning',
  approved: 'success',
  active: 'success',
  rejected: 'danger',
  superseded: 'neutral',
  cancelled: 'neutral',
  closed: 'neutral',
  open: 'warning',
  assigned: 'info',
  resolved: 'success',
  new: 'info',
  reviewed: 'success',
  dismissed: 'neutral',
  converted: 'success',
}
export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{label(status)}</Badge>
}

/**
 * A money cell. Missing (null) is "—" with the reason available, zero is ₹0, and a negative keeps an
 * explicit minus sign. With `compact` the lakh/crore view is shown and the exact rupees stay in the
 * tooltip, so nothing is ever only an approximation.
 */
export function Money({
  value,
  compact,
  strong,
}: {
  value: string | null | undefined
  compact?: boolean
  strong?: boolean
}) {
  if (value === null || value === undefined)
    return (
      <span className="text-foreground-muted" title="Not available">
        —
      </span>
    )
  const exact = displayMoney(value)
  return (
    <span
      className={`tabular-nums ${strong ? 'font-semibold' : ''} ${value.startsWith('-') ? 'text-danger' : ''}`}
      title={compact ? exact : undefined}
    >
      {compact ? compactInr(value) : exact}
    </span>
  )
}

const COVERAGE_TONE: Record<rc4.Rc4Coverage['status'], BadgeTone> = {
  complete: 'success',
  partial: 'warning',
  missing: 'danger',
  stale: 'warning',
  unavailable: 'neutral',
}
/** Which source feeds a figure rests on, and which are missing, stale or partial. Never hidden. */
export function CoverageStrip({
  coverage,
  title = 'Sources',
}: {
  coverage: readonly rc4.Rc4Coverage[]
  title?: string
}) {
  const bad = coverage.filter((c) => c.status !== 'complete')
  return (
    <section
      aria-label={title}
      className={`rounded-card border px-3 py-2 ${bad.length ? 'border-warning/30 bg-warning-soft' : 'border-line bg-surface'}`}
    >
      <p className="text-caption font-medium">
        {bad.length
          ? `Incomplete: ${bad.length} of ${coverage.length} sources are not complete, so totals may be partial.`
          : coverage.length
            ? 'All sources are complete.'
            : 'No source information was returned.'}
      </p>
      {bad.length > 0 && (
        <ul className="mt-1 flex flex-col gap-1">
          {bad.map((c) => (
            <li key={c.source} className="text-caption">
              <Badge tone={COVERAGE_TONE[c.status]}>{c.status}</Badge> {label(c.source)}
              {c.as_of ? ` (as of ${c.as_of})` : ''}
              {c.reason ? ` — ${c.reason}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** "Load more" for a cursor list, with the failure of the later page shown without losing the earlier ones. */
export function LoadMore({ list }: { list: PagedState }) {
  if (!list.hasMore && !list.moreError) return null
  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      {list.hasMore && (
        <Button size="sm" disabled={list.loadingMore} onClick={list.loadMore}>
          {list.loadingMore ? 'Loading…' : 'Load more'}
        </Button>
      )}
      {list.moreError && (
        <span role="alert" className="text-caption text-danger">
          {list.moreError}
        </span>
      )}
    </div>
  )
}

export function Unavailable({ children }: { children: ReactNode }) {
  return (
    <EmptyState
      title="Not available"
      description={typeof children === 'string' ? children : undefined}
    />
  )
}

type Decidable = {
  id: string
  version: number
  status: string
  approval_id: string | null
  actions: string[]
}
const sentence = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const NEEDS_REASON = new Set(['return', 'reject', 'cancel'])

/**
 * The decision buttons of one record: exactly the actions the server lists for this person, each
 * with a reason (always required, 3–300 characters), the record's version and its approval ID.
 * A decision is applied once (the key is reused only for an identical retry). Reading a record never
 * decides it.
 */
export function DecisionBar({
  record,
  run,
  onDone,
  noun,
  permission,
  submitPermission,
}: {
  record: Decidable
  run: (key: string, body: rc4.Rc4Decision) => Promise<unknown>
  onDone: () => void
  noun: string
  /** The action grant (for example fpna_budget:act); the server's action list still decides. */
  permission: string
  /** Sending (and withdrawing) is its own grant where the backend has one (fpna_budget:submit); the act grant also covers it. */
  submitPermission?: string
}) {
  const { can } = useFpna()
  const [action, setAction] = useState<rc4.Rc4Decision['action'] | null>(null)
  const [reason, setReason] = useState('')
  // The server lists what this person may do with this record; a button is shown only when their grants also
  // cover it: submit and cancel by the submit grant or the act grant, every decision by the act grant.
  const granted = (a: string) =>
    a === 'submit' || a === 'cancel'
      ? can(permission) || (submitPermission !== undefined && can(submitPermission))
      : can(permission)
  const allowed = record.actions.filter(
    (a): a is rc4.Rc4Decision['action'] =>
      ['submit', 'return', 'reject', 'approve', 'activate', 'cancel'].includes(a) && granted(a),
  )
  if (!allowed.length)
    return (
      <span className="text-caption text-foreground-muted">
        No action is open to you on this {noun}.
      </span>
    )
  const body: rc4.Rc4Decision = {
    action: action ?? 'submit',
    expected_version: record.version,
    reason: reason.trim(),
    ...(record.approval_id ? { approval_id: record.approval_id } : {}),
  }
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {allowed.map((a) => (
          <Button
            key={a}
            size="sm"
            variant={
              a === 'approve' || a === 'activate' || a === 'submit'
                ? 'primary'
                : a === 'reject' || a === 'cancel'
                  ? 'danger'
                  : 'outline'
            }
            onClick={() => {
              setReason('')
              setAction(a)
            }}
          >
            {sentence(label(a))}
          </Button>
        ))}
      </div>
      {action && (
        <ActionDialog
          title={`${sentence(label(action))} this ${noun}`}
          subtitle={`Version ${record.version}`}
          intent={`${record.id}:${action}`}
          body={body}
          run={(key) => run(key, body)}
          canConfirm={reason.trim().length >= 3 && reason.trim().length <= 300}
          danger={action === 'reject' || action === 'cancel'}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            onDone()
          }}
        >
          <FormField
            label={NEEDS_REASON.has(action) ? 'Reason (required)' : 'Reason for this decision'}
            required
          >
            <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </FormField>
          <p className="text-caption text-foreground-muted">
            Recorded with the decision and kept in the audit trail.
          </p>
        </ActionDialog>
      )}
    </>
  )
}

export function Panel({
  title,
  children,
  actions,
}: {
  title: string
  children: ReactNode
  actions?: ReactNode
}) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading">{title}</h2>
        {actions}
      </div>
      <div className="mt-3">{children}</div>
    </Card>
  )
}

/** The records behind a figure: module, reference and version, linked where the app has the screen. */
export function SourceList({ sources }: { sources: readonly rc4.Rc4Source[] }) {
  if (!sources.length)
    return <p className="text-caption text-foreground-muted">No source records were returned.</p>
  return (
    <ul className="flex flex-col gap-1 text-caption">
      {sources.map((s) => {
        const href = sourceHref(s)
        const text = `${entityName(s.entity_type)} · ${maskIds(s.reference)} (v${s.version})`
        return (
          <li key={`${s.entity_type}:${s.entity_id}:${s.version}`}>
            {href ? (
              <Link className="text-brand hover:underline" to={href}>
                {text}
              </Link>
            ) : (
              text
            )}
          </li>
        )
      })}
    </ul>
  )
}
