import { useMemo, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { Button, Modal, useToast } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import { saveSiteLayout } from './managementApi'
import {
  clampToSite,
  layoutBody,
  overlapping,
  placementsOf,
  resetBody,
  SNAP,
  snap,
  turned,
  type Placement,
} from './sitePlan'
import type { Building } from './towerModel'

type SitePlanEditorProps = {
  projectId: string
  buildings: readonly Building[]
  onClose: () => void
  /** Called once the layout is saved, so the 3D view follows. */
  onSaved: () => void
}

const MARGIN = 40
const MIN_WIDTH = 160
const MIN_HEIGHT = 100

const nameOf = (p: Placement): string => (p.kind === 'tower' ? towerLabel(p.name) : p.name)

/**
 * The site plan: the buildings seen from above on a measured grid, to drag into place. A building
 * snaps to the grid, cannot stand on another, and can be turned a quarter at a time. Saving writes
 * the place of every building at once and the 3D view then shows them there.
 */
export default function SitePlanEditor({
  projectId,
  buildings,
  onClose,
  onSaved,
}: SitePlanEditorProps) {
  const toast = useToast()
  const start = useMemo(() => placementsOf(buildings), [buildings])
  const [placements, setPlacements] = useState<Placement[]>(start)
  const [selected, setSelected] = useState<string | null>(start[0]?.id ?? null)
  const [busy, setBusy] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const grab = useRef<{ id: string; dx: number; dy: number } | null>(null)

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
  }, [start])

  const clash = useMemo(() => overlapping(placements), [placements])
  const changed = placements.some((p, i) => {
    const was = start[i]
    return p.x !== was.x || p.y !== was.y || p.rotation !== was.rotation
  })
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
            onClick={() => void save(layoutBody(placements), 'Site plan saved.')}
            disabled={busy || clash.size > 0 || !changed}
          >
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-caption text-foreground-muted">
            Seen from above, in metres. The grid snaps every {SNAP} m; with a building selected, the
            arrow keys move it.
          </p>
          <Button
            size="sm"
            disabled={!current}
            onClick={() => current && turn(current.id)}
            aria-label="Turn the selected building a quarter"
          >
            <RotateCw size={13} className="mr-1" /> Turn
          </Button>
        </div>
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
        <svg
          ref={svg}
          role="group"
          aria-label="Site plan"
          viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
          className="w-full touch-none rounded-control bg-canvas ring-1 ring-line"
          style={{ aspectRatio: `${view.width} / ${view.height}`, maxHeight: '60vh' }}
          onPointerMove={(e) => {
            const hold = grab.current
            const here = at(e)
            if (hold && here) move(hold.id, here.x - hold.dx, here.y - hold.dy)
          }}
          onPointerUp={() => (grab.current = null)}
          onPointerLeave={() => (grab.current = null)}
        >
          {lines}
          {placements.map((p) => {
            const [w, d] = [p.w, p.d]
            const bad = clash.has(p.id)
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
                onFocus={() => setSelected(p.id)}
                onPointerDown={(e) => {
                  setSelected(p.id)
                  const here = at(e)
                  if (here) grab.current = { id: p.id, dx: here.x - p.x, dy: here.y - p.y }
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
                  className="pointer-events-none fill-foreground-ink"
                  transform={`rotate(${-turnedBy})`}
                >
                  {nameOf(p)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </Modal>
  )
}
