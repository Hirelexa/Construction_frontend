import { useMemo, useRef, useState } from 'react'
import { Minus, PencilRuler, Plus, RotateCw, Square, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Button, Input, Modal, useToast } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import { saveSiteLayout } from './managementApi'
import SiteShapePanel from './SiteShapePanel'
import {
  BOUNDARY_NAME,
  categoryOf,
  clampToSite,
  cornerAdded,
  cornerMoved,
  isAcross,
  layoutBody,
  onRoads,
  overlapping,
  placementsOf,
  shapeArea,
  shapeBounds,
  shapeMoved,
  sideLength,
  snapCorner,
  startingBoundary,
  validShape,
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
  type Corner,
  type Placement,
  type RoadPlace,
  type ShapePlace,
} from './sitePlan'
import type { Building, Road, Shape } from './towerModel'

type SitePlanEditorProps = {
  projectId: string
  buildings: readonly Building[]
  /** The roads of the site; left out while they are still loading, so they are not touched. */
  roads?: readonly Road[]
  /** The boundary and the amenities; left out while they are still loading, so they are not touched. */
  shapes?: readonly Shape[]
  onClose: () => void
  /** Called once the layout is saved, so the 3D view follows. */
  onSaved: () => void
}

const MARGIN = 50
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

const shapesOf = (shapes: readonly Shape[] | undefined): ShapePlace[] =>
  (shapes ?? []).map((s) => ({
    id: s.id,
    kind: s.kind,
    category: categoryOf(s.category).value,
    name: s.name,
    points: s.points.map(([x, y]): Corner => [x, y]),
  }))

const WALL = '#5b6478'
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
  shapes,
  onClose,
  onSaved,
}: SitePlanEditorProps) {
  const toast = useToast()
  const start = useMemo(() => placementsOf(buildings), [buildings])
  const [placements, setPlacements] = useState<Placement[]>(start)
  const startRoads = useMemo(() => roadsOf(roads), [roads])
  const [roadList, setRoadList] = useState<RoadPlace[]>(startRoads)
  const startShapes = useMemo(() => shapesOf(shapes), [shapes])
  const [shapeList, setShapeList] = useState<ShapePlace[]>(startShapes)
  const [selected, setSelected] = useState<string | null>(start[0]?.id ?? null)
  const [selectedRoad, setSelectedRoad] = useState<string | null>(null)
  const [selectedShape, setSelectedShape] = useState<string | null>(null)
  const [selectedCorner, setSelectedCorner] = useState<number | null>(null)
  // A space being drawn: the corners put down so far, and where the pointer is now.
  const [drawing, setDrawing] = useState<Corner[] | null>(null)
  const [cursor, setCursor] = useState<Corner | null>(null)
  const [busy, setBusy] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const grab = useRef<{
    road: boolean
    id: string
    dx: number
    dy: number
    /** A shape being moved (its first state) or one of its corners being dragged. */
    shape?: ShapePlace
    corner?: number
  } | null>(null)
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
    for (const sh of startShapes) {
      const box = shapeBounds(sh.points)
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
  }, [start, startRoads, startShapes])

  const clash = useMemo(() => overlapping(placements), [placements])
  const onRoad = useMemo(() => onRoads(placements, roadList), [placements, roadList])
  const unnamed = roadList.some((r) => r.name.trim() === '')
  const badWidth = roadList.some((r) => !(r.width >= 2 && r.width <= 50))
  const changed =
    placements.some((p, i) => {
      const was = start[i]
      return p.x !== was.x || p.y !== was.y || p.rotation !== was.rotation
    }) ||
    JSON.stringify(roadList) !== JSON.stringify(startRoads) ||
    JSON.stringify(shapeList) !== JSON.stringify(startShapes)
  const unnamedSpace = shapeList.some((sh) => sh.kind === 'amenity' && sh.name.trim() === '')
  const crossed = shapeList.some((sh) => !validShape(sh.points))
  const blocked =
    clash.size > 0 || onRoad.buildings.size > 0 || unnamed || badWidth || unnamedSpace || crossed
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
  const changeShape = (id: string, edit: (s: ShapePlace) => ShapePlace) =>
    setShapeList((all) => all.map((sh) => (sh.id === id ? edit(sh) : sh)))
  const choose = (id: string | null, what: 'building' | 'road' | 'shape') => {
    setSelected(what === 'building' ? id : null)
    setSelectedRoad(what === 'road' ? id : null)
    setSelectedShape(what === 'shape' ? id : null)
    setSelectedCorner(null)
  }
  const boundary = shapeList.find((sh) => sh.kind === 'boundary')
  // The wall starts as a rectangle round everything, to drag into the real shape of the plot.
  const addBoundary = () => {
    added.current += 1
    const id = `new-shape-${added.current}`
    setShapeList((all) => [
      ...all,
      {
        id,
        kind: 'boundary',
        category: 'other',
        name: BOUNDARY_NAME,
        points: startingBoundary(placements, roadList),
      },
    ])
    choose(id, 'shape')
  }
  const finishDrawing = (points: Corner[]) => {
    setDrawing(null)
    setCursor(null)
    if (!validShape(points)) {
      toast('Those corners do not make a shape. Draw it again without the sides crossing.')
      return
    }
    added.current += 1
    const id = `new-shape-${added.current}`
    setShapeList((all) => [...all, { id, kind: 'amenity', category: 'other', name: '', points }])
    choose(id, 'shape')
  }
  const drawCorner = (here: { x: number; y: number }) => {
    if (!drawing) return
    const corner: Corner = [snapCorner(here.x), snapCorner(here.y)]
    const last = drawing[drawing.length - 1]
    const first = drawing[0]
    // Putting a corner on the first one, or twice in the same place, closes the shape.
    if (drawing.length >= 3 && corner[0] === first[0] && corner[1] === first[1]) {
      return finishDrawing(drawing)
    }
    if (last && corner[0] === last[0] && corner[1] === last[1]) {
      return drawing.length >= 3 ? finishDrawing(drawing) : undefined
    }
    setDrawing([...drawing, corner])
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
    choose(id, 'road')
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
  const shape = shapeList.find((sh) => sh.id === selectedShape)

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
            onClick={() =>
              void save(
                layoutBody(placements, roads && roadList, shapes && shapeList),
                'Site plan saved.',
              )
            }
            disabled={busy || blocked || !changed}
          >
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div
        className="flex flex-col gap-3"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && drawing) {
            e.stopPropagation()
            setDrawing(null)
            setCursor(null)
          }
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-caption text-foreground-muted">
            {drawing
              ? `Click each corner of the space, one metre at a time. Click the first corner again, or press Finish, to close it. Esc cancels.`
              : `Seen from above, in metres. The grid snaps every ${SNAP} m; with a building, road or space selected, the arrow keys move it.`}
          </p>
          <div className="flex gap-2">
            {drawing ? (
              <>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={drawing.length < 3}
                  onClick={() => finishDrawing(drawing)}
                  aria-label="Finish the space"
                >
                  Finish
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setDrawing(null)
                    setCursor(null)
                  }}
                  aria-label="Cancel drawing"
                >
                  Cancel drawing
                </Button>
              </>
            ) : (
              <>
                {roads && (
                  <Button size="sm" onClick={addRoad} aria-label="Add a road">
                    <Plus size={13} className="mr-1" /> Add road
                  </Button>
                )}
                {shapes && !boundary && (
                  <Button size="sm" onClick={addBoundary} aria-label="Add the boundary wall">
                    <Square size={13} className="mr-1" /> Boundary
                  </Button>
                )}
                {shapes && (
                  <Button
                    size="sm"
                    onClick={() => {
                      choose(null, 'shape')
                      setDrawing([])
                    }}
                    aria-label="Draw a space"
                  >
                    <PencilRuler size={13} className="mr-1" /> Draw space
                  </Button>
                )}
              </>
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
        {shape && !drawing && (
          <SiteShapePanel
            shape={shape}
            corner={selectedCorner}
            onChange={(edit) => changeShape(shape.id, edit)}
            onDelete={() => {
              setShapeList((all) => all.filter((sh) => sh.id !== shape.id))
              choose(null, 'shape')
            }}
          />
        )}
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
        {(unnamedSpace || crossed) && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {crossed
              ? 'The sides of a drawn shape cross each other. Move a corner to fix it.'
              : 'Say what each space is, for example Basketball court.'}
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
            cursor: drawing ? 'crosshair' : undefined,
            backgroundColor: SITE_GREEN,
          }}
          onPointerDown={(e) => {
            if (!drawing) return
            const here = at(e)
            if (here) drawCorner(here)
          }}
          onPointerMove={(e) => {
            const hold = grab.current
            const here = at(e)
            if (drawing && here) setCursor([snapCorner(here.x), snapCorner(here.y)])
            if (!hold || !here) return
            if (hold.shape) {
              const origin = hold.shape
              if (hold.corner !== undefined) {
                const index = hold.corner
                return changeShape(hold.id, (sh) => cornerMoved(sh, index, here.x, here.y))
              }
              const [dx, dy] = [Math.round(here.x - hold.dx), Math.round(here.y - hold.dy)]
              return changeShape(hold.id, () => shapeMoved(origin, dx, dy))
            }
            if (!hold.road) return move(hold.id, here.x - hold.dx, here.y - hold.dy)
            const [nx, ny] = [snap(here.x - hold.dx), snap(here.y - hold.dy)]
            change(hold.id, (r) => roadMoved(r, nx - r.x1, ny - r.y1))
          }}
          onPointerUp={() => (grab.current = null)}
          onPointerLeave={() => (grab.current = null)}
        >
          {lines}
          <g className={drawing ? 'pointer-events-none' : undefined}>
            {[...shapeList]
              .sort((a, b) => Number(b.kind === 'boundary') - Number(a.kind === 'boundary'))
              .map((sh) => {
                const boundaryShape = sh.kind === 'boundary'
                const look = categoryOf(sh.category)
                const chosen = sh.id === selectedShape
                const box = shapeBounds(sh.points)
                const [w, d] = [box.r - box.l, box.b - box.t]
                const ok = validShape(sh.points)
                const text = Math.min(3, Math.max(1.4, Math.min(w, d) / 6))
                const size =
                  sh.points.length === 4 && ok && w * d === shapeArea(sh.points)
                    ? `${Math.round(w * 100) / 100} × ${Math.round(d * 100) / 100} m`
                    : `${shapeArea(sh.points).toLocaleString('en-IN')} m²`
                const points = sh.points.map((q) => q.join(',')).join(' ')
                return (
                  <g
                    key={sh.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${boundaryShape ? 'Boundary' : sh.name || 'Space'}, ${size}`}
                    aria-pressed={chosen}
                    className="cursor-grab outline-none"
                    onFocus={() => choose(sh.id, 'shape')}
                    onPointerDown={(e) => {
                      choose(sh.id, 'shape')
                      const here = at(e)
                      if (here)
                        grab.current = { road: false, id: sh.id, dx: here.x, dy: here.y, shape: sh }
                      ;(e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId)
                    }}
                    onKeyDown={(e) => {
                      const step = e.shiftKey ? 5 : 1
                      const by: Record<string, [number, number]> = {
                        ArrowLeft: [-step, 0],
                        ArrowRight: [step, 0],
                        ArrowUp: [0, -step],
                        ArrowDown: [0, step],
                      }
                      const delta = by[e.key]
                      if (!delta) return
                      e.preventDefault()
                      changeShape(sh.id, (old) => shapeMoved(old, delta[0], delta[1]))
                    }}
                  >
                    <polygon
                      points={points}
                      fill={boundaryShape ? 'none' : ok ? look.fill : '#fde2e1'}
                      fillOpacity={boundaryShape ? 0 : 0.95}
                      stroke={boundaryShape ? WALL : ok ? look.stroke : '#d92d20'}
                      strokeWidth={boundaryShape ? (chosen ? 1.4 : 1) : chosen ? 0.9 : 0.4}
                      strokeDasharray={boundaryShape ? undefined : undefined}
                      pointerEvents={boundaryShape ? 'stroke' : 'all'}
                    />
                    {!boundaryShape && (
                      <text
                        x={(box.l + box.r) / 2}
                        y={(box.t + box.b) / 2}
                        textAnchor="middle"
                        className="pointer-events-none"
                        fill="#2f3a52"
                        fontSize={text}
                        fontWeight={600}
                      >
                        <tspan x={(box.l + box.r) / 2} dy={-text * 0.1}>
                          {sh.name || 'Name this space'}
                        </tspan>
                        <tspan
                          x={(box.l + box.r) / 2}
                          dy={text * 1.15}
                          fontSize={text * 0.8}
                          fontWeight={400}
                        >
                          {size}
                        </tspan>
                      </text>
                    )}
                    {chosen &&
                      sh.points.map((q, i) => {
                        const next = sh.points[(i + 1) % sh.points.length]
                        const mid: Corner = [(q[0] + next[0]) / 2, (q[1] + next[1]) / 2]
                        return (
                          <g key={`side${i}`}>
                            <text
                              x={mid[0]}
                              y={mid[1] - 1.2}
                              textAnchor="middle"
                              fontSize={1.8}
                              fill="#2f3a52"
                              stroke="#fff"
                              strokeWidth={0.5}
                              paintOrder="stroke"
                              className="pointer-events-none"
                            >
                              {sideLength(q, next)} m
                            </text>
                            <circle
                              cx={mid[0]}
                              cy={mid[1]}
                              r={1}
                              fill="#fff"
                              stroke="#7b85a0"
                              strokeWidth={0.3}
                              role="button"
                              aria-label={`Add a corner on side ${i + 1}`}
                              className="cursor-copy"
                              onPointerDown={(e) => {
                                e.stopPropagation()
                                changeShape(sh.id, (old) => cornerAdded(old, i))
                                setSelectedCorner(i + 1)
                              }}
                            />
                          </g>
                        )
                      })}
                    {chosen &&
                      sh.points.map((q, i) => (
                        <circle
                          key={`corner${i}`}
                          cx={q[0]}
                          cy={q[1]}
                          r={1.5}
                          fill={i === selectedCorner ? '#4f46e5' : '#fff'}
                          stroke="#4f46e5"
                          strokeWidth={0.5}
                          role="button"
                          aria-label={`Corner ${i + 1}`}
                          className="cursor-move"
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            setSelectedCorner(i)
                            grab.current = {
                              road: false,
                              id: sh.id,
                              dx: 0,
                              dy: 0,
                              shape: sh,
                              corner: i,
                            }
                            ;(e.currentTarget as SVGCircleElement).setPointerCapture?.(e.pointerId)
                          }}
                        />
                      ))}
                  </g>
                )
              })}
          </g>
          <g className={drawing ? 'pointer-events-none' : undefined}>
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
                  onFocus={() => choose(r.id, 'road')}
                  onPointerDown={(e) => {
                    choose(r.id, 'road')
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
                      across
                        ? undefined
                        : `rotate(-90 ${(box.l + box.r) / 2} ${(box.t + box.b) / 2})`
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
                  onFocus={() => choose(p.id, 'building')}
                  onPointerDown={(e) => {
                    choose(p.id, 'building')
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
          </g>
          {drawing && drawing.length > 0 && (
            <g className="pointer-events-none">
              <polyline
                points={[...drawing, ...(cursor ? [cursor] : [])].map((q) => q.join(',')).join(' ')}
                fill="none"
                stroke="#4f46e5"
                strokeWidth={0.5}
                strokeDasharray="1.5 1"
              />
              {[...drawing, ...(cursor ? [cursor] : [])].slice(1).map((q, i, all) => {
                const a = i === 0 ? drawing[0] : all[i - 1]
                return (
                  <text
                    key={i}
                    x={(a[0] + q[0]) / 2}
                    y={(a[1] + q[1]) / 2 - 1}
                    textAnchor="middle"
                    fontSize={1.8}
                    fill="#2f3a52"
                    stroke="#fff"
                    strokeWidth={0.5}
                    paintOrder="stroke"
                  >
                    {sideLength(a, q)} m
                  </text>
                )
              })}
              {drawing.map((q, i) => (
                <circle key={i} cx={q[0]} cy={q[1]} r={i === 0 ? 1.8 : 1.2} fill="#4f46e5" />
              ))}
            </g>
          )}
        </svg>
      </div>
    </Modal>
  )
}
