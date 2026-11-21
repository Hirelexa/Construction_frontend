import { useMemo, useState } from 'react'
import { Eye, FileText } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, Checkbox, Chip, PageHeader, Segmented } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { UNIT_STATUSES, UNIT_STATUS_LABEL, unitCounts, towerStats } from '@shared/data/selectors'
import type { Facing, UnitStatus, UnitType } from '@shared/data/types'
import { INVENTORY_LABEL } from '@shared/layout/navigation'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
import { pct } from '@shared/utils/format'
import ElevationGrid from './ElevationGrid'
import { OpenUnitsModal, PriceListModal } from './modals'
import ParkingCard from './ParkingCard'
import SelectedFlat from './SelectedFlat'
import UnitList from './UnitList'
import { UNIT_DOT } from './colors'

const TYPES: UnitType[] = ['2 BHK', '3 BHK']
const FACINGS: Facing[] = ['East', 'West', 'North']
const DEFAULT_UNIT = 'A-0904'

function toggle<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item]
}

export default function InventoryPage() {
  const d = useDataset()
  const headerLine = useHeaderLine(INVENTORY_LABEL)
  const [params, setParams] = useSearchParams()
  const [statuses, setStatuses] = useState<UnitStatus[]>([...UNIT_STATUSES])
  const [types, setTypes] = useState<UnitType[]>([...TYPES])
  const [facings, setFacings] = useState<Facing[]>([])
  const [view, setView] = useState<'elevation' | 'list'>('elevation')
  const [priceList, setPriceList] = useState(false)
  const [openUnits, setOpenUnits] = useState(false)

  const selectedId = params.get('unit') ?? DEFAULT_UNIT
  const select = (id: string) => setParams({ unit: id }, { replace: true })
  const counts = useMemo(() => unitCounts(d.units), [d.units])
  const stats = useMemo(() => towerStats(d.units), [d.units])
  const unit = d.units.find((u) => u.id === selectedId) ?? d.units[0]

  const matches = (u: (typeof d.units)[number]) =>
    statuses.includes(u.status) &&
    types.includes(u.type) &&
    (facings.length === 0 || facings.includes(u.facing))
  const visible = useMemo(
    () => d.units.filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d.units, statuses, types, facings],
  )

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={headerLine}
        title="Unit inventory"
        subtitle="Flats and car parking across every tower, floor by floor. Units become available to the sales team once they are released for booking."
        kpis={[
          {
            label: 'Available',
            value: String(counts.open),
            note: 'Open for booking',
          },
          {
            label: 'Absorption',
            value: `${pct(counts.booked + counts.registered, d.units.length)}%`,
            note: `${counts.booked + counts.registered} of ${d.units.length} units sold`,
          },
          {
            label: 'On hold',
            value: String(counts.hold),
            note: `${counts.not_released} not yet released`,
          },
        ]}
        actions={
          <>
            <Button variant="primary" onClick={() => setOpenUnits(true)}>
              <Eye size={14} className="mr-2" /> Release units for booking
            </Button>
            <Button onClick={() => setPriceList(true)}>
              <FileText size={14} className="mr-2" /> Price list
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[220px_minmax(0,1fr)_300px]">
        <Card className="flex flex-col gap-4">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Status</div>
            <div className="mt-2 flex flex-col gap-2">
              {UNIT_STATUSES.map((s) => (
                <div key={s} className="flex items-center justify-between">
                  <Checkbox
                    checked={statuses.includes(s)}
                    onChange={() => setStatuses((l) => toggle(l, s))}
                    label={
                      <span className="flex items-center gap-2">
                        <span className={`h-[10px] w-[10px] rounded-[3px] ${UNIT_DOT[s]}`} />
                        {UNIT_STATUS_LABEL[s]}
                      </span>
                    }
                  />
                  <span className="text-caption text-foreground-muted">{counts[s]}</span>
                </div>
              ))}
            </div>
          </div>
          <hr className="border-line" />
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Type</div>
            <div className="mt-2 flex flex-col gap-2">
              {TYPES.map((t) => (
                <Checkbox
                  key={t}
                  checked={types.includes(t)}
                  onChange={() => setTypes((l) => toggle(l, t))}
                  label={t}
                />
              ))}
            </div>
          </div>
          <hr className="border-line" />
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Facing</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {FACINGS.map((f) => (
                <Chip
                  key={f}
                  active={facings.includes(f)}
                  onClick={() => setFacings((l) => toggle(l, f))}
                >
                  {f}
                </Chip>
              ))}
            </div>
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Card>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-heading">Tower elevations</h2>
                <div className="text-caption text-foreground-muted">
                  {d.units.length} flats · select a unit to view its details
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
                units={d.units}
                stats={stats}
                matches={matches}
                selectedId={unit.id}
                onSelect={select}
              />
            ) : (
              <UnitList units={visible} selectedId={unit.id} onSelect={select} />
            )}
          </Card>
          <ParkingCard parking={d.parking} units={d.units} selected={unit} />
        </div>

        <SelectedFlat unit={unit} />
      </div>

      <PriceListModal open={priceList} onClose={() => setPriceList(false)} units={d.units} />
      <OpenUnitsModal open={openUnits} onClose={() => setOpenUnits(false)} units={d.units} />
    </div>
  )
}
