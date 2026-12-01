import { useMemo } from 'react'
import { UNIT_STATUS_LABEL, UNIT_STATUS_LETTER, UNIT_STATUSES } from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import type { ApiTower, Unit } from './api'
import { UNIT_CELL, UNIT_DOT } from './colors'
import { towerLabel } from '@shared/utils/format'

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
      <div className="thin-scroll flex gap-12 overflow-x-auto px-2 pb-4">
        {towers.map((t) => {
          const floors = Array.from({ length: t.floors }, (_, i) => t.floors - i)
          return (
            <div key={t.id} className="shrink-0">
              <div className="text-subheading">{towerLabel(t.name)}</div>
              <div className="mb-3 text-caption text-foreground-muted">
                {t.floors} floors · {openByTower.get(t.id) ?? 0} open
              </div>
              {/* The tower drawn as a block seen from the front-right: the facade is the real
                  grid, the side wall and the roof are flat shapes skewed into place. */}
              <div className="relative ml-[26px] pt-[16px] pr-[26px] pb-[10px]">
                <div
                  className="relative rounded-[3px] px-[7px] pt-[7px] pb-[3px]"
                  style={{
                    background: 'linear-gradient(180deg, #fbfcff 0%, #e8ecf8 100%)',
                    boxShadow: 'inset 0 0 0 1px rgba(120, 130, 170, 0.35)',
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="absolute left-0 w-full"
                    style={{
                      top: -16,
                      height: 16,
                      transformOrigin: 'bottom left',
                      transform: 'skewX(-59.7deg)',
                      background: 'linear-gradient(90deg, #ffffff 0%, #dfe5f5 100%)',
                      boxShadow: 'inset 0 0 0 1px rgba(120, 130, 170, 0.35)',
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-0 h-full"
                    style={{
                      left: '100%',
                      width: 26,
                      transformOrigin: 'top left',
                      transform: 'skewY(-31deg)',
                      background: 'linear-gradient(90deg, #aab4d4 0%, #8e99bd 100%)',
                      boxShadow: 'inset 0 0 0 1px rgba(70, 80, 120, 0.35)',
                    }}
                  />
                  <div className="flex flex-col gap-[4px]">
                    {floors.map((floor) => (
                      <div
                        key={floor}
                        className="relative flex min-h-[27px] items-center gap-[4px] border-b-[3px] border-b-[#b9c1dc] pb-[3px]"
                      >
                        <span className="absolute top-1/2 right-full mr-[10px] w-[18px] -translate-y-1/2 text-right text-tag font-normal text-foreground-muted">
                          {floor}
                        </span>
                        {(byFloor.get(`${t.id}:${floor}`) ?? []).map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            title={`${u.number} · ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-label={`${u.number} ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-pressed={u.id === selectedId}
                            onClick={() => onSelect(u)}
                            className={cn(
                              'flex h-[21px] w-[24px] items-center justify-center rounded-[4px] text-[10px] font-semibold',
                              'shadow-[0_2px_0_rgba(40,50,90,0.28),inset_0_1px_0_rgba(255,255,255,0.65)]',
                              'transition-transform hover:-translate-y-[1px]',
                              UNIT_CELL[u.status],
                              !matches(u) && 'opacity-25',
                              u.id === selectedId && 'ring-2 ring-brand ring-offset-1',
                            )}
                          >
                            {UNIT_STATUS_LETTER[u.status]}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[10px] bottom-0 left-[-4px] h-[8px] rounded-full"
                  style={{ background: 'rgba(30, 40, 90, 0.16)', filter: 'blur(5px)' }}
                />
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
