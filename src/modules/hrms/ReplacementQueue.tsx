import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import { Badge, Button, Card, EmptyState, Input, Text, useToast } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  decideReplacement,
  loadReplacementQueue,
  reasonLabel,
  type Replacement,
} from './portals/contractor/workspaceApi'
import { replacementTone } from './portals/contractor/format'
import ListSearch from './ListSearch'
import { matchesQuery } from './search'
import { ListShimmer } from './TableShimmer'

/**
 * Contractors' requests to replace a deployed worker. HR approves or rejects; approving ends the old
 * deployment and starts the replacement's in one step. Site managers see the same list, read-only.
 */
export default function ReplacementQueue({
  canDecide,
  onDecided,
}: {
  canDecide: boolean
  onDecided: () => void
}) {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const queue = useAsync(`hrms:wf:replacements:${revision}`, () => loadReplacementQueue())
  const [search, setSearch] = useState('')

  if (queue.error !== undefined) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
        {errorMessage(queue.error)}
      </p>
    )
  }
  if (!queue.data) return <ListShimmer label="Loading replacement requests" rows={3} />
  if (queue.data.items.length === 0) {
    return (
      <EmptyState
        title="No replacement requests"
        description="When a contractor asks to replace a deployed worker, the request appears here."
      />
    )
  }

  const decide = async (row: Replacement, approve: boolean) => {
    setBusyId(row.id)
    try {
      await decideReplacement(row.id, { approve, note: note.trim() || null })
      setRejecting(null)
      setNote('')
      setRevision((n) => n + 1)
      onDecided()
      toast(
        approve ? 'Replacement approved. The deployment has been updated.' : 'Request rejected.',
      )
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusyId(null)
    }
  }

  const shown = queue.data.items.filter((row) =>
    matchesQuery(
      search,
      row.worker_name,
      row.worker_code,
      row.substitute_worker_name,
      row.substitute_worker_code,
      row.contractor_name,
      row.project_name,
      row.work_order_no,
      reasonLabel(row.reason_code),
      row.status,
    ),
  )

  return (
    <div className="flex flex-col gap-3">
      <ListSearch
        label="Search replacements"
        placeholder="Search by worker, contractor or work order"
        value={search}
        onChange={setSearch}
        matched={shown.length}
        noun="request"
      />
      {shown.length === 0 ? (
        <EmptyState
          title="No replacement requests match"
          description="Try a worker's name or code, the contractor, the project or the work order."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {shown.map((row) => (
              <li key={row.id} className="px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div>
                      {row.worker_name} · {row.worker_code}
                      <span className="text-foreground-muted">
                        {' '}
                        → {row.substitute_worker_name ?? 'no replacement named yet'}
                      </span>
                    </div>
                    <Text variant="caption" tone="muted">
                      {row.contractor_name} · {row.work_order_no} · {row.project_name} ·{' '}
                      {reasonLabel(row.reason_code)} · from {fmtDayYear(row.needed_from)}
                    </Text>
                    <p className="mt-1 text-body text-foreground-body">{row.reason}</p>
                    {row.decision_note && (
                      <p className="mt-1 text-caption text-foreground-muted">
                        Note: {row.decision_note}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={replacementTone(row.status)}>{row.status}</Badge>
                    {canDecide && row.status === 'requested' && (
                      <>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busyId === row.id}
                          onClick={() => decide(row, true)}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          disabled={busyId === row.id}
                          onClick={() => setRejecting(row.id)}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {rejecting === row.id && (
                  <form
                    className="mt-2 flex flex-wrap items-center gap-2"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void decide(row, false)
                    }}
                  >
                    <Input
                      aria-label="Reason for rejecting"
                      placeholder="Why is this being rejected?"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      minLength={3}
                      maxLength={300}
                      required
                      className="max-w-[420px]"
                    />
                    <Button type="submit" variant="danger" size="sm" disabled={busyId === row.id}>
                      Confirm rejection
                    </Button>
                    <Button type="button" size="sm" onClick={() => setRejecting(null)}>
                      Keep it open
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
