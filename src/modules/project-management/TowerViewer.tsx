import { lazy, Suspense, useMemo, useState } from 'react'
import { Eye, EyeOff, LayoutGrid, RotateCcw } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, Segmented } from '@shared/components'
import { inr, towerLabel } from '@shared/utils/format'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { loadAllRows } from '@modules/admin/foundation/foundationApi'
import { loadInventory } from '@modules/crm/inventory/api'
import { loadTowers } from './managementApi'
import SitePlanEditor from './SitePlanEditor'
import type { CameraCommand, FlatText, Pointed } from './TowerScene3D'
import {
  buildModel,
  DESIGN_COLOR,
  FLOOR_COLOR,
  FLOOR_LABEL,
  FLAT_COLOR,
  FLAT_STATUS_LABEL,
  flatsByFloor,
  findFlat,
  flatsIn,
  flatsText,
  NO_FLATS_COLOR,
  statusSummary,
  typicalFloorAreas,
  VIEW_BY_LABEL,
  type FloorKind,
  type ViewBy,
} from './towerModel'

// three.js is large, so the 3D model's code is only fetched when this page opens.
const TowerScene3D = lazy(() => import('./TowerScene3D'))

const LEGEND: readonly FloorKind[] = [
  'residential',
  'podium',
  'commercial',
  'service',
  'refuge',
  'amenity',
  'basement',
]

const FLAT_TEXT: readonly { id: FlatText; label: string }[] = [
  { id: 'status', label: 'Status letter' },
  { id: 'number', label: 'Flat number' },
  { id: 'off', label: 'No text' },
]

const VIEWS = (Object.keys(VIEW_BY_LABEL) as ViewBy[]).map((id) => ({
  id,
  label: VIEW_BY_LABEL[id],
}))

type TowerViewerProps = {
  projectId: string
  /** Changes when a tower was added or edited, so the model follows. */
  rev: number
  /** The person may read the floor areas, so a building can be drawn at its real size. */
  canMeasure: boolean
  /** The person may place the buildings on the site plan. */
  canOrganize?: boolean
  /** The site plan was saved, so the model follows. */
  onOrganized?: () => void
  /** A building was clicked: open its design. */
  onOpen: (towerId: string) => void
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const metres = (n: number) => `${Math.round(n)} m`

/** The project's buildings in 3D, built from the towers set up on this page. */
export default function TowerViewer({
  projectId,
  rev,
  canMeasure,
  canOrganize = false,
  onOrganized,
  onOpen,
}: TowerViewerProps) {
  const loaded = useAsync(`mgmt-towers-3d:${projectId}:${rev}`, () => loadTowers(projectId))
  const towers = loaded.data
  const [by, setBy] = useState<ViewBy>('use')
  const motion = useMemo(() => !reducedMotion(), [])
  const [organizing, setOrganizing] = useState(false)
  const [numbers, setNumbers] = useState(true)
  const [flatText, setFlatText] = useState<FlatText>('status')
  const [command, setCommand] = useState<CameraCommand | null>(null)
  const [pointed, setPointed] = useState<Pointed | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  // The floor area of each building, where Floor configuration has one: its typical residential floor.
  const rows = useAsync(
    `mgmt-plates-3d:${projectId}:${rev}`,
    () => loadAllRows(projectId, 'floor-configuration'),
    { enabled: canMeasure },
  )
  const plates = useMemo(() => {
    return typicalFloorAreas(rows.data ?? [])
  }, [rows.data])
  // The flats of each floor: each is drawn as a block of its own, and the Sales view colours them.
  const inventory = useAsync(`mgmt-flats-3d:${projectId}:${rev}`, () => loadInventory(projectId), {
    enabled: Boolean(towers?.length),
  })
  const flats = useMemo(
    () => (inventory.data ? flatsByFloor(inventory.data.units) : undefined),
    [inventory.data],
  )
  // What a clubhouse's floors are called, and the bays on each basement level, for the labels.
  const facilities = useMemo(
    () =>
      new Map(
        (inventory.data?.structure.floor_facilities ?? []).map((f) => [
          `${f.tower_id}:${f.floor}`,
          f.name,
        ]),
      ),
    [inventory.data],
  )
  const bays = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of inventory.data?.structure.parking_summary ?? []) {
      if (!row.tower_id) continue
      const key = `${row.tower_id}:${row.level_code}`
      map.set(key, (map.get(key) ?? 0) + row.total)
    }
    return map
  }, [inventory.data])
  const siteRoads = inventory.data?.structure.site_roads
  const siteShapes = inventory.data?.structure.site_shapes
  const model = useMemo(
    () => (towers ? buildModel(towers, plates, siteRoads, siteShapes) : null),
    [towers, plates, siteRoads, siteShapes],
  )

  if (loaded.error !== undefined && !towers) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the 3D view. {errorMessage(loaded.error)}
      </p>
    )
  }
  if (!model) return null

  const names = model.buildings.map((b) => b.name).join(', ')
  const count = model.buildings.length
  const building = model.buildings.find((b) => b.id === pointed?.id)
  const floorFlats =
    building && pointed?.floor ? flats?.get(`${building.id}:${pointed.floor}`) : undefined
  const flat =
    building && pointed?.floor && pointed.flat
      ? findFlat(flats, building.id, pointed.floor, pointed.flat)
      : undefined
  const totalFlats = [...(flats?.values() ?? [])].reduce((n, row) => n + row.length, 0)
  // The flats are loaded before the model is drawn, so it is not drawn twice.
  const waiting = Boolean(towers?.length) && inventory.data === undefined && inventory.loading
  const tallest = model.buildings.reduce<(typeof model.buildings)[number] | null>(
    (best, b) => (best === null || b.height > best.height ? b : best),
    null,
  )
  const send = (name: CameraCommand['name']) => setCommand((c) => ({ name, n: (c?.n ?? 0) + 1 }))

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-subheading">3D view</h3>
          <p className="text-caption text-foreground-muted">
            {count === 0
              ? 'Add a tower to see the project in 3D.'
              : 'Drag to turn, scroll to zoom, click a building to open its design.'}
          </p>
        </div>
        {count > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="Write on the flats"
              options={FLAT_TEXT}
              value={flatText}
              onChange={(next) => setFlatText(next)}
            />
            <Segmented
              label="Colour floors by"
              options={VIEWS}
              value={by}
              onChange={(next) => setBy(next)}
            />
          </div>
        )}
      </div>

      {count > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1"
            aria-label="What the colours mean"
          >
            <Legend by={by} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => send('reset')}>
              <RotateCcw size={13} className="mr-1" /> Reset view
            </Button>
            <Button size="sm" onClick={() => send('top')}>
              Top
            </Button>
            <Button size="sm" onClick={() => send('front')}>
              Front
            </Button>
            {canOrganize && (
              <Button size="sm" onClick={() => setOrganizing(true)}>
                <LayoutGrid size={13} className="mr-1" /> Organize
              </Button>
            )}
            <Button size="sm" aria-pressed={numbers} onClick={() => setNumbers((on) => !on)}>
              {numbers ? <EyeOff size={13} className="mr-1" /> : <Eye size={13} className="mr-1" />}
              {numbers ? 'Hide floor numbers' : 'Floor numbers'}
            </Button>
          </div>
        </div>
      )}

      {count > 0 &&
        (unavailable ? (
          <p className="rounded-control bg-canvas px-3 py-6 text-center text-body text-foreground-muted">
            This browser cannot draw the 3D view. The towers are listed under Tower configuration.
          </p>
        ) : (
          <div className="relative">
            <Suspense
              fallback={
                <p role="status" className="px-1 py-10 text-center text-body text-foreground-muted">
                  Loading the 3D view…
                </p>
              }
            >
              {waiting ? (
                <p role="status" className="px-1 py-10 text-center text-body text-foreground-muted">
                  Loading the flats…
                </p>
              ) : (
                <TowerScene3D
                  model={model}
                  title={`3D view of ${count} ${count === 1 ? 'building' : 'buildings'}: ${names}`}
                  motion={motion}
                  by={by}
                  flats={flats}
                  facilities={facilities}
                  bays={bays}
                  flatText={flatText}
                  spin={false}
                  numbers={numbers}
                  command={command}
                  onHover={setPointed}
                  onSelect={onOpen}
                  onSpinStopped={() => undefined}
                  onUnavailable={() => setUnavailable(true)}
                />
              )}
            </Suspense>
            {building && (
              <div
                role="status"
                className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1 rounded-control bg-surface/95 px-3 py-2 shadow-sm ring-1 ring-line"
              >
                <span className="text-subheading">
                  {building.kind === 'tower' ? towerLabel(building.name) : building.name}
                </span>
                <span className="text-caption text-foreground-muted">
                  {building.floors} {building.floors === 1 ? 'floor' : 'floors'}
                  {building.basements > 0
                    ? ` · ${building.basements} ${building.basements === 1 ? 'basement' : 'basements'}`
                    : ''}
                  {building.phase ? ` · ${building.phase}` : ''}
                </span>
                <span className="flex items-center gap-2 text-caption text-foreground-muted">
                  {building.assumedHeight ? 'About ' : ''}
                  {metres(building.height)}
                  {building.kind === 'tower' && flats
                    ? ` · ${flatsText(flatsIn(building.id, flats))}`
                    : ''}
                  <Badge tone={building.approved ? 'success' : 'neutral'}>
                    {building.approved ? 'Approved' : 'Draft'}
                  </Badge>
                </span>
                {flat && (
                  <span className="flex flex-col gap-0.5 border-t border-line pt-1 text-caption text-foreground-body">
                    <span className="font-medium text-foreground-ink">
                      Flat {flat.number} · {flat.type}
                    </span>
                    <span>
                      {UNIT_STATUS_LABEL[flat.status as UnitStatus] ?? flat.status} · {flat.facing}{' '}
                      facing
                    </span>
                    <span>
                      {flat.saleable.toLocaleString('en-IN')} sq ft · {inr(flat.price)}
                    </span>
                  </span>
                )}
                {!flat && pointed?.floor !== undefined && (
                  <span className="border-t border-line pt-1 text-caption text-foreground-body">
                    Floor {pointed.floor}
                    {floorFlats && floorFlats.length > 0
                      ? ` · ${flatsText(floorFlats.length)} (${statusSummary(floorFlats)})`
                      : flats
                        ? ' · no flats'
                        : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}

      {tallest && (
        <dl
          aria-label="The project at a glance"
          className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4"
        >
          <Figure
            label="Tallest"
            value={`${tallest.name} · ${tallest.assumedHeight ? 'about ' : ''}${metres(tallest.height)}`}
          />
          <Figure
            label="Floors above ground"
            value={String(model.buildings.reduce((n, b) => n + b.floors, 0))}
          />
          <Figure
            label="Basement levels"
            value={String(model.buildings.reduce((n, b) => n + b.basements, 0))}
          />
          <Figure label="Flats" value={flats ? String(totalFlats) : '—'} />
        </dl>
      )}

      {count > 0 && (
        <p className="text-caption text-foreground-muted">
          The outline of a building is amber while its design is a draft and green once approved.
          {model.assumedHeights && ' Where no floor-to-floor height is set, 3 m is used.'}{' '}
          {model.measured
            ? 'Buildings with a floor area in Floor configuration are drawn at that size; the others at a standard 20 × 20 m.'
            : canMeasure
              ? 'Add a floor area under Floor configuration and a building is drawn at its real size; until then each is 20 × 20 m.'
              : 'Buildings are drawn at a standard size.'}{' '}
          Where the podium, commercial, service and refuge floors sit is schematic; how many of each
          there are is as configured.
        </p>
      )}
      {organizing && (
        <SitePlanEditor
          // The roads arrive a moment after the buildings; the plan starts again once they are here.
          key={siteRoads && siteShapes ? 'with-roads' : 'loading-roads'}
          projectId={projectId}
          buildings={model.buildings}
          roads={siteRoads && model.roads}
          shapes={siteShapes && model.shapes}
          onClose={() => setOrganizing(false)}
          onSaved={() => onOrganized?.()}
        />
      )}
    </Card>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="text-body font-medium text-foreground-ink">{value}</dd>
    </div>
  )
}

function Swatch({ color, children }: { color: string; children: string }) {
  return (
    <span className="flex items-center gap-1 text-caption text-foreground-body">
      <span
        aria-hidden="true"
        className="h-[10px] w-[10px] rounded-[3px]"
        style={{ background: color }}
      />
      {children}
    </span>
  )
}

function Legend({ by }: { by: ViewBy }) {
  if (by === 'design') {
    return (
      <>
        <Swatch color={DESIGN_COLOR.draft}>Draft</Swatch>
        <Swatch color={DESIGN_COLOR.approved}>Approved</Swatch>
        <Swatch color={FLOOR_COLOR.basement}>Basement</Swatch>
      </>
    )
  }
  if (by === 'sales') {
    return (
      <>
        {Object.keys(FLAT_STATUS_LABEL).map((status) => (
          <Swatch key={status} color={FLAT_COLOR[status]}>
            {FLAT_STATUS_LABEL[status]}
          </Swatch>
        ))}
        <Swatch color={NO_FLATS_COLOR}>No flats</Swatch>
        <Swatch color={FLOOR_COLOR.basement}>Basement</Swatch>
        <span className="text-caption text-foreground-muted">Each block is one flat.</span>
      </>
    )
  }
  return (
    <>
      {LEGEND.map((kind) => (
        <Swatch key={kind} color={FLOOR_COLOR[kind]}>
          {FLOOR_LABEL[kind]}
        </Swatch>
      ))}
    </>
  )
}
