import { useState } from 'react'
import { Button, Input, Modal, MultiSelect } from '@shared/components'
import { useDb } from '../store'
import type { BulkAction } from './listTypes'

type Props = {
  action: BulkAction | null
  count: number
  onClose: () => void
  onApply: (action: BulkAction, value: string[]) => void
}

/** One modal that renders the right control for any bulk action. */
export default function BulkActionModal({ action, count, onClose, onApply }: Props) {
  const db = useDb()
  const [value, setValue] = useState<string[]>([])
  if (!action) return null
  const c = action.control
  const needsValue = c.kind !== 'none'
  const ready = !needsValue || value.some((v) => v.trim() !== '')

  return (
    <Modal
      closeOnBackdrop={!action.danger}
      open
      title={action.label}
      subtitle={`Applies to ${count} selected`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready} onClick={() => onApply(action, value)}>
            {action.danger ? `${action.confirmLabel ?? 'Delete'} (${count})` : 'Apply'}
          </Button>
        </>
      }
    >
      {c.kind === 'none' && (
        <p className="text-body">
          {action.danger
            ? `Permanently delete ${count} selected rows? This cannot be undone.`
            : `Apply to ${count} rows?`}
        </p>
      )}
      {c.kind === 'user' && (
        <MultiSelect
          single
          options={db.users.map((u) => u.name)}
          value={value}
          onChange={setValue}
          searchPlaceholder="Search users"
        />
      )}
      {c.kind === 'enum' && (
        <MultiSelect
          single={!c.multi}
          options={c.options}
          value={value}
          onChange={setValue}
          searchPlaceholder={`Search ${c.label.toLowerCase()}`}
        />
      )}
      {c.kind === 'text' && (
        <Input
          aria-label={c.label}
          placeholder={c.label}
          value={value[0] ?? ''}
          onChange={(e) => setValue([e.target.value])}
        />
      )}
    </Modal>
  )
}
