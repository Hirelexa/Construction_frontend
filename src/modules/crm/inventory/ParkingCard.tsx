import { useState } from 'react'
import { Badge, Card, Segmented } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { ApiArea, Slot } from './api'
import ParkingLayout from './ParkingLayout'

const SLOT_CLASS: Record<Slot['status'], string> = {
  allotted: 'bg-teal',
  separate_sale: 'bg-mint',
  free: 'bg-surface border border-line-input',
}
const SLOT_LABEL: Record<Slot['status'], string> = {
  allotted: 'Allotted',
  separate_sale: 'For separate sale',
  free: 'Free',
}

type Props = {
  projectId: string
  areas: readonly ApiArea[]
  slots: readonly Slot[]
  /** The flat selected on the page: its bays are outlined. */
  selectedId: string
  flatsWithParking: number
}

/** Car parking by basement: bays in two rows either side of the driveway, plus a list view. */
export default function ParkingCard({
  projectId,
  areas,
  slots,
  selectedId,
  flatsWithParking,
}: Props) {
  const [areaId, setAreaId] = useState(areas[0]?.id ?? '')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const area = areas.find((a) => a.id === areaId) ?? areas[0]
  const inArea = slots.filter((s) => s.areaId === area?.id).sort((a, b) => a.bay - b.bay)
  const half = Math.ceil(inArea.length / 2)

  const cell = (s: Slot) => (
    <div
      key={s.id}
      title={`${s.area} · bay ${s.bay} · ${SLOT_LABEL[s.status]}${s.unitNumber ? ` · ${s.unitNumber}` : ''}`}
      className={cn(
        'flex h-[28px] min-w-0 flex-1 items-center justify-center rounded-[5px] text-[10px] font-medium',
        SLOT_CLASS[s.status],
        s.unitId === selectedId && 'ring-2 ring-brand ring-offset-1',
      )}
    >
      {String(s.bay).padStart(3, '0')}
    </div>
  )

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">
            Car parking · {slots.length} slots
          </div>
          <h2 className="text-heading">
            {area
              ? `${area.name}${inArea.length ? ` · bays ${inArea[0].bay}–${inArea[inArea.length - 1].bay}` : ''}`
              : 'No parking areas'}
          </h2>
        </div>
        {area && (
          <div className="flex gap-2">
            <Segmented
              label="Parking view"
              value={view}
              onChange={setView}
              options={[
                { id: 'grid', label: 'Grid' },
                { id: 'list', label: 'List' },
              ]}
            />
            {areas.length > 1 && (
              <Segmented
                label="Basement"
                value={area.id}
                onChange={setAreaId}
                options={areas.map((a) => ({ id: a.id, label: a.name }))}
              />
            )}
          </div>
        )}
      </div>
      <ParkingLayout projectId={projectId} />
      {view === 'grid' ? (
        <div className="thin-scroll overflow-x-auto">
          <div className="min-w-[520px]">
            <div className="flex gap-[4px]">{inArea.slice(0, half).map(cell)}</div>
            <div className="my-2 rounded-[5px] bg-canvas py-[3px] text-center text-caption text-foreground-muted">
              Driveway →
            </div>
            <div className="flex gap-[4px]">{inArea.slice(half).map(cell)}</div>
          </div>
        </div>
      ) : (
        <div className="thin-scroll max-h-[260px] overflow-auto">
          <table className="w-full text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                <th className="border-b border-line px-2 py-2 font-medium">Bay</th>
                <th className="border-b border-line px-2 py-2 font-medium">Status</th>
                <th className="border-b border-line px-2 py-2 font-medium">Linked flat</th>
              </tr>
            </thead>
            <tbody>
              {inArea.map((s) => (
                <tr key={s.id} className="border-b border-line">
                  <td className="px-2 py-[6px] font-semibold">{s.bay}</td>
                  <td className="px-2 py-[6px]">
                    <Badge
                      tone={
                        s.status === 'allotted'
                          ? 'info'
                          : s.status === 'separate_sale'
                            ? 'success'
                            : 'neutral'
                      }
                    >
                      {SLOT_LABEL[s.status]}
                    </Badge>
                  </td>
                  <td className="px-2 py-[6px]">{s.unitNumber ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-foreground-muted">
        <span className="flex items-center gap-[6px]">
          <span className="h-[10px] w-[10px] rounded-[3px] bg-teal" />
          Allotted
        </span>
        <span className="flex items-center gap-[6px]">
          <span className="h-[10px] w-[10px] rounded-[3px] bg-mint" />
          For separate sale
        </span>
        <span className="flex items-center gap-[6px]">
          <span className="h-[10px] w-[10px] rounded-[3px] border border-line-input" />
          Free
        </span>
        <span className="flex items-center gap-[6px]">
          <span className="h-[10px] w-[10px] rounded-[3px] ring-2 ring-brand" />
          Linked to selected flat
        </span>
        <span className="ml-auto">{flatsWithParking} flats have parking linked</span>
      </div>
    </Card>
  )
}
