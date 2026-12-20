import { useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { Button, Card } from '@shared/components'
import { AddAreaModal, AddBayModal, ImportModal } from '@modules/crm/inventory/ParkingSetupModals'

type ParkingSetupProps = {
  projectId: string
  onChanged: () => void
}

/** Parking areas and bays: adding them one by one or importing a file of bays. */
export default function ParkingSetup({ projectId, onChanged }: ParkingSetupProps) {
  const [rev, setRev] = useState(0)
  const [dialog, setDialog] = useState<'area' | 'bay' | 'import' | null>(null)
  const done = () => {
    setDialog(null)
    setRev((r) => r + 1)
    onChanged()
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Parking</h3>
        <p className="text-caption text-foreground-muted">
          Set up the parking areas and bays. A tower&apos;s basement packages and the layout of each
          level are in Structure &amp; flats. Allotting a bay to a flat is done in the CRM.
        </p>
      </div>
      <Card className="flex flex-wrap items-center gap-2">
        <Button onClick={() => setDialog('area')}>
          <Plus size={14} className="mr-1.5" /> Add area
        </Button>
        <Button onClick={() => setDialog('bay')}>
          <Plus size={14} className="mr-1.5" /> Add bay
        </Button>
        <Button onClick={() => setDialog('import')}>
          <Upload size={14} className="mr-2" /> Bulk import
        </Button>
      </Card>
      <AddAreaModal
        open={dialog === 'area'}
        projectId={projectId}
        onClose={() => setDialog(null)}
        onDone={done}
      />
      <AddBayModal
        open={dialog === 'bay'}
        projectId={projectId}
        rev={rev}
        onClose={() => setDialog(null)}
        onDone={done}
      />
      <ImportModal
        open={dialog === 'import'}
        projectId={projectId}
        onClose={() => setDialog(null)}
        onDone={done}
      />
    </div>
  )
}
