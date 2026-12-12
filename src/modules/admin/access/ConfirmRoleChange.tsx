import { Button, Modal } from '@shared/components'

/** A role change picked in a list, waiting for the admin to confirm it. */
export type PendingRoleChange = {
  person: string
  from: string
  to: string
  /** Where the role applies, for the text: "CRM", "HRMS", "the organization". */
  where: string
  apply: () => void
}

/**
 * Asks before a role changes: picking a role in a list only opens this, and nothing is sent until
 * "Change role". Cancel (or Esc) leaves the role as it was.
 */
export default function ConfirmRoleChange({
  pending,
  busy = false,
  onClose,
}: {
  pending: PendingRoleChange | null
  busy?: boolean
  onClose: () => void
}) {
  return (
    <Modal
      open={pending !== null}
      title="Change role?"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => {
              if (!pending) return
              onClose()
              pending.apply()
            }}
          >
            Change role
          </Button>
        </div>
      }
    >
      {pending && (
        <p className="text-body">
          Change <strong>{pending.person}</strong>&apos;s role in {pending.where} from{' '}
          <strong>{pending.from || 'Unassigned'}</strong> to <strong>{pending.to}</strong>? What
          they can do changes on their next request.
        </p>
      )}
    </Modal>
  )
}
