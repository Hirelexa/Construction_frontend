import { Trash2, Minus } from 'lucide-react'
import { Button, Input, Select } from '@shared/components'
import {
  BOUNDARY_NAME,
  CATEGORIES,
  SPACE_NAMES,
  categoryOf,
  cornerRemoved,
  isRectangle,
  rectangle,
  shapeArea,
  shapeBounds,
  shapePerimeter,
  standardSizeFor,
  validShape,
  type ShapePlace,
} from './sitePlan'

const metres = (n: number): string => String(Math.round(n * 100) / 100)

type SiteShapePanelProps = {
  shape: ShapePlace
  /** The corner chosen on the plan, which can be taken away. */
  corner: number | null
  onChange: (edit: (s: ShapePlace) => ShapePlace) => void
  onDelete: () => void
}

/**
 * What is known of the shape chosen on the site plan: its name and kind, and its real size in
 * metres, worked out from the corners. A shape with four corners across and down can be sized by
 * typing its width and depth; a court with an official size can be set to it.
 */
export default function SiteShapePanel({ shape, corner, onChange, onDelete }: SiteShapePanelProps) {
  const boundary = shape.kind === 'boundary'
  const box = shapeBounds(shape.points)
  const rectangular = isRectangle(shape.points)
  const standard = boundary ? undefined : standardSizeFor(shape.name)
  const area = shapeArea(shape.points)
  const name = shape.name.trim()

  const resize = (w: number, d: number) =>
    onChange((s) => {
      const { l, t } = shapeBounds(s.points)
      return { ...s, points: rectangle(l, t, w, d) }
    })

  return (
    <div className="flex flex-col gap-2 rounded-control bg-canvas px-3 py-2 ring-1 ring-line">
      <div className="flex flex-wrap items-end gap-3">
        {boundary ? (
          <p className="pb-[7px] text-body font-medium text-foreground-ink">{BOUNDARY_NAME}</p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              What is it
              <Input
                value={shape.name}
                maxLength={60}
                list="site-space-names"
                placeholder="For example: Basketball court"
                aria-label="Space name"
                aria-invalid={name === ''}
                className="h-[32px] w-[260px]"
                onChange={(e) => {
                  const text = e.target.value
                  const known = SPACE_NAMES.find((n) => n.name.toLowerCase() === text.toLowerCase())
                  onChange((s) => ({ ...s, name: text, category: known?.category ?? s.category }))
                }}
              />
              <datalist id="site-space-names">
                {SPACE_NAMES.map((n) => (
                  <option key={n.name} value={n.name} />
                ))}
              </datalist>
            </label>
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              Kind
              <Select
                aria-label="Kind of space"
                options={CATEGORIES.map((c) => c.label)}
                value={categoryOf(shape.category).label}
                className="h-[32px] w-[230px]"
                onChange={(e) =>
                  onChange((s) => ({
                    ...s,
                    category: CATEGORIES.find((c) => c.label === e.target.value)?.value ?? 'other',
                  }))
                }
              />
            </label>
          </>
        )}
        {rectangular && (
          <>
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              Width (m)
              <Input
                type="number"
                min={1}
                step="0.01"
                value={metres(box.r - box.l)}
                aria-label="Width in metres"
                className="h-[32px] w-[90px]"
                onChange={(e) => {
                  const w = Number(e.target.value)
                  if (w >= 1) resize(w, box.b - box.t)
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-caption text-foreground-muted">
              Depth (m)
              <Input
                type="number"
                min={1}
                step="0.01"
                value={metres(box.b - box.t)}
                aria-label="Depth in metres"
                className="h-[32px] w-[90px]"
                onChange={(e) => {
                  const d = Number(e.target.value)
                  if (d >= 1) resize(box.r - box.l, d)
                }}
              />
            </label>
          </>
        )}
        <span className="flex-1" />
        {standard && (
          <Button
            size="sm"
            onClick={() => resize(standard.w, standard.d)}
            aria-label={`Set to the standard ${standard.label} size`}
          >
            Standard {standard.w} × {standard.d} m
          </Button>
        )}
        {corner !== null && shape.points.length > 3 && (
          <Button
            size="sm"
            onClick={() => onChange((s) => cornerRemoved(s, corner))}
            aria-label="Remove the corner"
          >
            <Minus size={13} className="mr-1" /> Remove corner
          </Button>
        )}
        <Button
          size="sm"
          onClick={onDelete}
          aria-label={`Delete the ${boundary ? 'boundary' : 'space'}`}
        >
          <Trash2 size={13} className="mr-1" /> Delete
        </Button>
      </div>
      <p className="text-caption text-foreground-muted">
        {validShape(shape.points) ? (
          <>
            {metres(box.r - box.l)} × {metres(box.b - box.t)} m across · area{' '}
            {area.toLocaleString('en-IN')} m²
            {boundary && ` (${(area / 4046.8564224).toFixed(2)} acres)`} ·{' '}
            {metres(shapePerimeter(shape.points))} m round · {shape.points.length} corners.{' '}
            {boundary
              ? 'Drag a corner to reshape the wall; the small circles on the sides add a corner.'
              : 'Drag the shape to move it, a corner to reshape it, or a small circle to add a corner.'}
          </>
        ) : (
          'The sides of this shape cross, or two corners meet. Move a corner to fix it.'
        )}
      </p>
    </div>
  )
}
