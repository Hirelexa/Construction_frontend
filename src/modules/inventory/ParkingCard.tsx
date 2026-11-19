import { useState } from 'react'
import { Badge, Card, Segmented } from '@shared/components'
import type { ParkingSlot, Unit } from '@shared/data/types'
import { cn } from '@shared/utils/cn'

const SLOT_CLASS = {
  allotted: 'bg-teal',
  separate: 'bg-mint',
  free: 'bg-surface border border-line-input',
} as const

type Props = { parking: readonly ParkingSlot[]; units: readonly Unit[]; selected: Unit }

/** Car parking by basement: bays in two rows either side of the driveway, plus a list view. */
export default function ParkingCard({ parking, units, selected }: Props) {
  const basements = Array.from(new Set(parking.map((p) => p.basement)))
  const [basement, setBasement] = useState(basements[0] ?? 'B1')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const slots = parking.filter((p) => p.basement === basement)
  const half = Math.ceil(slots.length / 2)
  const first = slots[0]?.bay ?? 1
  const last = slots[slots.length - 1]?.bay ?? 1
  const linked = selected.parkingId

  const cell = (p: ParkingSlot) => (
    <div
      key={p.id}
      title={`${p.id} · ${p.status}${p.unitId ? ` · ${p.unitId}` : ''}`}
      className={cn(
        'flex h-[28px] min-w-0 flex-1 items-center justify-center rounded-[5px] text-[10px] font-medium',
        SLOT_CLASS[p.status],
        p.id === linked && 'ring-2 ring-brand ring-offset-1',
      )}
    >
      {String(p.bay).padStart(3, '0')}
    </div>
  )

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">
            Car parking · {parking.length} slots
          </div>
          <h2 className="text-heading">
            Basement {basement.replace('B', '')} · bays {first}–{last}
          </h2>
        </div>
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
          <Segmented
            label="Basement"
            value={basement}
            onChange={setBasement}
            options={basements.map((b) => ({ id: b, label: b }))}
          />
        </div>
      </div>
      {view === 'grid' ? (
        <div className="thin-scroll overflow-x-auto">
          <div className="min-w-[520px]">
            <div className="flex gap-[4px]">{slots.slice(0, half).map(cell)}</div>
            <div className="my-2 rounded-[5px] bg-canvas py-[3px] text-center text-caption text-foreground-muted">
              Driveway →
            </div>
            <div className="flex gap-[4px]">{slots.slice(half).map(cell)}</div>
          </div>
        </div>
      ) : (
        <div className="thin-scroll max-h-[260px] overflow-auto">
          <table className="w-full text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                <th className="border-b border-line px-2 py-2 font-medium">Slot</th>
                <th className="border-b border-line px-2 py-2 font-medium">Status</th>
                <th className="border-b border-line px-2 py-2 font-medium">Linked flat</th>
              </tr>
            </thead>
            <tbody>
              {slots.map((p) => (
                <tr key={p.id} className="border-b border-line">
                  <td className="px-2 py-[6px] font-semibold">{p.id}</td>
                  <td className="px-2 py-[6px]">
                    <Badge
                      tone={
                        p.status === 'allotted'
                          ? 'info'
                          : p.status === 'separate'
                            ? 'success'
                            : 'neutral'
                      }
                    >
                      {p.status === 'separate'
                        ? 'For separate sale'
                        : p.status === 'allotted'
                          ? 'Allotted'
                          : 'Free'}
                    </Badge>
                  </td>
                  <td className="px-2 py-[6px]">{p.unitId ?? '—'}</td>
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
        <span className="ml-auto">
          {units.filter((u) => u.parkingId).length} flats have parking linked
        </span>
      </div>
    </Card>
  )
}
