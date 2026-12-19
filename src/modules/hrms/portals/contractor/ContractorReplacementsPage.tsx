import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import { Badge, Button, Card, EmptyState, PageHeader, Text, useToast } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  cancelReplacement,
  loadMyReplacements,
  reasonLabel,
  type Replacement,
} from './workspaceApi'
import { replacementTone } from './format'
import { ErrorState, Loading } from './ui'

/** The contractor's replacement requests and where each stands with HR. */
export default function ContractorReplacementsPage() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const result = useAsync(`hrms:contractor:replacements:${revision}`, loadMyReplacements)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <Loading what="replacement requests" />

  const cancel = async (row: Replacement) => {
    setBusyId(row.id)
    try {
      await cancelReplacement(row.id)
      setRevision((n) => n + 1)
      toast('Request cancelled.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workforce"
        title="Worker replacements"
        subtitle="Ask for a deployed worker to be replaced. HR approves; the new worker starts on the date you give."
        actions={
          <Link className="text-caption font-medium text-brand" to="/hrms/contractor/work">
            Request from Work orders
          </Link>
        }
      />
      {result.data.items.length === 0 ? (
        <EmptyState
          title="No replacement requests"
          description="Open Work orders and choose Request replacement beside a deployed worker."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {result.data.items.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div>
                    {row.worker_name} · {row.worker_code}
                    {row.substitute_worker_name && (
                      <span className="text-foreground-muted"> → {row.substitute_worker_name}</span>
                    )}
                  </div>
                  <Text variant="caption" tone="muted">
                    {row.work_order_no} · {row.project_name} · {reasonLabel(row.reason_code)} · from{' '}
                    {fmtDayYear(row.needed_from)}
                  </Text>
                  <p className="mt-1 text-body text-foreground-body">{row.reason}</p>
                  {row.decision_note && (
                    <p className="mt-1 text-caption text-foreground-muted">
                      HR: {row.decision_note}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={replacementTone(row.status)}>{row.status}</Badge>
                  {row.status === 'requested' && (
                    <Button size="sm" disabled={busyId === row.id} onClick={() => cancel(row)}>
                      Cancel
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
