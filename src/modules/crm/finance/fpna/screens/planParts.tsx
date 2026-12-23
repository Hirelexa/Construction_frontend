import type { rc4 } from '@shared/api/planning'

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
