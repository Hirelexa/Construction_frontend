import { useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, EmptyState } from '@shared/components'
import { loadInventory, type ApiTower } from '@modules/crm/inventory/api'
import AddStructureModal from '@modules/crm/inventory/AddStructureModal'
import ElevationGrid from '@modules/crm/inventory/ElevationGrid'
import FloorFacilityModal, { type FloorTarget } from '@modules/crm/inventory/FloorFacilityModal'
import ImportFlatsModal from '@modules/crm/inventory/ImportFlatsModal'
import ParkingCard from '@modules/crm/inventory/ParkingCard'
import TowerParkingModal from '@modules/crm/inventory/TowerParkingModal'
import BasementModal from './BasementModal'

type StructureSetupProps = {
  projectId: string
  /** Called after the structure changed, so the figures and the dot can follow. */
  onChanged: () => void
}

/**
 * The towers, floors and flats of the project and the basement parking under them, with what is
 * needed to set them up: add flat types and towers, import flats, give a tower its parking, name
 * the floors of a clubhouse and lay out each parking level. The Inventory pages only show them.
 */
export default function StructureSetup({ projectId, onChanged }: StructureSetupProps) {
  const [version, setVersion] = useState(0)
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const [parkingTower, setParkingTower] = useState<ApiTower | null>(null)
  const [basementTower, setBasementTower] = useState<ApiTower | null>(null)
  const [floorTarget, setFloorTarget] = useState<FloorTarget | null>(null)
  const loaded = useAsync(`mgmt-inventory:${projectId}:${version}`, () => loadInventory(projectId))
  const data = loaded.data

  const refresh = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  if (loaded.error !== undefined && !data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the structure. {errorMessage(loaded.error)}
      </p>
    )
  }
  if (!data) {
    return (
      <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
        Loading…
      </p>
    )
  }
  const { structure, units, slots } = data
  const parkingByUnit = new Set(slots.flatMap((s) => (s.unitId ? [s.unitId] : [])))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">Structure &amp; flats</h3>
          <p className="text-caption text-foreground-muted">
            {units.length} {units.length === 1 ? 'flat' : 'flats'} in {structure.towers.length}{' '}
            {structure.towers.length === 1 ? 'building' : 'buildings'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setImporting(true)}>
            <Upload size={14} className="mr-1" /> Import flats
          </Button>
          <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
            <Plus size={14} className="mr-1" /> Add flat types &amp; towers
          </Button>
        </div>
      </div>

      {structure.towers.length === 0 ? (
        <EmptyState
          title="No towers yet"
          description="Add flat types and towers, or import the flats from a file."
        />
      ) : (
        <Card>
          <ElevationGrid
            towers={structure.towers}
            units={units}
            matches={() => true}
            selectedId=""
            onSelect={() => undefined}
            parking={structure.parking_summary}
            onParking={setParkingTower}
            onAddBasement={setBasementTower}
            facilities={structure.floor_facilities}
            onFacility={(tower, floor, facility) => setFloorTarget({ tower, floor, facility })}
          />
        </Card>
      )}

      {structure.parking_areas.length > 0 && (
        <ParkingCard
          projectId={projectId}
          areas={structure.parking_areas}
          towers={structure.towers}
          slots={slots}
          selectedId=""
          flatsWithParking={parkingByUnit.size}
          canManage
          onChanged={refresh}
        />
      )}

      <AddStructureModal
        open={adding}
        onClose={() => setAdding(false)}
        projectId={projectId}
        onDone={refresh}
      />
      {importing && (
        <ImportFlatsModal
          projectId={projectId}
          onClose={() => setImporting(false)}
          onImported={refresh}
        />
      )}
      <FloorFacilityModal
        target={floorTarget}
        projectId={projectId}
        onClose={() => setFloorTarget(null)}
        onDone={refresh}
      />
      <BasementModal
        tower={basementTower}
        projectId={projectId}
        onClose={() => setBasementTower(null)}
        onDone={refresh}
      />
      <TowerParkingModal
        tower={parkingTower}
        projectId={projectId}
        summary={structure.parking_summary ?? []}
        hasPrices={(structure.parking_prices ?? []).length > 0}
        onClose={() => setParkingTower(null)}
        onDone={refresh}
      />
    </div>
  )
}
