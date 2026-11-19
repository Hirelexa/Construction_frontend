import { useState } from 'react'
import { Badge, Pagination, type BadgeTone } from '@shared/components'
import { UNIT_STATUS_LABEL, unitPrice } from '@shared/data/selectors'
import type { Unit, UnitStatus } from '@shared/data/types'
import { inr } from '@shared/utils/format'
import { cn } from '@shared/utils/cn'

const TONE: Record<UnitStatus, BadgeTone> = {
  open: 'success',
  not_released: 'neutral',
  hold: 'warning',
  booked: 'info',
  registered: 'outline',
}

type Props = { units: readonly Unit[]; selectedId: string; onSelect: (id: string) => void }

/** Flat list view: the same filters as the elevation, one row per flat. */
export default function UnitList({ units, selectedId, onSelect }: Props) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(10)
  const slice = units.slice((page - 1) * rows, page * rows)
  return (
    <div>
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-body">
          <thead>
            <tr className="text-label uppercase text-foreground-muted">
              {['Unit', 'Type', 'Floor', 'Facing', 'Saleable', 'Price', 'Parking', 'Status'].map(
                (h) => (
                  <th key={h} className="border-b border-line px-2 py-2 font-medium">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {slice.map((u) => (
              <tr
                key={u.id}
                onClick={() => onSelect(u.id)}
                className={cn(
                  'cursor-pointer border-b border-line hover:bg-hover',
                  u.id === selectedId && 'bg-pale',
                )}
              >
                <td className="px-2 py-2 font-semibold">{u.id}</td>
                <td className="px-2 py-2">{u.type}</td>
                <td className="px-2 py-2">{u.floor}</td>
                <td className="px-2 py-2">{u.facing}</td>
                <td className="px-2 py-2">{u.saleable.toLocaleString('en-IN')} sq ft</td>
                <td className="px-2 py-2">{inr(unitPrice(u))}</td>
                <td className="px-2 py-2">{u.parkingId ?? '—'}</td>
                <td className="px-2 py-2">
                  <Badge tone={TONE[u.status]}>{UNIT_STATUS_LABEL[u.status]}</Badge>
                </td>
              </tr>
            ))}
            {slice.length === 0 && (
              <tr>
                <td colSpan={8} className="px-2 py-6 text-center text-foreground-muted">
                  No flats match the filters
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3">
        <Pagination
          page={page}
          rows={rows}
          total={units.length}
          onPage={setPage}
          onRows={(n) => (setRows(n), setPage(1))}
          rowOptions={[10, 20, 50]}
        />
      </div>
    </div>
  )
}
