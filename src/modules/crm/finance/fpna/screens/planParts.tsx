import type { rc4 } from '@shared/api/planning'
import { useFpna } from '../fpnaState'
import { SPANS_OTHERS, deptView, type DeptView } from '../unusedModel'

/** Says plainly what a budget version is: a proposal, or spending authority. */
export function PlanVersionStrip({ plan }: { plan: rc4.Rc4Plan }) {
  const authority = plan.status === 'active'
  return (
    <p
      role="status"
      className={`rounded-control px-3 py-2 text-caption ${authority ? 'bg-success-soft text-success' : 'bg-info-soft text-foreground-body'}`}
    >
      {authority
        ? `Version ${plan.version} is the active budget: it is the spending authority.`
        : plan.status === 'approved'
          ? `Version ${plan.version} is approved but not active yet: it is not spending authority until it is activated.`
          : `Version ${plan.version} is a ${plan.status} proposal. It is not spending authority until it is approved and activated.`}
      {plan.previous_id
        ? ` It revises an earlier version${plan.revision_reason ? `: ${plan.revision_reason}` : ''}.`
        : ''}
    </p>
  )
}

/** Whether the signed-in person is limited to some departments, from the server's own answer (`scope/me`). */
export const useDeptView = (): DeptView => deptView(useFpna().limit)

/**
 * For a department-limited person: the server returns only their departments' lines, and every total, the overview
 * and the utilization cover those lines only.
 */
export function DeptLimitNote({ className = '' }: { className?: string }) {
  const d = useDeptView()
  if (!d.limited) return null
  return (
    <p
      role="note"
      className={`rounded-control bg-info-soft px-3 py-2 text-caption text-foreground-body ${className}`}
    >
      You see only your departments' lines
      {d.names.length ? ` (${d.names.join(', ')})` : ''}; the total covers those lines.
    </p>
  )
}

/** In place of a 404 a limited person gets for a budget that also holds other departments' lines. */
export function SpansOthersNote({ what }: { what?: string }) {
  return (
    <p
      role="status"
      className="rounded-control bg-neutral-soft px-3 py-2 text-body text-foreground-muted"
    >
      {what ? `${what}: ` : ''}
      {SPANS_OTHERS}
    </p>
  )
}
