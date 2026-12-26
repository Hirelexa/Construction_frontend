import { useRef, useState } from 'react'
import { Button, FormField, Input, Modal, Textarea, useToast } from '@shared/components'
import { IntentKeys } from '@shared/api/planning'
import { ApiError } from '@shared/api/client'
import { docs, type ActionBodyOf, type DocKind, type RecordOf } from './api'
import { NEEDS_APPROVAL_ID, NEEDS_EFFECTIVE_ON, useAccess } from './context'
import { actionLabel, today } from './format'
import { invalidateProcurement } from './query'
import { describeError, RequestId } from './ui'

const DANGER = new Set(['reject', 'cancel', 'reverse', 'suspend', 'request_cancel', 'request_reversal', 'withdraw', 'dispute'])

/** Plain words for what one action does, shown in its dialog. */
const EFFECT: Record<string, string> = {
  submit: 'Sends this version for review. It cannot be edited while under review.',
  approve: 'Records your decision on the open review. A final approval may reserve or convert budget, as the preview showed.',
  return: 'Sends it back to the preparer for changes; any reservation it held is released.',
  reject: 'Ends the review with a rejection; any reservation it held is released.',
  cancel: 'Cancels it. After approval this needs the open cancellation request.',
  request_cancel: 'Asks for cancellation; another person decides. The original stays effective until then.',
  request_reversal: 'Asks for a reversal from the given date; another person decides. The original stays effective until then.',
  reverse: 'Reverses the posted document with compensating records from the given date. History is kept.',
  post: 'Posts it. Stock, payables and budget move as the preview showed.',
  issue: 'Issues it internally and saves an immutable revision. Nothing is emailed to suppliers.',
  close: 'Closes it; remaining quantities are disposed as recorded.',
  activate: 'Makes the approved version effective.',
  suspend: 'Suspends it; dependent work is held.',
  schedule: 'Schedules the approved payment. No money is sent from this system.',
  dispute: 'Marks the invoice as disputed; its balance is frozen until resolved.',
  resolve: 'Resolves the dispute with the recorded evidence.',
  withdraw: 'Withdraws the quotation.',
}

/**
 * The actions one record allows, as buttons. Each is offered only when the server lists it in `record.actions`, the person
 * holds its exact key (x-action-permissions) and, for a decision, did not prepare the record. A refused one is shown disabled
 * with the reason. One click opens one dialog that calls exactly one operation, never approve by default.
 */
export function ActionBar<K extends DocKind>({
  kind,
  record,
  onDone,
  extra,
  hide = [],
  only,
}: {
  kind: K
  record: RecordOf<K>
  onDone: (r: RecordOf<K>) => void
  /** Fields some actions need beyond reason (invoice post: match_digest). */
  extra?: Partial<Record<string, Partial<ActionBodyOf<K>>>>
  hide?: readonly string[]
  only?: readonly string[]
}) {
  const { canAction } = useAccess()
  const [open, setOpen] = useState<string | null>(null)
  const listed = record.actions.filter((a) => !hide.includes(a) && (!only || only.includes(a)))
  if (listed.length === 0) return null
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Actions">
      {listed.map((a) => {
        const v = canAction(kind, record, a)
        return (
          <Button
            key={a}
            size="sm"
            variant={a === 'approve' || a === 'post' || a === 'issue' ? 'primary' : DANGER.has(a) ? 'danger' : 'outline'}
            disabled={!v.ok}
            title={v.reason ?? undefined}
            onClick={() => setOpen(a)}
          >
            {actionLabel(a)}
          </Button>
        )
      })}
      {listed.some((a) => !canAction(kind, record, a).ok) && (
        <p className="w-full text-caption text-foreground-muted">
          {listed
            .map((a) => [a, canAction(kind, record, a).reason] as const)
            .filter(([, r]) => r)
            .map(([a, r]) => `${actionLabel(a)}: ${r}`)
            .join(' · ')}
        </p>
      )}
      {open && (
        <ActionDialog
          kind={kind}
          record={record}
          action={open}
          extra={extra?.[open]}
          onClose={() => setOpen(null)}
          onDone={(r) => {
            setOpen(null)
            onDone(r)
          }}
        />
      )}
    </div>
  )
}

function ActionDialog<K extends DocKind>({
  kind,
  record,
  action,
  extra,
  onClose,
  onDone,
}: {
  kind: K
  record: RecordOf<K>
  action: string
  extra?: Partial<ActionBodyOf<K>>
  onClose: () => void
  onDone: (r: RecordOf<K>) => void
}) {
  const { projectId, ctx } = useAccess()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [reason, setReason] = useState('')
  const [effectiveOn, setEffectiveOn] = useState(today(ctx?.timezone))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [stale, setStale] = useState(false)
  const needsApproval = NEEDS_APPROVAL_ID.has(action) && record.approval_id
  const needsDate = NEEDS_EFFECTIVE_ON.has(action)
  const missingApproval = NEEDS_APPROVAL_ID.has(action) && (action === 'approve' || action === 'reject' || action === 'return') && !record.approval_id
  const body = {
    expected_version: record.version,
    action,
    reason: reason.trim(),
    ...(needsApproval ? { approval_id: record.approval_id } : {}),
    ...(needsDate ? { effective_on: effectiveOn } : {}),
    ...extra,
  } as unknown as ActionBodyOf<K>
  const intent = `${kind}:${record.id}:${record.version}:${action}`
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await docs.act(kind, projectId, keys.current.keyFor(intent, body), record.id, body)
      keys.current.settle(intent)
      invalidateProcurement()
      toast(`${actionLabel(action)}: done`)
      onDone(r)
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) setStale(true)
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  const ok = !stale && !missingApproval && reason.trim().length >= 3 && (!needsDate || Boolean(effectiveOn))
  return (
    <Modal
      open
      onClose={onClose}
      title={actionLabel(action)}
      subtitle={`${record.reference} · version ${record.version}`}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>{stale ? 'Close and reload' : 'Cancel'}</Button>
          <Button variant={DANGER.has(action) ? 'danger' : 'primary'} disabled={busy || !ok} onClick={go}>
            {busy ? 'Working…' : 'Confirm'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {EFFECT[action] && <p className="text-body">{EFFECT[action]}</p>}
        {missingApproval && (
          <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
            There is no open review assigned for this version, so no decision can be recorded.
          </p>
        )}
        {needsDate && (
          <FormField label="Effective from" required>
            <Input type="date" value={effectiveOn} min={ctx?.locked_through ?? undefined} onChange={(e) => setEffectiveOn(e.target.value)} />
          </FormField>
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
