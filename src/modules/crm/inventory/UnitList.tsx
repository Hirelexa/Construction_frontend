import { useMemo, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Pagination, type BadgeTone } from '@shared/components'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { inr } from '@shared/utils/format'
import { cn } from '@shared/utils/cn'
import { loadUnitsPage, type ApiTower, type ApiUnitType, type Unit } from './api'

const TONE: Record<UnitStatus, BadgeTone> = {
  open: 'success',
  not_released: 'neutral',
  hold: 'warning',
  booked: 'info',
  registered: 'outline',
}

type Props = {
  projectId: string
  towers: readonly ApiTower[]
  unitTypes: readonly ApiUnitType[]
  statuses: readonly UnitStatus[]
  typeIds: readonly string[]
  facings: readonly string[]
  /** Bays allotted to each flat, by flat id. */
  parking: ReadonlyMap<string, string[]>
  selectedId: string
  rev: number
  onSelect: (u: Unit) => void
}

/** Flat list view: server-paged (20 per page) with the same filters as the elevation grid. */
export default function UnitList({
  projectId,
  towers,
  unitTypes,
  statuses,
  typeIds,
  facings,
  parking,
  selectedId,
  rev,
  onSelect,
}: Props) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const filterKey = JSON.stringify({ statuses, typeIds, facings })
  const [pagedFor, setPagedFor] = useState(filterKey)
  if (pagedFor !== filterKey) {
    setPagedFor(filterKey)
    setPage(1)
  }

  const towerName = useMemo(() => new Map(towers.map((t) => [t.id, t.name])), [towers])
  const typeNames = useMemo(() => new Map(unitTypes.map((t) => [t.id, t.name])), [unitTypes])
  const result = useAsync(
    `unit-list:${projectId}:${filterKey}:${page}:${rows}:${rev}`,
    () => loadUnitsPage(projectId, { statuses, typeIds, facings, page, limit: rows, typeNames }),
  )
  const slice = result.data?.items ?? []
  const total = result.data?.total ?? 0

  return (
    <div>
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-body">
          <thead>
            <tr className="text-label uppercase text-foreground-muted">
              {[
                'Unit',
                'Type',
                'Tower',
                'Floor',
                'Facing',
                'Saleable',
                'Price',
                'Parking',
                'Status',
              ].map((h) => (
                <th key={h} className="border-b border-line px-2 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.loading && !result.data && (
              <tr>
                <td colSpan={9} className="px-2 py-6 text-center text-foreground-muted">
                  Loading flats…
                </td>
              </tr>
            )}
            {result.error ? (
              <tr>
                <td colSpan={9} className="px-2 py-6 text-center text-red-600">
                  {errorMessage(result.error)}
                </td>
              </tr>
            ) : null}
            {slice.map((u) => (
              <tr
                key={u.id}
                onClick={() => onSelect(u)}
                className={cn(
                  'cursor-pointer border-b border-line hover:bg-hover',
                  u.id === selectedId && 'bg-pale',
                )}
              >
                <td className="px-2 py-2 font-semibold">{u.number}</td>
                <td className="px-2 py-2">{u.type}</td>
                <td className="px-2 py-2">{towerName.get(u.towerId) ?? ''}</td>
                <td className="px-2 py-2">{u.floor}</td>
                <td className="px-2 py-2">{u.facing}</td>
                <td className="px-2 py-2">{u.saleable.toLocaleString('en-IN')} sq ft</td>
                <td className="px-2 py-2">{inr(u.price)}</td>
                <td className="px-2 py-2">{parking.get(u.id)?.join(', ') ?? '—'}</td>
                <td className="px-2 py-2">
                  <Badge tone={TONE[u.status]}>{UNIT_STATUS_LABEL[u.status]}</Badge>
                </td>
              </tr>
            ))}
            {!result.loading && !result.error && slice.length === 0 && (
              <tr>
                <td colSpan={9} className="px-2 py-6 text-center text-foreground-muted">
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
          total={total}
          onPage={setPage}
          onRows={(n) => (setRows(n), setPage(1))}
          rowOptions={[20, 50, 100]}
        />
      </div>
    </div>
  )
}
