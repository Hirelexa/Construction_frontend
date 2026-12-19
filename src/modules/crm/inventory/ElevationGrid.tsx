import { useMemo } from 'react'
import { UNIT_STATUS_LABEL, UNIT_STATUS_LETTER } from '@shared/data/selectors'
import { cn } from '@shared/utils/cn'
import { Building2, Dumbbell, Gamepad2, Baby, Laptop, PartyPopper, Waves } from 'lucide-react'
import type { ApiFloorFacility, ApiParkingLevel, ApiTower, Unit } from './api'
import { facilityLabel } from './facilities'
import { UNIT_CELL } from './colors'
import { towerLabel } from '@shared/utils/format'

type Props = {
  towers: readonly ApiTower[]
  units: readonly Unit[]
  matches: (u: Unit) => boolean
  selectedId: string
  onSelect: (u: Unit) => void
  /** A double click: open the flat (its floor plan page, when it has one). */
  onOpen?: (u: Unit) => void
  /** The flat under the pointer, or null once the pointer leaves the towers. */
  onHover?: (u: Unit | null) => void
  /** The bays of each tower's basement levels, by status; drawn below the ground floor. */
  parking?: readonly ApiParkingLevel[]
  /** Set up or edit a tower's parking; without it the towers show no parking buttons. */
  onParking?: (tower: ApiTower) => void
  /** What each floor of a clubhouse or other building is (swimming pool, gym ...). */
  facilities?: readonly ApiFloorFacility[]
  /** Name a floor of a clubhouse; without it the floors can only be read. */
  onFacility?: (tower: ApiTower, floor: number, facility?: ApiFloorFacility) => void
  /** Add one more basement level under a tower; without it the ground line has no "+" button. */
  onAddBasement?: (tower: ApiTower) => void
}

/** The most basement levels the server allows under one tower. */
const MAX_BASEMENTS = 10

const FACILITY_ICON = {
  swimming_pool: Waves,
  gym: Dumbbell,
  party_hall: PartyPopper,
  indoor_games: Gamepad2,
  coworking: Laptop,
  kids_play: Baby,
} as const

/** Floor-by-floor tower elevations: one lettered cell per flat. */
export default function ElevationGrid({
  towers,
  units,
  matches,
  selectedId,
  onSelect,
  onOpen,
  onHover,
  parking = [],
  onParking,
  facilities = [],
  onFacility,
  onAddBasement,
}: Props) {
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
  // The bays on each basement level of each tower (a tower may have more than one area).
  const bays = useMemo(() => {
    const map = new Map<string, { free: number; allotted: number; total: number }>()
    for (const p of parking) {
      if (!p.tower_id) continue
      const key = `${p.tower_id}:${p.level_code}`
      const was = map.get(key) ?? { free: 0, allotted: 0, total: 0 }
      map.set(key, {
        free: was.free + p.free + p.separate_sale,
        allotted: was.allotted + p.allotted,
        total: was.total + p.total,
      })
    }
    return map
  }, [parking])
  const facilityOf = useMemo(
    () => new Map(facilities.map((f) => [`${f.tower_id}:${f.floor}`, f])),
    [facilities],
  )
  const openByTower = useMemo(() => {
    const map = new Map<string, number>()
    for (const u of units)
      if (u.status === 'open') map.set(u.towerId, (map.get(u.towerId) ?? 0) + 1)
    return map
  }, [units])

  return (
    <>
      <div
        className="thin-scroll flex gap-12 overflow-x-auto px-2 pb-4"
        onMouseLeave={() => onHover?.(null)}
      >
        {towers.map((t) => {
          const floors = Array.from({ length: t.floors }, (_, i) => t.floors - i)
          const isTower = (t.kind ?? 'tower') === 'tower'
          return (
            <div key={t.id} className="flex shrink-0 flex-col">
              {/* Centred over the facade: the same insets as the building (floor numbers on the
                  left, the side wall on the right). The gap below leaves room for the tallest
                  tower to grow on hover without covering its caption. */}
              <div className="mb-7 ml-[26px] pr-[26px] text-center">
                <div className="text-subheading">{isTower ? towerLabel(t.name) : t.name}</div>
                <div className="text-caption text-foreground-muted">
                  {t.floors} floors ·{' '}
                  {isTower ? `${openByTower.get(t.id) ?? 0} open` : `${t.kind} (no flats)`}
                </div>
                {onParking && isTower && (t.parking_levels ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => onParking(t)}
                    className="mt-0.5 cursor-pointer text-caption text-brand hover:underline"
                  >
                    Edit parking
                  </button>
                )}
              </div>
              {/* The tower drawn as a block seen from the front-right: the facade is the real
                  grid, the side wall and the roof are flat shapes skewed into place. */}
              <div className="group relative mt-auto ml-[26px] pt-[16px] pr-[26px] pb-[10px]">
                {/* On hover the building rises a little off its base and grows, while its shadow
                    stays on the ground and softens, so the tower pops out of the page. */}
                <div
                  className={cn(
                    'relative rounded-[3px] px-[7px] pt-[7px] pb-[3px]',
                    'origin-bottom transition-[transform,filter] duration-200 ease-out motion-reduce:transition-none',
                    'group-hover:-translate-y-[4px] group-hover:scale-[1.035]',
                    'group-hover:drop-shadow-[0_16px_18px_rgba(30,40,90,0.22)]',
                  )}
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
                        {!isTower && (
                          <FloorLabel
                            building={t}
                            floor={floor}
                            facility={facilityOf.get(`${t.id}:${floor}`)}
                            onFacility={onFacility}
                          />
                        )}
                        {(byFloor.get(`${t.id}:${floor}`) ?? []).map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            title={`${u.number} · ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-label={`${u.number} ${UNIT_STATUS_LABEL[u.status]}`}
                            aria-pressed={u.id === selectedId}
                            onClick={() => onSelect(u)}
                            onDoubleClick={() => onOpen?.(u)}
                            onMouseEnter={() => onHover?.(u)}
                            className={cn(
                              'flex h-[21px] w-[24px] cursor-pointer items-center justify-center rounded-[4px] text-[10px] font-semibold select-none',
                              // A raised key: a light top bevel, a darker edge underneath and a soft
                              // drop shadow. Hover lifts it, pressing pushes it down onto its edge.
                              'border border-black/10 bg-linear-to-b from-white/35 to-transparent',
                              'shadow-[0_3px_0_rgba(40,50,90,0.32),0_4px_6px_rgba(40,50,90,0.18),inset_0_1px_0_rgba(255,255,255,0.8)]',
                              'transition-[transform,box-shadow,filter] duration-100 ease-out',
                              'hover:-translate-y-[1px] hover:brightness-105 hover:shadow-[0_4px_0_rgba(40,50,90,0.32),0_6px_10px_rgba(40,50,90,0.22),inset_0_1px_0_rgba(255,255,255,0.85)]',
                              'active:translate-y-[2px] active:brightness-95 active:shadow-[0_1px_0_rgba(40,50,90,0.32),inset_0_1px_2px_rgba(40,50,90,0.25)]',
                              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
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
                  {onAddBasement && isTower && (
                    <button
                      type="button"
                      onClick={() => onAddBasement(t)}
                      disabled={(t.parking_levels ?? 0) >= MAX_BASEMENTS}
                      title={
                        (t.parking_levels ?? 0) >= MAX_BASEMENTS
                          ? `A tower can have at most ${MAX_BASEMENTS} basements.`
                          : `Add basement B${(t.parking_levels ?? 0) + 1} under ${towerLabel(t.name)}`
                      }
                      className="mt-[6px] flex min-h-[22px] w-full cursor-pointer items-center justify-center gap-1 rounded-[4px] border border-dashed border-[#6b7396] text-[11px] font-semibold text-[#44507d] hover:bg-white/60 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      + Basement B{(t.parking_levels ?? 0) + 1}
                    </button>
                  )}
                  {onParking && isTower && (t.parking_levels ?? 0) === 0 && (
                    <button
                      type="button"
                      onClick={() => onParking(t)}
                      className="mt-[6px] flex min-h-[27px] w-full cursor-pointer items-center justify-center gap-1 rounded-[4px] border border-dashed border-[#6b7396] text-[11px] font-semibold text-[#44507d] hover:bg-white/60"
                    >
                      + Add parking
                    </button>
                  )}
                  {(t.parking_levels ?? 0) > 0 && (
                    <div
                      role="group"
                      aria-label={`${towerLabel(t.name)} parking`}
                      className="mt-[6px] flex flex-col gap-[4px] border-t-[3px] border-t-[#6b7396] pt-[6px]"
                    >
                      {Array.from({ length: t.parking_levels ?? 0 }, (_, i) => `B${i + 1}`).map(
                        (code) => {
                          const level = bays.get(`${t.id}:${code}`)
                          return (
                            <div
                              key={code}
                              title={
                                level
                                  ? `${code} parking · ${level.total} bays`
                                  : `${code} parking · no bays added yet`
                              }
                              className="relative flex min-h-[27px] items-center justify-center rounded-[4px] px-2 text-[10px] font-semibold text-white"
                              style={{
                                background: 'linear-gradient(180deg, #8e99bd 0%, #6b7396 100%)',
                              }}
                            >
                              <span className="absolute top-1/2 right-full mr-[10px] w-[18px] -translate-y-1/2 text-right text-tag font-normal text-foreground-muted">
                                {code}
                              </span>
                              {level
                                ? `${level.free} free · ${level.allotted} allotted`
                                : 'no bays yet'}
                            </div>
                          )
                        },
                      )}
                    </div>
                  )}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[10px] bottom-0 left-[-4px] h-[8px] rounded-full transition-[opacity,transform] duration-200 ease-out group-hover:scale-x-90 group-hover:opacity-60 motion-reduce:transition-none"
                  style={{ background: 'rgba(30, 40, 90, 0.16)', filter: 'blur(5px)' }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

/** One floor of a clubhouse: its name and an icon for its type, or, for a manager, a prompt. */
function FloorLabel({
  building,
  floor,
  facility,
  onFacility,
}: {
  building: ApiTower
  floor: number
  facility?: ApiFloorFacility
  onFacility?: (tower: ApiTower, floor: number, facility?: ApiFloorFacility) => void
}) {
  const Icon = (facility && FACILITY_ICON[facility.kind as keyof typeof FACILITY_ICON]) || Building2
  const text = facility ? facility.name : onFacility ? '+ Name this floor' : building.name
  const title = facility
    ? `${facility.name} · ${facilityLabel(facility.kind)}${facility.notes ? ` · ${facility.notes}` : ''}`
    : `${building.name} · floor ${floor}`
  const body = (
    <>
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      <span className="truncate">{text}</span>
    </>
  )
  const classes = cn(
    'flex min-w-[130px] max-w-[170px] items-center justify-center gap-1 px-2 text-[10px] font-medium',
    facility ? 'text-foreground-ink' : 'text-foreground-muted',
  )
  return onFacility ? (
    <button
      type="button"
      title={title}
      aria-label={`${building.name} floor ${floor}: ${facility ? facility.name : 'not named'}`}
      onClick={() => onFacility(building, floor, facility)}
      className={cn(classes, 'cursor-pointer rounded-[4px] hover:bg-white/70')}
    >
      {body}
    </button>
  ) : (
    <span title={title} className={classes}>
      {body}
    </span>
  )
}
