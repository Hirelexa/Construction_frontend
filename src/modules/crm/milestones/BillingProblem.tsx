import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useCan } from '@shared/auth/useCan'
import { PendingNotice } from '@shared/planning'
import type { Problem } from './billing'

/** Why a billing command was refused, and what to do about it. */
export default function BillingProblem({
  problem,
  onStale,
}: {
  problem: Problem | null
  /** What to do when the record changed meanwhile (a button or a sentence). */
  onStale: ReactNode
}) {
  // Only project managers have the page where workflows are set up.
  const canSetUp = useCan('roles:manage')
  if (!problem) return null
  if (problem.kind === 'pending')
    return (
      <PendingNotice
        what="Billing"
        operations={['previewBilling', 'createBillingBatch', 'actBilling']}
      />
    )
  if (problem.kind === 'stale')
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-body"
      >
        <span>{problem.message}</span>
        {onStale}
      </div>
    )
  if (problem.kind === 'no-workflow')
    return (
      <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-body">
        {problem.message}{' '}
        {canSetUp ? (
          <>
            Add one for billing batches in{' '}
            <Link className="text-brand hover:underline" to="/project-management/workflow">
              Project management &gt; Workflow
            </Link>
            .
          </>
        ) : (
          'Ask a project manager to add one for billing batches in Project management > Workflow.'
        )}
      </p>
    )
  return (
    <p role="alert" className="text-body text-danger">
      {problem.message}
    </p>
  )
}
