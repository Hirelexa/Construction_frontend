import { ArrowLeft } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Card, EmptyState, PageHeader, Segmented, type BadgeTone } from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { INVENTORY_LABEL } from '@shared/layout/navigation'
import { useProject } from '@shared/project/project'
import { inr, towerLabel } from '@shared/utils/format'
import { loadUnitDetail, type Inventory, type Unit } from '../api'
import { useInventory } from '../useInventory'
import { isPlanId, PLANS, planOf, type PlanId } from './plans'
import { loadFloorPlan, type FloorPlanData } from './generated/api'
import FloorPlan2D from './generated/FloorPlan2D'
import { buildScene } from './generated/scene'

// three.js is large, so the 3D model's code is only fetched when the 3D view is opened.
const FloorPlan3D = lazy(() => import('./generated/FloorPlan3D'))

const TONE: Record<UnitStatus, BadgeTone> = {
  open: 'success',
  not_released: 'neutral',
  hold: 'warning',
  booked: 'info',
  registered: 'outline',
}

/** The floor plan of one flat configuration (/inventory/plans/2bhk or /3bhk). */
export default function FloorPlanPage() {
  const { plan } = useParams()
  const project = useProject()
  if (!isPlanId(plan)) {
    return (
      <EmptyState
        title="No floor plan here"
        description="Floor plans are available for 2 BHK and 3 BHK flats."
      />
    )
  }
  // Keyed by project so switching projects starts a fresh load.
  return <PlanLoader key={project.id} name={project.name} plan={plan} />
}

function PlanLoader({ name, plan }: { name: string; plan: PlanId }) {
  const { state } = useInventory(name)
  const [params] = useSearchParams()
  const unitNumber = params.get('unit')
  const data = state.status === 'ready' ? state.data : null
  // Only a flat of this configuration belongs on the page: a 3 BHK never shows the 2 BHK plan.
  const unit = data?.units.find(
    (u) =>
      u.number === unitNumber &&
      planOf(data.structure.unit_types.find((t) => t.id === u.typeId)) === plan,
  )
  const { label, image, image3d, rooms } = PLANS[plan]
  const [mode, setMode] = useState<'2d' | '3d'>('2d')
  const back = unit ? `/crm/inventory?unit=${encodeURIComponent(unit.number)}` : '/crm/inventory'
  // A selected flat's plan is generated from its room sizes (the backend's parameter file). Until
  // they arrive, or when the file has none for the flat, the standard plan of its type is shown.
  const generated = useAsync(
    `floor-plan:${data?.projectId}:${unit?.id}`,
    () => loadFloorPlan(data!.projectId, unit!.id),
    { enabled: Boolean(data && unit) },
  )
  const generatedPlan = generated.data ?? null
  const scene = useMemo(
    () => (generatedPlan ? buildScene(generatedPlan.rooms) : null),
    [generatedPlan],
  )
  const waiting = Boolean(unit) && generated.data === undefined && !generated.error

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={INVENTORY_LABEL}
        title={`${label} floor plan`}
        subtitle={unit ? `${unit.number} in ${name}` : `${label} flats in ${name}`}
        actions={
          <Link
            to={back}
            className="inline-flex items-center gap-2 rounded-full border border-line px-[14px] py-[6px] text-caption font-medium text-foreground-body hover:bg-pale"
          >
            <ArrowLeft size={14} /> Back to units
          </Link>
        }
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="flex flex-col gap-3">
          <Segmented
            label="Plan view"
            className="self-start"
            value={mode}
            onChange={setMode}
            options={[
              { id: '2d', label: '2D' },
              { id: '3d', label: '3D' },
            ]}
          />
          {scene && unit ? (
            mode === '2d' ? (
              <FloorPlan2D scene={scene} title={`${unit.number} floor plan, generated`} />
            ) : (
              <Suspense fallback={<PlanPlaceholder />}>
                <FloorPlan3D scene={scene} title={`${unit.number} 3D model, generated`} />
              </Suspense>
            )
          ) : waiting ? (
            <PlanPlaceholder />
          ) : (
            <img
              key={mode}
              src={mode === '2d' ? image : image3d}
              alt={`${label} ${mode === '2d' ? 'floor plan' : '3D view'}: ${rooms}`}
              // 2D and 3D share one size, so switching between them keeps the picture in place.
              className="mx-auto h-auto w-full max-w-[720px] rounded-card"
            />
          )}
          {scene && mode === '3d' && (
            <p className="text-center text-caption text-foreground-muted">
              Drag to turn the model, scroll to zoom.
            </p>
          )}
        </Card>
        <div className="flex flex-col gap-4">
          {unit && data && <FlatCard unit={unit} data={data} label={label} />}
          <Card className="flex flex-col gap-3">
            <div className="text-eyebrow uppercase text-foreground-muted">{label} layout</div>
            {generatedPlan ? (
              <RoomList plan={generatedPlan} />
            ) : (
              <p className="text-body text-foreground-body">{rooms}.</p>
            )}
            {data && <TypeSummary data={data} plan={plan} />}
            {state.status === 'loading' && (
              <p role="status" className="text-caption text-foreground-muted">
                Loading flats…
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function FlatCard({ unit, data, label }: { unit: Unit; data: Inventory; label: string }) {
  const detail = useAsync(`plan-flat:${data.projectId}:${unit.id}`, () =>
    loadUnitDetail(data.projectId, unit.id),
  ).data
  const tower = data.structure.towers.find((t) => t.id === unit.towerId)?.name ?? ''
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-caption text-foreground-muted">Flat</div>
          <h2 className="text-[24px] leading-[30px] font-semibold">{unit.number}</h2>
          <div className="text-body text-foreground-muted">
            {label} · {towerLabel(tower)} · floor {unit.floor} · {unit.facing.toLowerCase()} facing
          </div>
        </div>
        <Badge tone={TONE[unit.status]}>{UNIT_STATUS_LABEL[unit.status]}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-3 rounded-card border border-line bg-canvas p-3">
        {[
          ['Carpet', detail ? `${detail.carpet.toLocaleString('en-IN')} sq ft` : '—'],
          ['Saleable', `${unit.saleable.toLocaleString('en-IN')} sq ft`],
          ['Rate', detail ? `${inr(detail.rate)} / sq ft` : '—'],
          ['View', detail?.view ?? '—'],
        ].map(([k, v]) => (
          <div key={k}>
            <div className="text-caption text-foreground-muted">{k}</div>
            <div className="text-subheading">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between text-subheading">
        <span>Total</span>
        <span>{inr(detail?.breakup.total ?? unit.price)}</span>
      </div>
    </Card>
  )
}

function TypeSummary({ data, plan }: { data: Inventory; plan: PlanId }) {
  const typeIds = new Set(
    data.structure.unit_types.filter((t) => planOf(t) === plan).map((t) => t.id),
  )
  const flats = data.units.filter((u) => typeIds.has(u.typeId))
  const open = flats.filter((u) => u.status === 'open').length
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <div className="text-caption text-foreground-muted">Flats</div>
        <div className="text-subheading">{flats.length}</div>
      </div>
      <div>
        <div className="text-caption text-foreground-muted">Open for booking</div>
        <div className="text-subheading">{open}</div>
      </div>
    </div>
  )
}

/** Holds the plan's place while its room sizes load, so the page does not jump. */
function PlanPlaceholder() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Generating the floor plan"
      className="mx-auto aspect-[1.4] w-full max-w-[720px] animate-pulse rounded-card bg-canvas"
    />
  )
}

function RoomList({ plan }: { plan: FloorPlanData }) {
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col divide-y divide-line text-body">
        {plan.rooms.map((r) => (
          <li key={r.name} className="flex justify-between py-1">
            <span>{r.name}</span>
            <span className="text-foreground-muted">{r.sqft} sq ft</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between text-subheading">
        <span>Rooms total</span>
        <span>{plan.totalSqft.toLocaleString('en-IN')} sq ft</span>
      </div>
      <p className="text-caption text-foreground-muted">
        {plan.source === 'flat'
          ? "Sizes from this flat's own entry in the floor plan parameter file."
          : 'Standard sizes for this flat type from the floor plan parameter file.'}{' '}
        Carpet area {plan.carpet.toLocaleString('en-IN')} sq ft.
      </p>
    </div>
  )
}
