import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, Drawer, EmptyState } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { TableShimmer } from '@shared/components/LoadingShimmer'
import {
  ALLOCATION,
  CONSTRUCTION,
  MORTGAGE,
  SALES,
  labelOf,
  loadTowerGrid,
  loadUnit,
  type GridUnit,
  type Tower,
} from './inventoryApi'
import { cellKind, floorLabel, floorsOf, type CellKind } from './inventoryLogic'

/**
 * The prototype's colours: a soft tint, a matching border and coloured text per kind, so the
 * matrix reads at a glance. The legend swatch is the border colour.
 */
const LEGEND: readonly { kind: CellKind; label: string; cell: string; swatch: string }[] = [
  {
    kind: 'developer',
    label: 'Developer available',
    cell: 'border-[#bee5d2] bg-[#e9f7ef] text-[#238357]',
    swatch: 'bg-[#bce7cf]',
  },
  {
    kind: 'landowner',
    label: 'Landowner',
    cell: 'border-[#d9c9fc] bg-[#f1e9ff] text-[#7c57bc]',
    swatch: 'bg-[#d9c9fc]',
  },
  {
    kind: 'mortgage',
    label: 'Mortgage restriction',
    cell: 'border-[#f5d2ab] bg-[#ffefe1] text-[#be781a]',
    swatch: 'bg-[#f5d2ab]',
  },
  {
    kind: 'booked',
    label: 'Booked',
    cell: 'border-[#bed4ff] bg-[#e5efff] text-[#285fde]',
    swatch: 'bg-[#bed4ff]',
  },
]
const CELL: Record<CellKind, string> = Object.fromEntries(
  LEGEND.map((l) => [l.kind, l.cell]),
) as Record<CellKind, string>

type UnitMatrixProps = {
  projectId: string
  towers: readonly Tower[]
  version: number
  onOpenInRegister: (unitNumber: string) => void
}

/** One tower's units as a floor-by-floor matrix; a cell opens the unit's separate attributes. */
export default function UnitMatrix({
  projectId,
  towers,
  version,
  onOpenInRegister,
}: UnitMatrixProps) {
  const [chosen, setChosen] = useState('')
  const [openUnit, setOpenUnit] = useState<GridUnit | null>(null)
  const tower = towers.find((t) => t.id === chosen) ?? towers[0]
  const towerId = tower?.id ?? ''
  const grid = useAsync(
    `planning-inventory-grid:${projectId}:${towerId}:${version}`,
    () => loadTowerGrid(projectId, towerId),
    { enabled: towerId !== '' },
  )
  const floors = floorsOf(grid.data?.items ?? [])
  const columns = Math.max(1, ...floors.map(([, units]) => units.length))

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-subheading">
            {tower ? `Tower ${tower.name} · Unit availability matrix` : 'Unit availability matrix'}
          </h3>
          <p className="text-caption text-foreground-muted">
            Visual overview derived from ownership, mortgage and sales fields
          </p>
        </div>
        {towers.length > 1 && tower && (
          // A project has several towers and the matrix shows one: tabs pick it, one click each.
          <div
            role="tablist"
            aria-label="Tower"
            className="flex flex-wrap gap-1 rounded-control bg-neutral-soft p-[3px]"
          >
            {towers.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={t.id === tower.id}
                onClick={() => setChosen(t.id)}
                className={cn(
                  'cursor-pointer rounded-[6px] px-3 py-[5px] text-caption font-semibold transition-colors',
                  t.id === tower.id
                    ? 'bg-surface text-brand shadow-[0_1px_3px_#0f172a1f]'
                    : 'text-foreground-muted hover:text-foreground-ink',
                )}
              >
                Tower {t.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {tower && floors.length > 0 && (
        <ul aria-label="Legend" className="flex flex-wrap gap-4">
          {LEGEND.map((l) => (
            <li
              key={l.kind}
              className="flex items-center gap-[6px] text-caption text-foreground-muted"
            >
              <span
                aria-hidden="true"
                className={cn('h-[10px] w-[10px] rounded-[3px]', l.swatch)}
              />
              {l.label}
            </li>
          ))}
        </ul>
      )}

      {!tower ? (
        <EmptyState
          title="No towers yet"
          description="Set up the project structure in Inventory to see its units here."
        />
      ) : grid.error !== undefined && !grid.data ? (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the units. {errorMessage(grid.error)}
        </p>
      ) : !grid.data ? (
        <TableShimmer label="Loading unit availability" columns={columns} />
      ) : floors.length === 0 ? (
        <EmptyState
          title="No units in this tower"
          description="Generate the tower's units first."
        />
      ) : (
        <div className="thin-scroll overflow-x-auto">
          <div
            role="grid"
            aria-label={`Tower ${tower.name} units`}
            className="grid items-center gap-[6px]"
            style={{
              gridTemplateColumns: `70px repeat(${columns}, minmax(72px, 120px))`,
            }}
          >
            {floors.map(([floor, units]) => (
              <div role="row" key={floor} className="contents">
                <span className="text-caption font-semibold text-foreground-body">
                  {floorLabel(floor)}
                </span>
                {units.map((unit) => {
                  const kind = cellKind(unit)
                  const label = LEGEND.find((l) => l.kind === kind)?.label ?? ''
                  return (
                    <button
                      key={unit.id}
                      type="button"
                      role="gridcell"
                      title={label}
                      aria-label={`Unit ${unit.number}, ${label}`}
                      onClick={() => setOpenUnit(unit)}
                      className={cn(
                        'h-[31px] cursor-pointer rounded-[6px] border px-2 text-caption font-semibold transition-[box-shadow,filter] hover:shadow-[0_2px_7px_#0f172a20] hover:saturate-150 focus-visible:ring-2 focus-visible:ring-brand',
                        CELL[kind],
                      )}
                    >
                      {unit.number}
                    </button>
                  )
                })}
                {Array.from({ length: columns - units.length }, (_, i) => (
                  <span key={`gap-${i}`} aria-hidden="true" />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="text-caption text-foreground-muted">
        Select a unit to inspect its separate attributes.
      </p>

      {openUnit && tower && (
        <UnitAttributesDrawer
          projectId={projectId}
          unit={openUnit}
          towerName={tower.name}
          onClose={() => setOpenUnit(null)}
          onOpenInRegister={() => {
            setOpenUnit(null)
            onOpenInRegister(openUnit.number)
          }}
        />
      )}
    </Card>
  )
}

/** The unit's separate attributes, each owned by its own module. Read-only. */
function UnitAttributesDrawer({
  projectId,
  unit,
  towerName,
  onClose,
  onOpenInRegister,
}: {
  projectId: string
  unit: GridUnit
  towerName: string
  onClose: () => void
  onOpenInRegister: () => void
}) {
  const detail = useAsync(`planning-inventory-unit:${projectId}:${unit.id}`, () =>
    loadUnit(projectId, unit.id),
  )
  const d = detail.data
  const rows: [string, string][] = [
    ['Unit number', unit.number],
    ['Tower', towerName],
    ['Ownership', labelOf(ALLOCATION, unit.allocation)],
    ['Mortgage', d ? labelOf(MORTGAGE, d.mortgage_state) : '…'],
    ['Sales status', d ? labelOf(SALES, d.sales_state) : '…'],
    ['Construction status', d ? labelOf(CONSTRUCTION, d.construction_status) : '…'],
  ]
  return (
    <Drawer
      open
      title={`Unit ${unit.number}`}
      subtitle="Inventory preview"
      onClose={onClose}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={onOpenInRegister}>
            Open in property register
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <dl className="grid gap-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="rounded-control border border-line px-3 py-2">
              <dt className="text-caption text-foreground-muted">{label}</dt>
              <dd className="text-body text-foreground-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {detail.error !== undefined && !d && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            Could not load the unit. {errorMessage(detail.error)}
          </p>
        )}
        <p className="rounded-control bg-info-soft px-3 py-2 text-caption text-info">
          Inventory preview: ownership is set here, mortgage in the Mortgage register, sales status
          through CRM and construction status from site progress.
        </p>
      </div>
    </Drawer>
  )
}
