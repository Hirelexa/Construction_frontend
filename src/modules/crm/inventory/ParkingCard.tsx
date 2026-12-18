import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { Badge, Button, Card, Segmented } from '@shared/components'
import { cn } from '@shared/utils/cn'
import type { ApiArea, ApiTower, Slot } from './api'
import ParkingLayout from './ParkingLayout'
import ParkingLevelEditor from './ParkingLevelEditor'
import { bayLabel, gridRows, layoutOf, levelsOf, parseLayout } from './levelGrid'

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
  towers: readonly ApiTower[]
  slots: readonly Slot[]
  /** The flat selected on the page: its bays are outlined. */
  selectedId: string
  flatsWithParking: number
  /** Whether the person can change the layout (inventory:manage). */
  canManage: boolean
  /** Load the inventory again after the layout or a bay was changed. */
  onChanged: () => void
}

/**
 * Car parking one basement level at a time (B1 | B2 ...): the bays in rows as the level was laid
 * out, a driveway where it was put, a list view, and for managers an "Edit layout" mode.
 */
export default function ParkingCard({
  projectId,
  areas,
  towers,
  slots,
  selectedId,
  flatsWithParking,
  canManage,
  onChanged,
}: Props) {
  const [areaId, setAreaId] = useState(areas[0]?.id ?? '')
  const [levelCode, setLevelCode] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState({ perRow: '', driveway: '' })
  const [pickedId, setPickedId] = useState<string | null>(null)
  const area = areas.find((a) => a.id === areaId) ?? areas[0]
  const levels = levelsOf(area, slots, towers)
  const level = levels.includes(levelCode) ? levelCode : (levels[0] ?? '')
  const bays = slots
    .filter((s) => s.areaId === area?.id && s.level === level)
    .sort((a, b) => a.bay - b.bay)
  const saved = area ? layoutOf(area, level, bays.length) : { bays_per_row: 1, driveway_after: 0 }
  const draft = parseLayout(text.perRow, text.driveway)
  const shown = editing && 'layout' in draft ? draft.layout : saved
  const rows = gridRows(bays, shown)
  const picked = bays.find((b) => b.id === pickedId) ?? null

  const startEditing = (code: string) => {
    const l = area
      ? layoutOf(area, code, slots.filter((s) => s.areaId === area.id && s.level === code).length)
      : saved
    setText({ perRow: String(l.bays_per_row), driveway: String(l.driveway_after) })
  }
  const toggleEditing = () => {
    if (!editing) startEditing(level)
    setPickedId(null)
    setEditing(!editing)
  }
  const chooseLevel = (code: string) => {
    setLevelCode(code)
    setPickedId(null)
    if (editing) startEditing(code)
  }
  const chooseArea = (id: string) => {
    setAreaId(id)
    setLevelCode('')
    setPickedId(null)
    setEditing(false)
  }

  const cell = (s: Slot) => {
    const label = bayLabel(level, bays.indexOf(s))
    const classes = cn(
      'flex h-[28px] min-w-0 items-center justify-center rounded-[5px] text-[10px] font-medium',
      SLOT_CLASS[s.status],
      s.unitId === selectedId && 'ring-2 ring-brand ring-offset-1',
      editing && s.id === pickedId && 'outline outline-2 outline-offset-1 outline-foreground-ink',
    )
    const title = `${label} · bay ${s.bay} · ${s.vehicle === 'bike' ? 'bike' : 'car'}${s.size ? ` · ${s.size}` : ''} · ${SLOT_LABEL[s.status]}${s.unitNumber ? ` · ${s.unitNumber}` : ''}`
    return editing ? (
      <button
        key={s.id}
        type="button"
        title={title}
        aria-label={label}
        aria-pressed={s.id === pickedId}
        onClick={() => setPickedId(s.id === pickedId ? null : s.id)}
        className={cn(classes, 'cursor-pointer')}
      >
        {label}
      </button>
    ) : (
      <div key={s.id} title={title} className={classes}>
        {label}
      </div>
    )
  }

  return (
    <Card>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">
            Car parking · {slots.length} slots
          </div>
          <h2 className="text-heading">
            {area
              ? `${area.name}${level ? ` · ${level}` : ''} · ${bays.length} bays`
              : 'No parking areas'}
          </h2>
        </div>
        {area && (
          <div className="flex flex-wrap justify-end gap-2">
            {levels.length > 1 && (
              <Segmented
                label="Parking level"
                value={level}
                onChange={chooseLevel}
                options={levels.map((l) => ({ id: l, label: l }))}
              />
            )}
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
                onChange={chooseArea}
                options={areas.map((a) => ({ id: a.id, label: a.name }))}
              />
            )}
            {canManage && level && (
              <Button size="sm" onClick={toggleEditing}>
                <Pencil size={12} className="mr-1" />
                {editing ? 'Done editing' : 'Edit layout'}
              </Button>
            )}
          </div>
        )}
      </div>
      <ParkingLayout projectId={projectId} />
      {editing && area && level && (
        <ParkingLevelEditor
          projectId={projectId}
          area={area}
          level={level}
          bays={bays}
          saved={saved}
          perRow={text.perRow}
          driveway={text.driveway}
          onLayoutText={(perRow, driveway) => setText({ perRow, driveway })}
          picked={picked}
          onPick={setPickedId}
          onChanged={onChanged}
        />
      )}
      {view === 'grid' ? (
        <div className="thin-scroll overflow-x-auto">
          {bays.length === 0 ? (
            <p className="py-6 text-center text-desc text-foreground-muted">
              {level ? `No bays on ${level} yet.` : 'No parking bays yet.'}
            </p>
          ) : (
            <div
              className="flex flex-col gap-[4px]"
              style={{ minWidth: Math.min(shown.bays_per_row, 50) * 46 }}
            >
              {rows.map((row, i) =>
                row === 'driveway' ? (
                  <div
                    key={`d${i}`}
                    className="my-1 rounded-[5px] bg-canvas py-[3px] text-center text-caption text-foreground-muted"
                  >
                    Driveway →
                  </div>
                ) : (
                  <div
                    key={row[0].id}
                    className="grid gap-[4px]"
                    style={{ gridTemplateColumns: `repeat(${shown.bays_per_row}, minmax(0, 1fr))` }}
                  >
                    {row.map(cell)}
                  </div>
                ),
              )}
            </div>
          )}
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
              {bays.map((s, i) => (
                <tr key={s.id} className="border-b border-line">
                  <td className="px-2 py-[6px] font-semibold">{bayLabel(level, i)}</td>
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
