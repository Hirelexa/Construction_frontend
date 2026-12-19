import { useState } from 'react'
import { Plus, Upload } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import { loadInventory, type ApiParkingLevel, type ApiTower } from '@modules/crm/inventory/api'
import { AddAreaModal, AddBayModal, ImportModal } from '@modules/crm/inventory/ParkingSetupModals'
import ParkingCard from '@modules/crm/inventory/ParkingCard'
import TowerParkingModal from '@modules/crm/inventory/TowerParkingModal'
import BasementModal from './BasementModal'

type ParkingSetupProps = {
  projectId: string
  onChanged: () => void
}

/** The bays on each basement level of each tower, from the server's per-level summary. */
function baysByLevel(summary: readonly ApiParkingLevel[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const row of summary) {
    if (!row.tower_id) continue
    const key = `${row.tower_id}:${row.level_code}`
    map.set(key, (map.get(key) ?? 0) + row.total)
  }
  return map
}

/**
 * Parking for the project as it stands: the basements of each tower with the bays on every level,
 * the parking areas, and what is needed to set them up: a tower's basements and bays, areas, single
 * bays or a file of bays. Allotting a bay to a flat is done in the CRM.
 */
export default function ParkingSetup({ projectId, onChanged }: ParkingSetupProps) {
  const [version, setVersion] = useState(0)
  const [dialog, setDialog] = useState<'area' | 'bay' | 'import' | null>(null)
  const [parkingTower, setParkingTower] = useState<ApiTower | null>(null)
  const [basementTower, setBasementTower] = useState<ApiTower | null>(null)
  const loaded = useAsync(`mgmt-parking:${projectId}:${version}`, () => loadInventory(projectId))
  const data = loaded.data

  const refresh = () => {
    setVersion((v) => v + 1)
    onChanged()
  }
  const done = () => {
    setDialog(null)
    refresh()
  }

  const actions = (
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
  )

  let body
  if (loaded.error !== undefined && !data) {
    body = (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the parking. {errorMessage(loaded.error)}
      </p>
    )
  } else if (!data) {
    body = (
      <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
        Loading…
      </p>
    )
  } else {
    const { structure, slots } = data
    const summary = structure.parking_summary ?? []
    const bays = baysByLevel(summary)
    const towers = structure.towers.filter((t) => (t.kind ?? 'tower') === 'tower')
    const basements = towers.reduce((n, t) => n + (t.parking_levels ?? 0), 0)
    const levelsEmpty = towers.reduce(
      (n, t) =>
        n +
        Array.from({ length: t.parking_levels ?? 0 }, (_, i) => `B${i + 1}`).filter(
          (code) => !bays.get(`${t.id}:${code}`),
        ).length,
      0,
    )
    const count = (status: string) => slots.filter((s) => s.status === status).length
    const flatsWithParking = new Set(slots.flatMap((s) => (s.unitId ? [s.unitId] : []))).size

    body = (
      <>
        <dl aria-label="Parking at a glance" className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Figure label="Basement levels" value={String(basements)} />
          <Figure label="Bays" value={String(slots.length)} />
          <Figure label="Free" value={String(count('free'))} />
          <Figure label="Allotted" value={String(count('allotted'))} />
          <Figure label="For separate sale" value={String(count('separate_sale'))} />
        </dl>

        {towers.length === 0 ? (
          <EmptyState
            title="No towers yet"
            description="Add a tower under Tower configuration. Its basements and bays are set up here."
          />
        ) : (
          <Card className="flex flex-col gap-2">
            <div>
              <h4 className="text-subheading">Basements by tower</h4>
              <p className="text-caption text-foreground-muted">
                {basements === 0
                  ? 'No tower has a basement yet. Add one with + Basement, or set up a tower’s parking.'
                  : levelsEmpty === 0
                    ? 'Every basement level has bays.'
                    : `${levelsEmpty} basement ${levelsEmpty === 1 ? 'level has' : 'levels have'} no bays yet.`}
              </p>
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {towers.map((t) => {
                const levels = Array.from({ length: t.parking_levels ?? 0 }, (_, i) => `B${i + 1}`)
                return (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <div className="flex min-w-[180px] flex-col">
                      <span className="text-body font-medium text-foreground-ink">
                        {towerLabel(t.name)}
                      </span>
                      <span className="text-caption text-foreground-muted">
                        {levels.length === 0
                          ? 'No basement'
                          : `${levels.length} ${levels.length === 1 ? 'basement' : 'basements'}`}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-wrap items-center gap-1.5">
                      {levels.map((code) => {
                        const n = bays.get(`${t.id}:${code}`) ?? 0
                        return (
                          <Badge key={code} tone={n > 0 ? 'success' : 'neutral'}>
                            {code} · {n > 0 ? `${n} ${n === 1 ? 'bay' : 'bays'}` : 'no bays yet'}
                          </Badge>
                        )
                      })}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setBasementTower(t)}>
                        <Plus size={13} className="mr-1" /> Basement
                      </Button>
                      <Button size="sm" onClick={() => setParkingTower(t)}>
                        {levels.length === 0 ? 'Set up parking' : 'Edit parking'}
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}

        {structure.parking_areas.length > 0 ? (
          <ParkingCard
            projectId={projectId}
            areas={structure.parking_areas}
            towers={structure.towers}
            slots={slots}
            selectedId=""
            flatsWithParking={flatsWithParking}
            canManage
            onChanged={refresh}
          />
        ) : (
          <p className="text-caption text-foreground-muted">
            No parking area yet. Setting up a tower’s parking creates its areas; Add area makes one
            by hand.
          </p>
        )}

        <TowerParkingModal
          tower={parkingTower}
          projectId={projectId}
          summary={summary}
          hasPrices={(structure.parking_prices ?? []).length > 0}
          onClose={() => setParkingTower(null)}
          onDone={refresh}
        />
        <BasementModal
          tower={basementTower}
          projectId={projectId}
          onClose={() => setBasementTower(null)}
          onDone={refresh}
        />
      </>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Parking</h3>
        <p className="text-caption text-foreground-muted">
          The basements and bays of the project as set up. Allotting a bay to a flat is done in the
          CRM.
        </p>
      </div>
      {body}
      {actions}
      <AddAreaModal
        open={dialog === 'area'}
        projectId={projectId}
        onClose={() => setDialog(null)}
        onDone={done}
      />
      <AddBayModal
        open={dialog === 'bay'}
        projectId={projectId}
        rev={version}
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

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col rounded-control bg-canvas px-3 py-2">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="text-subheading">{value}</dd>
    </div>
  )
}
