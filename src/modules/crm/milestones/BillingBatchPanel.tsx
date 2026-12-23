import { useEffect, useRef, useState } from 'react'
import { Badge, Button, Card, FormField, Modal, Textarea, useToast } from '@shared/components'
import { IntentKeys, actionPermission, billing, type BillingBatch } from '@shared/api/planning'
import { QueryBoundary, isBackendId, usePlanningCan, useRc2Query } from '@shared/planning'
import { ACTION_DONE, ACTION_LABEL, STATUS_LABEL, statusTone, useCommand } from './billing'
import type { BatchAction } from './billing'
import BillingLines from './BillingLines'
import BillingProblem from './BillingProblem'

const NEEDS_REASON: ReadonlySet<string> = new Set(['return', 'reject'])

/** One billing batch, opened by its ID, with the decisions this person may take on it. */
export default function BillingBatchPanel({
  projectId,
  batchId,
  initial,
  onChanged,
  onClose,
}: {
  projectId: string
  batchId: string
  /** The batch as the server just returned it (after creating it), to show without asking again. */
  initial: BillingBatch | null
  onChanged: () => void
  onClose: () => void
}) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const heading = useRef<HTMLHeadingElement>(null)
  const command = useCommand()
  const [answered, setAnswered] = useState<BillingBatch | null>(initial)
  const [acting, setActing] = useState<BatchAction | null>(null)
  const [reason, setReason] = useState('')
  // Other people decide on the batch, so opening it always asks the server.
  const [visit] = useState(() => crypto.randomUUID())
  const valid = isBackendId(batchId)
  const q = useRc2Query(
    `billing-batch:${projectId}:${batchId}:${visit}`,
    () => billing.get(projectId, batchId),
    valid && !answered,
  )
  const batch = answered ?? q.data
  const missing = !answered && (!valid || (q.status === 'denied' && q.error.status === 404))

  // Opened from a list row further down or from a link: bring it into view.
  useEffect(() => heading.current?.focus(), [])

  const reload = () => {
    command.clear()
    setAnswered(null)
    q.reload()
    onChanged()
  }
  const act = (action: BatchAction, why = '') =>
    batch &&
    void command.run(async () => {
      const intent = `${batch.id}:${action}`
      const body = {
        action,
        expected_version: batch.version,
        source_digest: batch.source_digest,
        ...(why ? { reason: why.trim() } : {}),
        ...(['approve', 'return', 'reject'].includes(action) && batch.approval_request_id
          ? { approval_request_id: batch.approval_request_id }
          : {}),
      }
      setActing(null)
      setAnswered(await billing.act(projectId, keys.current.keyFor(intent, body), batch.id, body))
      keys.current.settle(intent)
      setReason('')
      toast(ACTION_DONE[action])
      onChanged()
    })

  // The server refuses a rejection that does not name the approval request, so a batch that was
  // never submitted offers none.
  const actions = (batch?.allowed_actions ?? []).filter(
    (a): a is BatchAction =>
      a in ACTION_LABEL &&
      can(actionPermission('billing', a)) &&
      (a !== 'reject' || Boolean(batch?.approval_request_id)),
  )

  return (
    <section aria-label="Billing batch" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 ref={heading} tabIndex={-1} className="text-subheading outline-none">
            Billing batch{valid ? ` ${batchId.slice(0, 8)}` : ''}
          </h2>
          {batch && <Badge tone={statusTone(batch.status)}>{STATUS_LABEL[batch.status]}</Badge>}
        </div>
        <Button size="sm" onClick={onClose}>
          Close batch
        </Button>
      </div>
      {missing ? (
        <Card>
          <p role="alert" className="text-body">
            This billing batch was not found in this project. The link may be incomplete, or the
            batch may belong to another project. Choose a batch from the list below.
          </p>
        </Card>
      ) : batch ? (
        <>
          <BillingLines projectId={projectId} figures={batch} />
          <BillingProblem
            problem={command.problem}
            onStale={
              <>
                <Button size="sm" onClick={reload}>
                  Reload batch
                </Button>
                <span>If the amounts themselves changed, make a new preview and batch.</span>
              </>
            }
          />
          {actions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {actions.map((a) => (
                <Button
                  key={a}
                  size="sm"
                  variant={a === 'issue' ? 'primary' : 'outline'}
                  disabled={command.busy}
                  onClick={() => (NEEDS_REASON.has(a) ? setActing(a) : act(a))}
                >
                  {ACTION_LABEL[a]}
                </Button>
              ))}
            </div>
          ) : (
            batch.status === 'submitted' && (
              <p className="text-caption text-foreground-muted">
                Waiting for an approver. The person who submitted a batch cannot approve it.
              </p>
            )
          )}
          {batch.status === 'partial' && (
            <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body">
              Some rows were not issued. The rows with an invoice link are done; the others show why
              they stopped. Issuing again continues only the remaining rows.
            </p>
          )}
        </>
      ) : (
        <QueryBoundary query={q} what="Billing batch" operations={['getBillingBatch']}>
          {() => null}
        </QueryBoundary>
      )}
      <Modal
        open={acting !== null}
        onClose={() => setActing(null)}
        title={acting === 'reject' ? 'Reject batch' : 'Send batch back'}
        footer={
          <>
            <Button onClick={() => setActing(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={reason.trim().length < 3 || command.busy}
              onClick={() => acting && act(acting, reason)}
            >
              Confirm
            </Button>
          </>
        }
      >
        <FormField label="Reason (3–300 characters)" required>
          <Textarea maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      </Modal>
    </section>
  )
}
