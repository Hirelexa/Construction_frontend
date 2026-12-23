import { useState } from 'react'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, useToast } from '@shared/components'
import { cn } from '@shared/utils/cn'
import {
  createDefaultWorkflows,
  loadWorkflowReadiness,
  type WorkflowReadiness,
} from './workflowReadinessApi'

const KIND: Record<WorkflowReadiness['subject_type'], string> = {
  billing_batch: 'Billing batches',
  refund_request: 'Refunds',
}
/** Not for this person, or a server without this check (405: it reads "readiness" as an id). */
const HIDDEN = [403, 404, 405]

const stateOf = (item: WorkflowReadiness): string => {
  if (item.ready) return 'Ready'
  if (item.workflow_id === null) return 'No approval workflow'
  return item.workflow_status === 'draft' ? 'Workflow is a draft' : 'Not ready'
}

type Props = {
  projectId: string
  /** Changes whenever a workflow or a level was saved, to ask again. */
  version: number
  canManage: boolean
  onCreated: () => void
}

/** Whether billing batches and refunds can be submitted, and the button that sets them up. */
export default function WorkflowReadinessNotice({
  projectId,
  version,
  canManage,
  onCreated,
}: Props) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const { data: items, error } = useAsync(`workflow-readiness:${projectId}:${version}`, () =>
    loadWorkflowReadiness(projectId),
  )

  if (error !== undefined) {
    if (error instanceof ApiError && HIDDEN.includes(error.status)) return null
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not check the billing and refund approvals. {errorMessage(error)}
      </p>
    )
  }
  if (!items || items.every((i) => i.ready && !i.message)) return null

  const missing = items.some((i) => i.workflow_id === null)
  const vacant = items.some(
    (i) => i.workflow_id !== null && i.approver_roles.length > 0 && i.approver_count === 0,
  )

  const create = async () => {
    setBusy(true)
    setProblem(undefined)
    try {
      const created = (await createDefaultWorkflows(projectId)).filter((i) => i.created)
      toast(
        created.length > 0
          ? `Default ${created.length === 1 ? 'workflow' : 'workflows'} created: ${created.map((i) => KIND[i.subject_type]).join(', ')}`
          : 'Nothing to create: the workflows already exist',
      )
      onCreated()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="flex flex-col gap-2">
      <h3 className="text-subheading">Billing and refund approvals</h3>
      <ul aria-label="Billing and refund approvals" className="flex flex-col gap-1">
        {items.map((item) => {
          const Icon = item.ready ? CheckCircle2 : AlertTriangle
          return (
            <li
              key={item.subject_type}
              className="flex items-start gap-2 text-body text-foreground-body"
            >
              <Icon
                size={16}
                aria-hidden="true"
                className={cn('mt-[3px] shrink-0', item.ready ? 'text-success' : 'text-warning')}
              />
              <span>
                <strong>{KIND[item.subject_type] ?? item.subject_type}</strong>: {stateOf(item)}
                {item.message && (
                  <span className="block text-caption text-foreground-muted">{item.message}</span>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      {vacant && (
        <p className="text-body">
          <Link to="/project-management/team" className="text-brand underline">
            Add an approver in Project Team
          </Link>
        </p>
      )}
      {missing && canManage && (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="primary" disabled={busy} onClick={() => void create()}>
            {busy ? 'Creating…' : 'Create default workflows'}
          </Button>
          <p className="min-w-0 flex-1 text-caption text-foreground-muted">
            One approval level, by the Project Manager. The person who submits can never approve it.
          </p>
        </div>
      )}
      {problem && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          {problem}
        </p>
      )}
    </Card>
  )
}
