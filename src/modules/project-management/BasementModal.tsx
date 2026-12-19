import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, Modal, useToast } from '@shared/components'
import type { ApiTower } from '@modules/crm/inventory/api'
import { towerLabel } from '@shared/utils/format'
import { changeTower } from './managementApi'

type Props = {
  /** The tower getting one more basement, or null while the dialog is closed. */
  tower: ApiTower | null
  projectId: string
  onClose: () => void
  /** Called once the level is added, so the elevation and the 3D view follow. */
  onDone: () => void
}

/** Asks before adding the next basement level (B1, B2 ...) under a tower. */
export default function BasementModal({ tower, projectId, onClose, onDone }: Props) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (!tower) return null
  const next = (tower.parking_levels ?? 0) + 1

  async function add(target: ApiTower) {
    setBusy(true)
    try {
      await changeTower(projectId, target.id, { parking_levels: next })
      toast(`Basement B${next} added to ${towerLabel(target.name)}.`)
      onDone()
      onClose()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Add basement B${next}?`}
      subtitle={`${towerLabel(tower.name)} · ${next - 1} ${next - 1 === 1 ? 'basement' : 'basements'} now`}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void add(tower)} disabled={busy}>
            {busy ? 'Adding…' : `Add B${next}`}
          </Button>
        </>
      }
    >
      <p className="text-body text-foreground-muted">
        B{next} goes under the lowest basement and starts with no parking bays. Add the bays from
        Edit parking, or in the Parking tab.
      </p>
    </Modal>
  )
}
