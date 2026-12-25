import { useRef, useState, type ReactNode } from 'react'
import { Button, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, isPending, isStaleVersion } from '@shared/api/planning'

/**
 * One command in a dialog. The idempotency key is minted per intent+body and reused when the same
 * command is retried after a network failure; a changed body gets a fresh key. A 409 stale version
 * asks the person to reload instead of overwriting someone else's change.
 */
export default function ActionDialog({
  title,
  subtitle,
  intent,
  body,
  run,
  canConfirm = true,
  confirmLabel = 'Confirm',
  doneMessage = 'Done',
  danger,
  describeError,
  onClose,
  onDone,
  children,
}: {
  title: string
  subtitle?: string
  intent: string
  body: unknown
  run: (key: string) => Promise<unknown>
  canConfirm?: boolean
  confirmLabel?: string
  doneMessage?: string
  danger?: boolean
  /** Clearer wording for refusals this command knows about; the form stays open with what was entered. */
  describeError?: (e: unknown) => string | null
  onClose: () => void
  onDone: () => void
  children?: ReactNode
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const go = async () => {
    setBusy(true)
    setError(null)
    try {
      await run(keys.current.keyFor(intent, body))
      keys.current.settle(intent)
      toast(doneMessage)
      onDone()
    } catch (e) {
      setError(
        isStaleVersion(e)
          ? 'This record changed on the server. Close this and reload before acting again.'
          : isPending(e)
            ? 'The server has not confirmed this action yet.'
            : (describeError?.(e) ?? errorMessage(e)),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={busy || !canConfirm}
            onClick={go}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">{children}</div>
      {error && (
        <p role="alert" className="mt-3 text-body text-danger">
          {error}
        </p>
      )}
    </Modal>
  )
}
