import { useMemo, useState } from 'react'
import {
  CirclePause,
  DoorOpen,
  Eye,
  FileCheck,
  FileText,
  KeyRound,
  MousePointer2,
  RotateCcw,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, Checkbox, Chip, PageHeader, Segmented } from '@shared/components'
import { useDataset } from '@shared/data/store'
import { UNIT_STATUSES, UNIT_STATUS_LABEL, unitCounts, towerStats } from '@shared/data/selectors'
import type { Facing, UnitStatus, UnitType } from '@shared/data/types'
import { INVENTORY_LABEL } from '@shared/layout/navigation'
import { useHeaderLine } from '@shared/layout/useHeaderLine'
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
  // Hovering a flat previews it in the Selected flat panel. Clicking selects it and freezes
  // the panel on it (arriving with ?unit=… counts as a click); Resume unfreezes it.
  const [frozen, setFrozen] = useState(() => params.has('unit'))
  const [hoverId, setHoverId] = useState<string | null>(null)
  const select = (id: string) => {
    setParams({ unit: id }, { replace: true })
    setFrozen(true)
    setHoverId(null)
  }
  const shownId = !frozen && hoverId ? hoverId : selectedId
  const counts = useMemo(() => unitCounts(d.units), [d.units])
  const stats = useMemo(() => towerStats(d.units), [d.units])
  const unit = d.units.find((u) => u.id === selectedId) ?? d.units[0]
  const shownUnit = d.units.find((u) => u.id === shownId) ?? unit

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
        title={`${counts.open} flats are open for booking across three towers`}
        subtitle="Every cell on an elevation is one flat, coloured by its live status. Select a flat to see its price and parking, or release more units to the sales team."
        kpis={[
          {
            label: 'Available',
            icon: DoorOpen,
            tone: 'var(--color-chart-open)',
            value: String(counts.open),
            note: 'Open for booking',
          },
          {
            label: 'Sold',
            icon: KeyRound,
            tone: 'var(--color-chart-booked)',
            value: String(counts.booked),
            note: 'Booked',
          },
          {
            label: 'On hold',
            icon: CirclePause,
            tone: 'var(--color-chart-hold)',
            value: String(counts.hold),
            note: 'Held for buyers',
          },
          {
            label: 'Registered',
            icon: FileCheck,
            tone: 'var(--color-chart-registered)',
            value: String(counts.registered),
            note: 'Handed over',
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
                  {d.units.length} flats · hover to preview, click to select
                </div>
              </div>
              {frozen ? (
                <button
                  type="button"
                  onClick={() => setFrozen(false)}
                  title="Resume hover preview"
                  className="inline-flex cursor-pointer items-center gap-[6px] rounded-full border border-line-button bg-surface px-3 py-[6px] text-caption font-medium text-foreground-body transition-colors hover:border-brand-light hover:text-brand"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>
                    Locked on <b className="font-semibold text-foreground-ink">{unit.id}</b> ·
                    resume hover
                  </span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-[6px] rounded-full bg-neutral-soft px-3 py-[6px] text-caption text-foreground-muted">
                  <MousePointer2 size={13} aria-hidden="true" /> Hover preview on
                </span>
              )}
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
                onHover={setHoverId}
              />
            ) : (
              <UnitList units={visible} selectedId={unit.id} onSelect={select} />
            )}
          </Card>
          <ParkingCard parking={d.parking} units={d.units} selected={unit} />
        </div>

        <div className="flex flex-col gap-4">
          <SelectedFlat unit={shownUnit} />
          <Card>
            <h2 className="text-heading">All towers</h2>
            <div className="mt-[3px] text-caption text-foreground-muted">Available of total</div>
            <ul className="mt-2 flex flex-col">
              {stats.map((t) => (
                <li
                  key={t.tower}
                  className="flex items-center gap-3 border-b border-line py-[10px] last:border-b-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-subheading">Tower {t.tower}</div>
                    <div className="text-caption text-foreground-muted">
                      {t.floors} floors · {t.flats} flats
                    </div>
                    <div
                      className="mt-[6px] flex h-[6px] gap-px overflow-hidden rounded-full"
                      role="img"
                      aria-label={`Tower ${t.tower}: ${UNIT_STATUSES.map((s) => `${t.counts[s]} ${UNIT_STATUS_LABEL[s]}`).join(', ')}`}
                    >
                      {UNIT_STATUSES.filter((s) => t.counts[s] > 0).map((s) => (
                        <span key={s} className={UNIT_DOT[s]} style={{ flexGrow: t.counts[s] }} />
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-subheading tabular-nums text-brand">{t.counts.open}</div>
                    <div className="text-tag font-normal text-foreground-muted">available</div>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <PriceListModal open={priceList} onClose={() => setPriceList(false)} units={d.units} />
      <OpenUnitsModal open={openUnits} onClose={() => setOpenUnits(false)} units={d.units} />
    </div>
  )
}
