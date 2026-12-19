import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Eye, FileText, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, Checkbox, EmptyState, PageHeader, Segmented } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { UNIT_STATUSES, UNIT_STATUS_LABEL, UNIT_STATUS_LETTER } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { INVENTORY_LABEL } from '@shared/layout/navigation'
import { useProject } from '@shared/project/project'
import { useAsync } from '@shared/api/useAsync'
import { loadUnitFacts, type ApiTower, type Inventory, type Unit } from './api'
import AddStructureModal from './AddStructureModal'
import ElevationGrid from './ElevationGrid'
import { OpenUnitsModal, PriceListModal } from './modals'
import ParkingCard from './ParkingCard'
import FloorFacilityModal, { type FloorTarget } from './FloorFacilityModal'
import TowerParkingModal from './TowerParkingModal'
import MediaPanel from './MediaPanel'
import SelectedFlat from './SelectedFlat'
import UnitList from './UnitList'
import { UNIT_DOT } from './colors'
import { useInventory } from './useInventory'
import { planOf, planPath } from './plans/plans'

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

function FilterGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-start gap-3">
      <span className="w-14 shrink-0 pt-[3px] text-eyebrow uppercase text-foreground-muted">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">{children}</div>
    </div>
  )
}

function Header({ project, actions }: { project: string; actions?: ReactNode }) {
  return (
    <PageHeader
      eyebrow={INVENTORY_LABEL}
      title="Units for sale"
      subtitle={`Flats and car parking in ${project}, floor by floor. Release a unit to Sales by opening it for booking.`}
      actions={actions}
    />
  )
}

export default function InventoryPage() {
  const project = useProject()
  // Keyed by project so switching projects starts a fresh load.
  return <Loader key={project.id} name={project.name} />
}

function Loader({ name }: { name: string }) {
  const { state, reload } = useInventory(name)
  const canManage = useCan('inventory:manage')
  const [addStructure, setAddStructure] = useState(false)
  if (state.status === 'ready') {
    if (state.data.units.length === 0) {
      const pid = state.data.projectId
      return (
        <div className="flex flex-col gap-5">
          <Header
            project={name}
            actions={
              canManage ? (
                <Button variant="primary" onClick={() => setAddStructure(true)}>
                  <Plus size={14} className="mr-2" /> Add towers &amp; flats
                </Button>
              ) : undefined
            }
          />
          <EmptyState
            title={`No flats in ${name} yet`}
            description="An administrator can add towers and flats, or import them from a CSV file."
            action={
              canManage ? (
                <Button variant="primary" onClick={() => setAddStructure(true)}>
                  <Plus size={14} className="mr-2" /> Add towers &amp; flats
                </Button>
              ) : undefined
            }
          />
          <AddStructureModal
            open={addStructure}
            onClose={() => setAddStructure(false)}
            projectId={pid}
            onDone={() => reload(pid)}
          />
        </div>
      )
    }
    return <InventoryView name={name} data={state.data} rev={state.rev} reload={reload} />
  }
  return (
    <div className="flex flex-col gap-5">
      <Header project={name} />
      {state.status === 'loading' && (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading flats…
          </p>
        </Card>
      )}
      {state.status === 'no-project' && (
        <EmptyState
          title={`${name} is not set up in the backend yet`}
          description="Ask an administrator to create the project before adding its flats."
        />
      )}
      {state.status === 'error' && (
        <EmptyState title="Could not load the flats" description={state.message} />
      )}
    </div>
  )
}

type ViewProps = {
  name: string
  data: Inventory
  rev: number
  reload: (projectId: string) => Promise<void>
}

function InventoryView({ name, data, rev, reload }: ViewProps) {
  const [params, setParams] = useSearchParams()
  const canOpen = useCan('inventory:open')
  const canManage = useCan('inventory:manage')
  const { units, slots, counts, structure, projectId } = data
  const [statuses, setStatuses] = useState<UnitStatus[]>([...UNIT_STATUSES])
  const [types, setTypes] = useState<string[]>(() => structure.unit_types.map((t) => t.id))
  const [facings, setFacings] = useState<string[]>(() => [...new Set(units.map((u) => u.facing))])
  const [view, setView] = useState<'elevation' | 'list'>('elevation')
  const [priceList, setPriceList] = useState(false)
  const [openUnits, setOpenUnits] = useState(false)
  const [addStructure, setAddStructure] = useState(false)
  const [parkingTower, setParkingTower] = useState<ApiTower | null>(null)
  const [floorTarget, setFloorTarget] = useState<FloorTarget | null>(null)

  // The URL carries the flat's number (A-0904), which is what people recognise.
  const selected = units.find((u) => u.number === params.get('unit')) ?? units[0]
  const select = (u: Unit) => setParams({ unit: u.number }, { replace: true })
  // A double click on a 2 BHK or 3 BHK cell opens the floor plan of its configuration (a single
  // click selects). The flat is selected first, so Back returns to it.
  const navigate = useNavigate()
  const openFlat = (u: Unit) => {
    select(u)
    const plan = planOf(structure.unit_types.find((t) => t.id === u.typeId))
    if (plan) navigate(planPath(plan, u.number))
  }

  // Hovering a cell shows that flat in the side panel at once; leaving the towers shows the
  // selected flat again. The pricing comes from one list of every flat, fetched the first time the
  // pointer enters the towers. A flat's own requests (hold, parking, drawings) wait until the
  // pointer rests on it, so sweeping across the grid does not load every flat it crosses.
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [settledId, setSettledId] = useState<string | null>(null)
  const [wantFacts, setWantFacts] = useState(false)
  const settleTimer = useRef<number | undefined>(undefined)
  const hover = useCallback((u: Unit | null) => {
    window.clearTimeout(settleTimer.current)
    setHoveredId(u?.id ?? null)
    if (u) {
      setWantFacts(true)
      settleTimer.current = window.setTimeout(() => setSettledId(u.id), 150)
    }
  }, [])
  useEffect(() => () => window.clearTimeout(settleTimer.current), [])
  const unitById = useMemo(() => new Map(units.map((u) => [u.id, u])), [units])
  const hovered = hoveredId && view === 'elevation' ? unitById.get(hoveredId) : undefined
  const shown = hovered ?? selected
  const settled = !hovered || settledId === hovered.id
  const facts = useAsync(`unit-facts:${projectId}:${rev}`, () => loadUnitFacts(projectId), {
    enabled: wantFacts,
  }).data
  const refresh = useCallback(() => reload(projectId), [reload, projectId])

  const facingOptions = useMemo(() => [...new Set(units.map((u) => u.facing))].sort(), [units])
  const matches = useCallback(
    (u: Unit) =>
      statuses.includes(u.status) && types.includes(u.typeId) && facings.includes(u.facing),
    [statuses, types, facings],
  )
  const parkingByUnit = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const s of slots) {
      if (s.unitId) map.set(s.unitId, [...(map.get(s.unitId) ?? []), `${s.area} · ${s.bay}`])
    }
    return map
  }, [slots])

  return (
    <div className="flex flex-col gap-5">
      <Header
        project={name}
        actions={
          <>
            {canManage && (
              <Button onClick={() => setAddStructure(true)}>
                <Plus size={14} className="mr-2" /> Add towers &amp; flats
              </Button>
            )}
            <Button onClick={() => setPriceList(true)}>
              <FileText size={14} className="mr-2" /> Price list
            </Button>
            <Button
              variant="primary"
              disabled={!canOpen}
              title={canOpen ? undefined : 'You need the Open for booking permission'}
              onClick={() => setOpenUnits(true)}
            >
              <Eye size={14} className="mr-2" /> Open units for booking
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-heading">Tower elevations</h2>
                <div className="text-caption text-foreground-muted">
                  Total number of Flats: {units.length}
                </div>
              </div>
              <Segmented
                label="Flats view"
                value={view}
                onChange={setView}
                options={[
                  { id: 'elevation', label: 'Elevation' },
                  { id: 'list', label: 'List' },
                ]}
              />
            </div>
            {view === 'elevation' ? (
              <ElevationGrid
                towers={structure.towers}
                units={units}
                matches={matches}
                selectedId={selected.id}
                onSelect={select}
                onOpen={openFlat}
                onHover={hover}
                parking={structure.parking_summary}
                onParking={canManage ? setParkingTower : undefined}
                facilities={structure.floor_facilities}
                onFacility={
                  canManage
                    ? (tower, floor, facility) => setFloorTarget({ tower, floor, facility })
                    : undefined
                }
              />
            ) : (
              <UnitList
                projectId={projectId}
                towers={structure.towers}
                unitTypes={structure.unit_types}
                statuses={statuses}
                typeIds={types}
                facings={facings}
                parking={parkingByUnit}
                selectedId={selected.id}
                rev={rev}
                onSelect={select}
              />
            )}
            {/* The filters, under the towers: status, then type, then facing, one per line. The
                status boxes are also the key to the cell letters. */}
            <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
              <FilterGroup label="Status">
                {UNIT_STATUSES.map((s) => (
                  <Checkbox
                    key={s}
                    checked={statuses.includes(s)}
                    onChange={() => setStatuses((l) => toggle(l, s))}
                    label={
                      <span className="flex items-center gap-1.5">
                        <span
                          aria-hidden="true"
                          className={`flex h-4 w-4 items-center justify-center rounded-[4px] text-[10px] font-semibold text-foreground-ink ${UNIT_DOT[s]}`}
                        >
                          {UNIT_STATUS_LETTER[s]}
                        </span>
                        {UNIT_STATUS_LABEL[s]}
                        <span className="text-foreground-muted">({counts[s]})</span>
                      </span>
                    }
                  />
                ))}
              </FilterGroup>
              <FilterGroup label="Type">
                {structure.unit_types.map((t) => (
                  <Checkbox
                    key={t.id}
                    checked={types.includes(t.id)}
                    onChange={() => setTypes((l) => toggle(l, t.id))}
                    label={t.name}
                  />
                ))}
              </FilterGroup>
              {facingOptions.length > 0 && (
                <FilterGroup label="Facing">
                  {facingOptions.map((f) => (
                    <Checkbox
                      key={f}
                      checked={facings.includes(f)}
                      onChange={() => setFacings((l) => toggle(l, f))}
                      label={f}
                    />
                  ))}
                </FilterGroup>
              )}
            </div>
          </Card>
          <ParkingCard
            projectId={projectId}
            areas={structure.parking_areas}
            towers={structure.towers}
            slots={slots}
            selectedId={selected.id}
            flatsWithParking={parkingByUnit.size}
            canManage={canManage}
            onChanged={refresh}
          />
        </div>

        {/* One sticky column, so the media card never slides under the selected flat. The two
            cards start afresh for every flat, each under its own key: the same key on both makes
            React keep the cards of the flats clicked before. */}
        <div className="thin-scroll flex flex-col gap-4 xl:sticky xl:top-[78px] xl:max-h-[calc(100vh-94px)] xl:overflow-y-auto">
          <SelectedFlat
            key={`flat-${shown.id}`}
            unit={shown}
            towerName={structure.towers.find((t) => t.id === shown.towerId)?.name ?? ''}
            projectId={projectId}
            rev={rev}
            reload={refresh}
            facts={facts?.get(shown.id)}
            settled={settled}
          />
          <MediaPanel
            key={`media-${shown.id}`}
            projectId={projectId}
            unit={{ id: shown.id, number: shown.number }}
            settled={settled}
          />
        </div>
      </div>

      <PriceListModal
        open={priceList}
        onClose={() => setPriceList(false)}
        projectId={projectId}
        projectName={name}
        towers={structure.towers}
      />
      <OpenUnitsModal
        open={openUnits}
        onClose={() => setOpenUnits(false)}
        projectId={projectId}
        units={units}
        towers={structure.towers}
        reload={refresh}
      />
      <AddStructureModal
        open={addStructure}
        onClose={() => setAddStructure(false)}
        projectId={projectId}
        onDone={refresh}
      />
      <FloorFacilityModal
        target={floorTarget}
        projectId={projectId}
        onClose={() => setFloorTarget(null)}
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
