import { useMemo } from 'react'
import { UNIT_STATUS_LABEL, UNIT_STATUS_LETTER, UNIT_STATUSES } from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import type { ApiTower, Unit } from './api'
import { UNIT_CELL, UNIT_DOT } from './colors'

type Props = {
  towers: readonly ApiTower[]
  units: readonly Unit[]
  matches: (u: Unit) => boolean
  selectedId: string
  onSelect: (u: Unit) => void
}

/** Floor-by-floor tower elevations: one lettered cell per flat. */
export default function ElevationGrid({ towers, units, matches, selectedId, onSelect }: Props) {
  // One pass to group the flats by tower and floor, instead of filtering for every cell.
  const byFloor = useMemo(() => {
    const map = new Map<string, Unit[]>()
    for (const u of units) {
      const key = `${u.towerId}:${u.floor}`
      map.set(key, [...(map.get(key) ?? []), u])
    }
    for (const row of map.values()) row.sort((a, b) => a.position - b.position)
    return map
  }, [units])
  const openByTower = useMemo(() => {
    const map = new Map<string, number>()
    for (const u of units)
      if (u.status === 'open') map.set(u.towerId, (map.get(u.towerId) ?? 0) + 1)
    return map
  }, [units])

  return (
    <>
      <div className="thin-scroll flex gap-8 overflow-x-auto pb-2">
        {towers.map((t) => {
          const floors = Array.from({ length: t.floors }, (_, i) => t.floors - i)
          return (
            <div key={t.id} className="shrink-0">
              <div className="text-subheading">Tower {t.name}</div>
              <div className="mb-2 text-caption text-foreground-muted">
                {t.floors} floors · {openByTower.get(t.id) ?? 0} open
              </div>
              <div className="flex flex-col gap-[3px]">
                {floors.map((floor) => (
                  <div key={floor} className="flex items-center gap-[6px]">
                    <span className="w-[18px] text-right text-tag font-normal text-foreground-muted">
                      {floor}
                    </span>
                    <div className="flex gap-[3px]">
                      {(byFloor.get(`${t.id}:${floor}`) ?? []).map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          title={`${u.number} · ${UNIT_STATUS_LABEL[u.status]}`}
                          aria-label={`${u.number} ${UNIT_STATUS_LABEL[u.status]}`}
                          aria-pressed={u.id === selectedId}
                          onClick={() => onSelect(u)}
                          className={cn(
                            'flex h-[21px] w-[24px] items-center justify-center rounded-[5px] text-[10px] font-semibold',
                            UNIT_CELL[u.status],
                            !matches(u) && 'opacity-25',
                            u.id === selectedId && 'ring-2 ring-brand ring-offset-1',
                          )}
                        >
                          {UNIT_STATUS_LETTER[u.status]}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-caption text-foreground-muted">
        {UNIT_STATUSES.map((s) => (
          <span key={s} className="flex items-center gap-[6px]">
            <span className={cn('h-[10px] w-[10px] rounded-[3px]', UNIT_DOT[s])} />
            {UNIT_STATUS_LETTER[s]} = {UNIT_STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </>
  )
}
