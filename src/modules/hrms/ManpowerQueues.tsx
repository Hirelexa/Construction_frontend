import { useState, type ReactNode } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Segmented,
  Text,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { ListShimmer } from './TableShimmer'
import {
  decideRequisition,
  decideTransfer,
  listRequisitions,
  listTransfers,
  MODE_LABEL,
  PRIORITY_LABEL,
  type Requisition,
  type RequisitionStatus,
  type Transfer,
  type TransferStatus,
} from './manpowerApi'
import { Problem } from './ui'

const REQUISITION_TONE: Record<RequisitionStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'info',
  rejected: 'danger',
  fulfilled: 'success',
  cancelled: 'neutral',
}
const TRANSFER_TONE: Record<TransferStatus, BadgeTone> = {
  requested: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}
const REQUISITION_DONE: Record<string, string> = {
  approve: 'Request approved.',
  reject: 'Request rejected.',
  fulfil: 'Request marked fulfilled.',
  cancel: 'Request cancelled.',
}
const PRIORITY_TONE = { low: 'neutral', medium: 'info', high: 'warning', urgent: 'danger' } as const

type Action = { key: string; label: string; variant?: 'primary' | 'danger'; noteRequired?: boolean }

/** The action buttons of one row; each opens a note box (required to reject, optional otherwise). */
function Decide({
  actions,
  onDecide,
}: {
  actions: Action[]
  onDecide: (action: string, note: string) => Promise<void>
}) {
  const [picked, setPicked] = useState<Action | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  if (actions.length === 0) return null
  if (!picked) {
    return (
      <div className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button key={a.key} size="sm" variant={a.variant} onClick={() => setPicked(a)}>
            {a.label}
          </Button>
        ))}
      </div>
    )
  }
  return (
    <form
      className="mt-2 flex w-full flex-wrap items-center gap-2"
      onSubmit={async (event) => {
        event.preventDefault()
        setBusy(true)
        try {
          await onDecide(picked.key, note.trim())
          setPicked(null)
          setNote('')
        } finally {
          setBusy(false)
        }
      }}
    >
      <Input
        aria-label={`Note for ${picked.label.toLowerCase()}`}
        placeholder={picked.noteRequired ? 'Why? (required)' : 'Note (optional)'}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        required={picked.noteRequired}
        className="max-w-[420px]"
      />
      <Button type="submit" size="sm" variant={picked.variant ?? 'primary'} disabled={busy}>
        Confirm {picked.label.toLowerCase()}
      </Button>
      <Button type="button" size="sm" onClick={() => setPicked(null)}>
        Back
      </Button>
    </form>
  )
}

function Queue<T extends { id: string }>({
  title,
  empty,
  loading,
  error,
  rows,
  filters,
  filter,
  onFilter,
  render,
}: {
  title: string
  empty: string
  loading: boolean
  error: unknown
  rows: T[] | undefined
  filters: { id: string; label: string }[]
  filter: string
  onFilter: (value: string) => void
  render: (row: T) => ReactNode
}) {
  return (
    <div className="flex flex-col gap-3">
      <Segmented
        label={`${title} status`}
        options={filters}
        value={filter}
        onChange={onFilter}
        className="self-start"
      />
      {error !== undefined && error !== null ? (
        <Problem>{errorMessage(error)}</Problem>
      ) : loading && !rows ? (
        <ListShimmer label={`Loading ${title.toLowerCase()}`} rows={3} />
      ) : !rows || rows.length === 0 ? (
        <EmptyState title={`No ${title.toLowerCase()}`} description={empty} />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.id} className="px-4 py-3">
                {render(row)}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

/**
 * Manpower requests (SITE-006). HR (``canDecide``) approves, rejects with a reason, and marks an
 * approved request fulfilled. The requester may cancel an open request (``canCancel``, and the
 * server's ``can_cancel`` says the row is theirs).
 */
export function RequisitionQueue({
  canDecide,
  canCancel = false,
  revision = 0,
}: {
  canDecide: boolean
  canCancel?: boolean
  revision?: number
}) {
  const toast = useToast()
  const [filter, setFilter] = useState<string>(canDecide ? 'pending' : 'all')
  const [own, setOwn] = useState(0)
  const list = useAsync(`hrms:manpower:reqs:${filter}:${revision}:${own}`, () =>
    listRequisitions(filter === 'all' ? undefined : (filter as RequisitionStatus)),
  )
  const decide = async (row: Requisition, action: string, note: string) => {
    try {
      await decideRequisition(row.id, action as 'approve', note)
      toast(REQUISITION_DONE[action] ?? 'Done.')
      setOwn((n) => n + 1)
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  const actions = (row: Requisition): Action[] => {
    const out: Action[] = []
    if (canDecide && row.status === 'pending') {
      out.push({ key: 'approve', label: 'Approve', variant: 'primary' })
      out.push({ key: 'reject', label: 'Reject', variant: 'danger', noteRequired: true })
    }
    if (canDecide && row.status === 'approved') {
      out.push({ key: 'fulfil', label: 'Mark fulfilled', variant: 'primary' })
    }
    if (
      (canDecide || (canCancel && row.can_cancel)) &&
      (row.status === 'pending' || row.status === 'approved')
    ) {
      out.push({ key: 'cancel', label: 'Cancel' })
    }
    return out
  }
  return (
    <Queue<Requisition>
      title="Manpower requests"
      empty="When a site manager asks for more workers, the request appears here."
      loading={list.data === undefined}
      error={list.error}
      rows={list.data?.items}
      filter={filter}
      onFilter={setFilter}
      filters={[
        { id: 'pending', label: 'Pending' },
        { id: 'approved', label: 'Approved' },
        { id: 'fulfilled', label: 'Fulfilled' },
        { id: 'rejected', label: 'Rejected' },
        { id: 'all', label: 'All' },
      ]}
      render={(row) => (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div>
                {row.required_count} × {row.trade_name}
                {row.skill_level ? ` (${row.skill_level})` : ''}
                <span className="text-foreground-muted">
                  {' '}
                  · {row.project_name}
                  {` · ${row.work_site_name}`}
                </span>
              </div>
              <Text variant="caption" tone="muted">
                From {fmtDayYear(row.needed_from)} for {row.duration_days} days ·{' '}
                {MODE_LABEL[row.fulfillment_mode]}
                {row.activity_name ? ` · ${row.activity_name}` : ''}
              </Text>
              <p className="mt-1 text-body text-foreground-body">{row.justification}</p>
              {row.decision_note && (
                <p className="mt-1 text-caption text-foreground-muted">Note: {row.decision_note}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={PRIORITY_TONE[row.priority]}>{PRIORITY_LABEL[row.priority]}</Badge>
              <Badge tone={REQUISITION_TONE[row.status]}>{row.status}</Badge>
            </div>
          </div>
          <div className="mt-2">
            <Decide actions={actions(row)} onDecide={(action, note) => decide(row, action, note)} />
          </div>
        </>
      )}
    />
  )
}

/**
 * Worker transfers (SITE-007). HR approves (the old deployment ends the day before, the new one
 * starts on the transfer date) or rejects with a reason. The requester may cancel an open one.
 */
export function TransferQueue({
  canDecide,
  canCancel = false,
  revision = 0,
  onDecided,
}: {
  canDecide: boolean
  canCancel?: boolean
  revision?: number
  onDecided?: () => void
}) {
  const toast = useToast()
  const [filter, setFilter] = useState<string>(canDecide ? 'requested' : 'all')
  const [own, setOwn] = useState(0)
  const list = useAsync(`hrms:manpower:transfers:${filter}:${revision}:${own}`, () =>
    listTransfers(filter === 'all' ? undefined : (filter as TransferStatus)),
  )
  const decide = async (row: Transfer, action: string, note: string) => {
    try {
      await decideTransfer(row.id, action as 'approve', note)
      toast(
        action === 'approve'
          ? 'Transfer approved. The deployments have been updated.'
          : action === 'reject'
            ? 'Transfer rejected.'
            : 'Transfer cancelled.',
      )
      setOwn((n) => n + 1)
      onDecided?.()
    } catch (error) {
      toast(errorMessage(error))
    }
  }
  const actions = (row: Transfer): Action[] => {
    if (row.status !== 'requested') return []
    const out: Action[] = []
    if (canDecide) {
      out.push({ key: 'approve', label: 'Approve', variant: 'primary' })
      out.push({ key: 'reject', label: 'Reject', variant: 'danger', noteRequired: true })
    }
    if (canDecide || (canCancel && row.can_cancel)) out.push({ key: 'cancel', label: 'Cancel' })
    return out
  }
  const place = (project: string, site: string) => `${project} · ${site}`
  return (
    <Queue<Transfer>
      title="Transfers"
      empty="When a site manager asks to move a deployed worker, the request appears here."
      loading={list.data === undefined}
      error={list.error}
      rows={list.data?.items}
      filter={filter}
      onFilter={setFilter}
      filters={[
        { id: 'requested', label: 'Requested' },
        { id: 'approved', label: 'Approved' },
        { id: 'rejected', label: 'Rejected' },
        { id: 'all', label: 'All' },
      ]}
      render={(row) => (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div>
                {row.worker_name} · {row.worker_code}
              </div>
              <Text variant="caption" tone="muted">
                {place(row.from_project_name, row.from_site_name)} ({row.from_work_order_no}) →{' '}
                {place(row.to_project_name, row.to_site_name)} ({row.to_work_order_no}) · from{' '}
                {fmtDayYear(row.effective_date)}
              </Text>
              <p className="mt-1 text-body text-foreground-body">{row.reason}</p>
              {row.decision_note && (
                <p className="mt-1 text-caption text-foreground-muted">Note: {row.decision_note}</p>
              )}
            </div>
            <Badge tone={TRANSFER_TONE[row.status]}>{row.status}</Badge>
          </div>
          <div className="mt-2">
            <Decide actions={actions(row)} onDecide={(action, note) => decide(row, action, note)} />
          </div>
        </>
      )}
    />
  )
}
