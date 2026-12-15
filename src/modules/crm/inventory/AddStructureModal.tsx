import { Modal } from '@shared/components'
import StructureStep from '../../setup/StructureStep'

type Props = {
  open: boolean
  onClose: () => void
  projectId: string
  onDone: () => void | Promise<void>
}

/** Modal wrapper around StructureStep so admins/managers can add flat types and towers from Inventory. */
export default function AddStructureModal({ open, onClose, projectId, onDone }: Props) {
  if (!open) return null
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add flat types & towers"
      subtitle="Define flat types (including bedrooms) and generate towers and flats for this project."
    >
      <div className="max-h-[72vh] overflow-y-auto pr-1">
        <StructureStep
          projectId={projectId}
          onDone={() => {
            onClose()
            void onDone()
          }}
        />
      </div>
    </Modal>
  )
}
