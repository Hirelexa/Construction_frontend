import {
  UNIT_STATUS_LABEL,
  UNIT_STATUS_LETTER,
  UNIT_STATUSES,
  type TowerStat,
} from '@shared/data/selectors'
import type { Unit } from '@shared/data/types'
import { cn } from '@shared/utils/cn'
import { UNIT_CELL, UNIT_DOT } from './colors'

type Props = {
  units: readonly Unit[]
  stats: readonly TowerStat[]
  matches: (u: Unit) => boolean
  selectedId: string
  onSelect: (id: string) => void
}

/** Floor-by-floor tower elevations: one lettered cell per flat. */
export default function ElevationGrid({ units, stats, matches, selectedId, onSelect }: Props) {
  return (
    <>
      <div className="thin-scroll flex gap-8 overflow-x-auto pb-2">
        {stats.map((t) => {
          const floors = Array.from({ length: t.floors }, (_, i) => t.floors - i)
          return (
            <div key={t.tower} className="shrink-0">
              <div className="text-subheading">Tower {t.tower}</div>
              <div className="mb-2 text-caption text-foreground-muted">
                {t.floors} floors · {t.counts.open} open
              </div>
              <div className="flex flex-col gap-[3px]">
                {floors.map((floor) => (
                  <div key={floor} className="flex items-center gap-[6px]">
                    <span className="w-[18px] text-right text-tag font-normal text-foreground-muted">
                      {floor}
                    </span>
                    <div className="flex gap-[3px]">
                      {units
                        .filter((u) => u.tower === t.tower && u.floor === floor)
                        .sort((a, b) => a.col - b.col)
                        .map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            title={`${u.id} · ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-label={`${u.id} ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-pressed={u.id === selectedId}
                            onClick={() => onSelect(u.id)}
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
