import { useMemo, useRef, useState } from 'react'
import { Minus, Plus, RotateCw, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Button, Input, Modal, useToast } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import { saveSiteLayout } from './managementApi'
import {
  clampToSite,
  isAcross,
  layoutBody,
  onRoads,
  overlapping,
  placementsOf,
  resetBody,
  boxOf,
  roadBox,
  roadLength,
  roadMoved,
  roadStretched,
  roadTurned,
  ROAD_WIDTH,
  SNAP,
  snap,
  turned,
  type Placement,
  type RoadPlace,
} from './sitePlan'
import type { Building, Road } from './towerModel'

type SitePlanEditorProps = {
  projectId: string
  buildings: readonly Building[]
  /** The roads of the site; left out while they are still loading, so they are not touched. */
  roads?: readonly Road[]
  onClose: () => void
  /** Called once the layout is saved, so the 3D view follows. */
  onSaved: () => void
}

const MARGIN = 40
const MIN_WIDTH = 160
const MIN_HEIGHT = 100

const nameOf = (p: Placement): string => (p.kind === 'tower' ? towerLabel(p.name) : p.name)

const roadsOf = (roads: readonly Road[] | undefined): RoadPlace[] =>
  (roads ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    x1: Math.min(r.x1, r.x2),
    y1: Math.min(r.z1, r.z2),
    x2: Math.max(r.x1, r.x2),
    y2: Math.max(r.z1, r.z2),
    width: r.width,
  }))

const ROAD_FILL = '#c9ced8'
const ROAD_EDGE = '#8f98ab'
const SITE_GREEN = '#eaf4e3'

/**
 * The site plan: the buildings seen from above on a measured grid, to drag into place. A building
 * snaps to the grid, cannot stand on another, and can be turned a quarter at a time. Saving writes
 * the place of every building at once and the 3D view then shows them there. Named roads can be
 * laid straight across or down the site between them; a road cannot run over a building.
 */
export default function SitePlanEditor({
  projectId,
  buildings,
  roads,
  onClose,
  onSaved,
}: SitePlanEditorProps) {
  const toast = useToast()
  const start = useMemo(() => placementsOf(buildings), [buildings])
  const [placements, setPlacements] = useState<Placement[]>(start)
  const startRoads = useMemo(() => roadsOf(roads), [roads])
  const [roadList, setRoadList] = useState<RoadPlace[]>(startRoads)
  const [selected, setSelected] = useState<string | null>(start[0]?.id ?? null)
  const [selectedRoad, setSelectedRoad] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const grab = useRef<{ road: boolean; id: string; dx: number; dy: number } | null>(null)
  const added = useRef(0)

  // The window on the site is fixed when the plan opens, so it does not jump while a building moves.
  const view = useMemo(() => {
    const xs = start.flatMap((p) => {
      const [w] = turned(p)
      return [p.x - w / 2, p.x + w / 2]
    })
    const ys = start.flatMap((p) => {
      const [, d] = turned(p)
      return [p.y - d / 2, p.y + d / 2]
    })
    for (const r of startRoads) {
      const box = roadBox(r)
      xs.push(box.l, box.r)
      ys.push(box.t, box.b)
    }
    const left = Math.min(0, ...xs) - MARGIN
    const right = Math.max(0, ...xs) + MARGIN
    const top = Math.min(0, ...ys) - MARGIN
    const bottom = Math.max(0, ...ys) + MARGIN
    const width = Math.max(MIN_WIDTH, right - left)
    const height = Math.max(MIN_HEIGHT, bottom - top)
    return {
      x: (left + right) / 2 - width / 2,
      y: (top + bottom) / 2 - height / 2,
      width,
      height,
    }
  }, [start, startRoads])

  const clash = useMemo(() => overlapping(placements), [placements])
  const onRoad = useMemo(() => onRoads(placements, roadList), [placements, roadList])
  const unnamed = roadList.some((r) => r.name.trim() === '')
  const badWidth = roadList.some((r) => !(r.width >= 2 && r.width <= 50))
  const changed =
    placements.some((p, i) => {
      const was = start[i]
      return p.x !== was.x || p.y !== was.y || p.rotation !== was.rotation
    }) || JSON.stringify(roadList) !== JSON.stringify(startRoads)
  const blocked = clash.size > 0 || onRoad.buildings.size > 0 || unnamed || badWidth
  const move = (id: string, x: number, y: number) =>
    setPlacements((all) =>
      all.map((p) =>
        p.id === id ? { ...p, x: clampToSite(snap(x)), y: clampToSite(snap(y)) } : p,
      ),
    )
  const turn = (id: string) =>
    setPlacements((all) =>
      all.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p)),
    )

  const change = (id: string, edit: (r: RoadPlace) => RoadPlace) =>
    setRoadList((all) => all.map((r) => (r.id === id ? edit(r) : r)))
  const choose = (id: string | null, road: boolean) => {
    setSelected(road ? null : id)
    setSelectedRoad(road ? id : null)
  }
  // A new road runs across the site just below the buildings, ready to drag.
  const addRoad = () => {
    const bottom = Math.max(0, ...placements.map((p) => boxOf(p).b))
    added.current += 1
    const id = `new-${added.current}`
    const y = Math.ceil((bottom + 3 + ROAD_WIDTH / 2) / SNAP) * SNAP
    setRoadList((all) => [
      ...all,
      { id, name: 'Road', x1: -20, y1: y, x2: 20, y2: y, width: ROAD_WIDTH },
    ])
    choose(id, true)
  }

  // Where the pointer is on the plan, in metres.
  const at = (e: React.PointerEvent): { x: number; y: number } | null => {
    const el = svg.current
    const matrix = el?.getScreenCTM?.()
    if (!el || !matrix) return null
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return { x: point.x, y: point.y }
  }

  async function save(body: Parameters<typeof saveSiteLayout>[1], done: string) {
    setBusy(true)
    try {
      await saveSiteLayout(projectId, body)
      toast(done)
      onSaved()
      onClose()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const lines: React.ReactNode[] = []
  for (let x = Math.ceil(view.x / 10) * 10; x <= view.x + view.width; x += 10) {
    lines.push(
      <line
        key={`x${x}`}
        x1={x}
        x2={x}
        y1={view.y}
        y2={view.y + view.height}
        className={x === 0 ? 'stroke-foreground-muted/50' : 'stroke-line'}
        strokeWidth={x === 0 ? 0.3 : 0.15}
      />,
    )
  }
  for (let y = Math.ceil(view.y / 10) * 10; y <= view.y + view.height; y += 10) {
    lines.push(
      <line
        key={`y${y}`}
        y1={y}
        y2={y}
        x1={view.x}
        x2={view.x + view.width}
        className={y === 0 ? 'stroke-foreground-muted/50' : 'stroke-line'}
        strokeWidth={y === 0 ? 0.3 : 0.15}
      />,
    )
  }
  const current = placements.find((p) => p.id === selected)
  const road = roadList.find((r) => r.id === selectedRoad)

  return (
    <Modal
      open
      onClose={onClose}
      title="Organize the buildings"
      subtitle="Drag each building to where it stands on the site. The 3D view follows."
      closeOnBackdrop={!busy}
      className="max-w-[980px]"
      footer={
        <>
          <Button
            onClick={() => void save(resetBody(placements), 'Buildings placed automatically.')}
            disabled={
              busy || placements.every((p) => !buildings.find((b) => b.id === p.id)?.placed)
            }
          >
            Reset to automatic
          </Button>
          <span className="flex-1" />
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void save(layoutBody(placements, roads && roadList), 'Site plan saved.')}
            disabled={busy || blocked || !changed}
          >
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-caption text-foreground-muted">
            Seen from above, in metres. The grid snaps every {SNAP} m; with a building or road
            selected, the arrow keys move it.
          </p>
          <div className="flex gap-2">
            {roads && (
              <Button size="sm" onClick={addRoad} aria-label="Add a road">
                <Plus size={13} className="mr-1" /> Add road
              </Button>
            )}
            <Button
              size="sm"
              disabled={!current}
              onClick={() => current && turn(current.id)}
              aria-label="Turn the selected building a quarter"
            >
              <RotateCw size={13} className="mr-1" /> Turn
            </Button>
          </div>
        </div>
        {road && (
          <div className="flex flex-wrap items-end gap-3 rounded-control bg-canvas px-3 py-2 ring-1 ring-line">
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              Road name
              <Input
                value={road.name}
                maxLength={60}
                aria-label="Road name"
                aria-invalid={road.name.trim() === ''}
                className="h-[32px] w-[280px]"
                onChange={(e) => change(road.id, (r) => ({ ...r, name: e.target.value }))}
              />
            </label>
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              Width (m)
              <Input
                type="number"
                min={2}
                max={50}
                value={road.width}
                aria-label="Road width"
                aria-invalid={!(road.width >= 2 && road.width <= 50)}
                className="h-[32px] w-[90px]"
                onChange={(e) => change(road.id, (r) => ({ ...r, width: Number(e.target.value) }))}
              />
            </label>
            <span className="pb-[7px] text-caption text-foreground-muted">
              {isAcross(road) ? 'Across' : 'Down'} · {Math.round(roadLength(road))} m long
            </span>
            <span className="flex-1" />
            <Button
              size="sm"
              onClick={() => change(road.id, (r) => roadStretched(r, SNAP))}
              aria-label="Make the road longer"
            >
              <Plus size={13} className="mr-1" /> Longer
            </Button>
            <Button
              size="sm"
              onClick={() => change(road.id, (r) => roadStretched(r, -SNAP))}
              aria-label="Make the road shorter"
            >
              <Minus size={13} className="mr-1" /> Shorter
            </Button>
            <Button
              size="sm"
              onClick={() => change(road.id, roadTurned)}
              aria-label="Turn the road a quarter"
            >
              <RotateCw size={13} className="mr-1" /> Turn
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setRoadList((all) => all.filter((r) => r.id !== road.id))
                setSelectedRoad(null)
              }}
              aria-label="Delete the road"
            >
              <Trash2 size={13} className="mr-1" /> Delete
            </Button>
          </div>
        )}
        {clash.size > 0 && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {placements
              .filter((p) => clash.has(p.id))
              .map(nameOf)
              .join(' and ')}{' '}
            overlap. Move them apart to save.
          </p>
        )}
        {onRoad.buildings.size > 0 && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {placements
              .filter((p) => onRoad.buildings.has(p.id))
              .map(nameOf)
              .join(' and ')}{' '}
            stand on a road. Move the road or the building to save.
          </p>
        )}
        {(unnamed || badWidth) && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {unnamed ? 'Every road needs a name.' : 'A road is between 2 and 50 m wide.'}
          </p>
        )}
        <svg
          ref={svg}
          role="group"
          aria-label="Site plan"
          viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
          className="w-full touch-none rounded-control ring-1 ring-line"
          style={{
            aspectRatio: `${view.width} / ${view.height}`,
            maxHeight: '60vh',
            backgroundColor: SITE_GREEN,
          }}
          onPointerMove={(e) => {
            const hold = grab.current
            const here = at(e)
            if (!hold || !here) return
            if (!hold.road) return move(hold.id, here.x - hold.dx, here.y - hold.dy)
            const [nx, ny] = [snap(here.x - hold.dx), snap(here.y - hold.dy)]
            change(hold.id, (r) => roadMoved(r, nx - r.x1, ny - r.y1))
          }}
          onPointerUp={() => (grab.current = null)}
          onPointerLeave={() => (grab.current = null)}
        >
          {lines}
          {roadList.map((r) => {
            const box = roadBox(r)
            const across = isAcross(r)
            const length = roadLength(r)
            const label = r.name.trim().toUpperCase()
            const size = Math.min(3, r.width * 0.5, length / (Math.max(label.length, 1) * 1.3))
            const bad = onRoad.roads.has(r.id)
            const chosen = r.id === selectedRoad
            return (
              <g
                key={r.id}
                role="button"
                tabIndex={0}
                aria-label={`Road ${r.name}, ${across ? 'across' : 'down'}, ${Math.round(length)} by ${r.width} m`}
                aria-pressed={chosen}
                className="cursor-grab outline-none"
                onFocus={() => choose(r.id, true)}
                onPointerDown={(e) => {
                  choose(r.id, true)
                  const here = at(e)
                  if (here)
                    grab.current = { road: true, id: r.id, dx: here.x - r.x1, dy: here.y - r.y1 }
                  ;(e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId)
                }}
                onKeyDown={(e) => {
                  const by: Record<string, [number, number]> = {
                    ArrowLeft: [-SNAP, 0],
                    ArrowRight: [SNAP, 0],
                    ArrowUp: [0, -SNAP],
                    ArrowDown: [0, SNAP],
                  }
                  const delta = by[e.key]
                  if (!delta) return
                  e.preventDefault()
                  change(r.id, (road) => roadMoved(road, delta[0], delta[1]))
                }}
              >
                <rect
                  x={box.l}
                  y={box.t}
                  width={box.r - box.l}
                  height={box.b - box.t}
                  fill={bad ? '#fde2e1' : ROAD_FILL}
                  stroke={bad ? '#d92d20' : ROAD_EDGE}
                  strokeWidth={chosen ? 0.9 : 0.4}
                />
                <text
                  x={(box.l + box.r) / 2}
                  y={(box.t + box.b) / 2}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={size}
                  letterSpacing={size * 0.25}
                  fontWeight={600}
                  fill="#4a5470"
                  className="pointer-events-none"
                  transform={
                    across ? undefined : `rotate(-90 ${(box.l + box.r) / 2} ${(box.t + box.b) / 2})`
                  }
                >
                  {label}
                </text>
              </g>
            )
          })}
          {placements.map((p) => {
            const [w, d] = [p.w, p.d]
            const bad = clash.has(p.id) || onRoad.buildings.has(p.id)
            const chosen = p.id === selected
            const turnedBy = p.rotation
            return (
              <g
                key={p.id}
                role="button"
                tabIndex={0}
                aria-label={`${nameOf(p)}, ${Math.round(turned(p)[0])} by ${Math.round(turned(p)[1])} m, at ${p.x} east and ${p.y} south`}
                aria-pressed={chosen}
                className="cursor-grab outline-none"
                transform={`translate(${p.x} ${p.y}) rotate(${turnedBy})`}
                onFocus={() => choose(p.id, false)}
                onPointerDown={(e) => {
                  choose(p.id, false)
                  const here = at(e)
                  if (here)
                    grab.current = { road: false, id: p.id, dx: here.x - p.x, dy: here.y - p.y }
                  ;(e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId)
                }}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? SNAP * 4 : SNAP
                  const by: Record<string, [number, number]> = {
                    ArrowLeft: [-step, 0],
                    ArrowRight: [step, 0],
                    ArrowUp: [0, -step],
                    ArrowDown: [0, step],
                  }
                  const delta = by[e.key]
                  if (!delta) return
                  e.preventDefault()
                  move(p.id, p.x + delta[0], p.y + delta[1])
                }}
              >
                <rect
                  x={-w / 2}
                  y={-d / 2}
                  width={w}
                  height={d}
                  rx={0.8}
                  className={
                    bad
                      ? 'fill-danger-soft stroke-danger'
                      : p.kind === 'tower'
                        ? 'fill-info-soft stroke-info'
                        : 'fill-neutral-soft stroke-foreground-muted'
                  }
                  strokeWidth={chosen ? 0.9 : 0.4}
                />
                {/* The front of the building, the side the 3D view first shows. */}
                <line
                  x1={-w / 2}
                  x2={w / 2}
                  y1={d / 2}
                  y2={d / 2}
                  className="stroke-foreground-ink"
                  strokeWidth={0.9}
                />
                <text
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={Math.min(4, Math.max(2, Math.min(w, d) / 4))}
                  fontWeight={600}
                  y={p.phase ? -1 : 0}
                  className="pointer-events-none fill-foreground-ink"
                  transform={`rotate(${-turnedBy})`}
                >
                  {nameOf(p)}
                </text>
                {p.phase && (
                  <text
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={Math.min(2.6, Math.max(1.5, Math.min(w, d) / 7))}
                    y={Math.min(4, Math.max(2, Math.min(w, d) / 4)) * 0.7}
                    className="pointer-events-none fill-foreground-muted"
                    transform={`rotate(${-turnedBy})`}
                  >
                    {p.phase}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </Modal>
  )
}
