import { useState } from 'react'
import { Button, FormField, Input, Modal, Select, Textarea } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  bulkAction,
  runStatusAction,
  type BulkActionName,
  type BulkRequest,
  type BulkResult,
  type Partner,
  type PartnerFilter,
  type Person,
  type StatusAction,
} from './api'
import { PersonSelect } from './fields'
import { ACTION_LABEL, BULK_LABEL, NEEDS_REASON } from './format'

const CONFIRM: Record<StatusAction, string> = {
  approve:
    'The partner becomes active and can be attributed leads and bookings. A PAN and bank details must be on record.',
  suspend:
    'A suspended partner cannot be attributed new leads or bookings. Commissions already earned continue to their payment.',
  reactivate: 'The partner becomes active again and can be attributed new leads and bookings.',
  terminate:
    'This is final: a terminated partner cannot be edited, reactivated or empanelled. Commissions already earned continue to their payment.',
}

/** Confirm one status change, asking for the reason when the action needs one. */
export function StatusActionModal({
  partner,
  action,
  onClose,
  onDone,
}: {
  partner: { id: string; name: string; code: string }
  action: StatusAction | null
  onClose: () => void
  onDone: (updated: Partner) => void
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (!action) return null
  const needsReason = NEEDS_REASON.has(action)
  const valid = !needsReason || (reason.trim().length > 0 && reason.trim().length <= 300)

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      onDone(await runStatusAction(partner.id, action, needsReason ? reason : undefined))
      setReason('')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={`${ACTION_LABEL[action]} ${partner.name}?`}
      subtitle={partner.code}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!valid || busy} onClick={() => void submit()}>
            {busy ? 'Working…' : ACTION_LABEL[action]}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body text-foreground-body">{CONFIRM[action]}</p>
        {needsReason && (
          <FormField label="Reason" required>
            <Textarea
              aria-label="Reason"
              maxLength={300}
              placeholder="Recorded on the partner and in the audit log"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
        )}
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}

/**
 * One bulk action, on the selected rows or on every partner matching the filters. The server
 * applies it where it can and says why it skipped the rest; skipped rows are listed here.
 */
export function BulkActionModal({
  action,
  ids,
  count,
  filter,
  labels,
  people,
  onClose,
  onDone,
}: {
  action: BulkActionName | null
  /** The selected rows, or null for everything matching `filter`. */
  ids: string[] | null
  count: number
  filter: PartnerFilter
  labels: string[]
  people: Person[]
  onClose: () => void
  onDone: (result: BulkResult) => void
}) {
  const [label, setLabel] = useState('')
  const [manager, setManager] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<BulkResult | null>(null)
  if (!action) return null

  const close = () => {
    setLabel('')
    setManager('')
    setReason('')
    setError('')
    setResult(null)
    onClose()
  }
  const trimmed = label.trim()
  const valid =
    action === 'add_label' || action === 'remove_label'
      ? trimmed.length > 0 && trimmed.length <= 40 && !trimmed.includes(',')
      : action === 'assign_source_manager'
        ? manager !== ''
        : action === 'suspend'
          ? reason.trim().length > 0
          : true

  const submit = async () => {
    setBusy(true)
    setError('')
    const req: BulkRequest = { action, ids, filter }
    if (action === 'add_label' || action === 'remove_label') req.label = trimmed
    if (action === 'assign_source_manager') {
      req.managerId = manager === 'none' ? null : manager
    }
    if (action === 'suspend') req.reason = reason.trim()
    try {
      const out = await bulkAction(req)
      onDone(out)
      if (out.skipped === 0) close()
      else setResult(out)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const scope = ids
    ? `${count} selected partner${count === 1 ? '' : 's'}`
    : `all ${count} matching partners`

  return (
    <Modal
      open
      title={BULK_LABEL[action]}
      subtitle={result ? 'Done' : `Applies to ${scope}`}
      onClose={close}
      footer={
        result ? (
          <Button variant="primary" onClick={close}>
            Done
          </Button>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" disabled={!valid || busy} onClick={() => void submit()}>
              {busy ? 'Working…' : BULK_LABEL[action]}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-3">
          <p className="text-body text-foreground-body">
            {result.changed} changed, {result.skipped} skipped.
          </p>
          <ul className="thin-scroll flex max-h-[280px] flex-col gap-1 overflow-y-auto">
            {result.skippedPartners.map((s) => (
              <li
                key={s.id}
                className="flex items-start justify-between gap-3 rounded-control border border-line px-3 py-2 text-body"
              >
                <span className="font-semibold">{s.code ?? 'Unknown'}</span>
                <span className="text-right text-foreground-muted">{s.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {action === 'add_label' && (
            <FormField label="Label" required>
              <Input
                aria-label="Label"
                list="partner-label-options"
                maxLength={40}
                placeholder="For example Top performer"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
              <datalist id="partner-label-options">
                {labels.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </FormField>
          )}
          {action === 'remove_label' && (
            <FormField label="Label" required>
              <Select
                aria-label="Label"
                placeholder="Choose a label"
                options={labels}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </FormField>
          )}
          {action === 'assign_source_manager' && (
            <FormField label="Source manager" required>
              <PersonSelect
                label="Source manager"
                emptyLabel="No source manager (unassign)"
                people={people}
                value={manager}
                onChange={setManager}
              />
            </FormField>
          )}
          {action === 'suspend' && (
            <>
              <p className="text-body text-foreground-body">
                Only active partners are suspended; the others are skipped.
              </p>
              <FormField label="Reason" required>
                <Textarea
                  aria-label="Reason"
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </FormField>
            </>
          )}
          {action === 'reactivate' && (
            <p className="text-body text-foreground-body">
              Suspended partners become active again; the others are skipped.
            </p>
          )}
          {error && (
            <p role="alert" className="text-body text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  )
}
