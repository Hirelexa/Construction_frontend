import type { CSSProperties } from 'react'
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
  /** pointer moved onto a flat (id) or off the towers (null) */
  onHover?: (id: string | null) => void
}

/** Depth of the building's roof and side wall, in px (oblique projection at 45°). */
const DEPTH = 18
/** One floor = 22px window + 3px slab. Used to draw floor lines on the side wall. */
const FLOOR_PITCH = 25
const FACADE_PAD = 8

const roofStyle: CSSProperties = {
  height: DEPTH,
  width: `calc(100% - ${DEPTH}px)`,
  transform: 'skewX(-45deg)',
  transformOrigin: 'bottom left',
  background: 'linear-gradient(180deg, #eef3f1 0%, #dce6e2 100%)',
}

const sideStyle: CSSProperties = {
  top: DEPTH,
  width: DEPTH,
  height: `calc(100% - ${DEPTH}px)`,
  transform: 'skewY(-45deg)',
  transformOrigin: 'top left',
  backgroundColor: '#c5d3ce',
  backgroundImage: `repeating-linear-gradient(180deg, rgb(255 255 255 / 0.28) 0 3px, transparent 3px ${FLOOR_PITCH}px)`,
  backgroundPositionY: FACADE_PAD - 3,
}

/**
 * Floor-by-floor tower elevations drawn as 3D buildings: the front face holds one lettered
 * window per flat (clickable), with a shaded roof and side wall for depth.
 */
export default function ElevationGrid({
  units,
  stats,
  matches,
  selectedId,
  onSelect,
  onHover,
}: Props) {
  return (
    <>
      <div
        className="thin-scroll flex items-stretch gap-6 overflow-x-auto px-1 pt-2 pb-3 xl:justify-around"
        onMouseLeave={() => onHover?.(null)}
      >
        {stats.map((t) => {
          const floors = Array.from({ length: t.floors }, (_, i) => t.floors - i)
          return (
            <div key={t.tower} className="flex shrink-0 flex-col">
              <div className="mt-auto flex items-end gap-[6px]">
                {/* floor numbers, aligned to the window rows */}
                <div
                  className="flex flex-col gap-[3px]"
                  style={{ paddingBottom: FACADE_PAD + 8 }}
                  aria-hidden="true"
                >
                  {floors.map((floor) => (
                    <span
                      key={floor}
                      className="h-[22px] w-[18px] text-right text-tag leading-[22px] font-normal text-foreground-muted"
                    >
                      {floor}
                    </span>
                  ))}
                </div>

                <div className="flex flex-col">
                  {/* name sits directly above its own building, flush with the facade */}
                  <div className="mb-3">
                    <div className="text-subheading">Tower {t.tower}</div>
                    <div className="text-caption text-foreground-muted">
                      {t.floors} floors · {t.counts.open} open
                    </div>
                  </div>{' '}
                  {/* the building */}
                  <div className="relative" style={{ paddingTop: DEPTH, paddingRight: DEPTH }}>
                    <div
                      aria-hidden="true"
                      className="absolute top-0 left-0 border border-[#cfdcd7]"
                      style={roofStyle}
                    />
                    {/* rooftop water tank */}
                    <div
                      aria-hidden="true"
                      className="absolute h-[9px] w-[16px] rounded-[2px] border border-[#b5c6c0] bg-[#e8efec]"
                      style={{ top: DEPTH / 2 - 6, left: '42%' }}
                    />
                    <div
                      aria-hidden="true"
                      className="absolute right-0 border-y border-r border-[#b2c3bd]"
                      style={sideStyle}
                    />

                    {/* front facade: one window per flat */}
                    <div
                      className="relative flex flex-col gap-[3px] rounded-t-[2px] border border-[#cfdcd7] bg-[#fbfdfc]"
                      style={{ padding: FACADE_PAD }}
                    >
                      {floors.map((floor) => (
                        <div key={floor} className="flex gap-[3px]">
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
                                onMouseEnter={() => onHover?.(u.id)}
                                onFocus={() => onHover?.(u.id)}
                                className={cn(
                                  'flex h-[22px] w-[24px] cursor-pointer items-center justify-center rounded-[4px] text-[10px] font-semibold',
                                  'shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_1px_0_rgb(16_40_34/0.08)] transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_3px_6px_-2px_rgb(16_40_34/0.35)]',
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
                  {/* ground slab + soft shadow */}
                  <div
                    aria-hidden="true"
                    className="-mx-2 h-[8px] rounded-[3px] bg-[#d8e2de] shadow-[0_10px_16px_-8px_rgb(16_40_34/0.45)]"
                  />
                </div>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-caption text-foreground-muted">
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
