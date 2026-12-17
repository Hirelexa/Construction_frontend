import { useRef, useState, type PointerEvent } from 'react'
import { Eraser } from 'lucide-react'
import { Button } from '@shared/components'

type Props = {
  /** The drawing as a PNG with a clear background, or null once it is cleared. */
  onChange: (file: File | null) => void
}

const WIDTH = 1040
const HEIGHT = 320
const PEN = 6
const MARGIN = 12

type Point = { x: number; y: number }

/** Sign with a mouse, a pen or a finger. The picture is cropped to what was drawn. */
export default function SignaturePad({ onChange }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const last = useRef<Point | null>(null)
  const box = useRef<{ left: number; top: number; right: number; bottom: number } | null>(null)
  const [empty, setEmpty] = useState(true)

  const at = (e: PointerEvent<HTMLCanvasElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - r.left) * WIDTH) / (r.width || 1),
      y: ((e.clientY - r.top) * HEIGHT) / (r.height || 1),
    }
  }

  const draw = (to: Point) => {
    const ctx = canvas.current?.getContext('2d')
    const from = last.current
    if (!ctx || !from) return
    ctx.strokeStyle = '#1e3a8a'
    ctx.lineWidth = PEN
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
    last.current = to
    const b = box.current ?? { left: to.x, top: to.y, right: to.x, bottom: to.y }
    box.current = {
      left: Math.min(b.left, from.x, to.x),
      top: Math.min(b.top, from.y, to.y),
      right: Math.max(b.right, from.x, to.x),
      bottom: Math.max(b.bottom, from.y, to.y),
    }
  }

  const start = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return
    // Keeps following the pen when it leaves the box in the middle of a stroke.
    e.currentTarget.setPointerCapture?.(e.pointerId)
    last.current = at(e)
    draw(at(e)) // a tap leaves a dot
    setEmpty(false)
  }

  const finish = () => {
    if (!last.current) return
    last.current = null
    const b = box.current
    if (!canvas.current || !b) return
    const left = Math.max(0, Math.floor(b.left - MARGIN))
    const top = Math.max(0, Math.floor(b.top - MARGIN))
    const width = Math.min(WIDTH, Math.ceil(b.right + MARGIN)) - left
    const height = Math.min(HEIGHT, Math.ceil(b.bottom + MARGIN)) - top
    if (width <= 0 || height <= 0) return
    const cropped = document.createElement('canvas')
    cropped.width = width
    cropped.height = height
    cropped
      .getContext('2d')
      ?.drawImage(canvas.current, left, top, width, height, 0, 0, width, height)
    cropped.toBlob((blob) => {
      // A cleared pad has no box: the picture that was still being made is dropped.
      if (blob && box.current) onChange(new File([blob], 'signature.png', { type: 'image/png' }))
    }, 'image/png')
  }

  const clear = () => {
    canvas.current?.getContext('2d')?.clearRect(0, 0, WIDTH, HEIGHT)
    last.current = null
    box.current = null
    setEmpty(true)
    onChange(null)
  }

  return (
    <div className="flex max-w-[520px] flex-col items-start gap-2">
      <div className="relative w-full">
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          role="img"
          aria-label="Draw your signature here"
          className="aspect-[13/4] w-full cursor-crosshair touch-none rounded-card border border-dashed border-line-input bg-white"
          onPointerDown={start}
          onPointerMove={(e) => draw(at(e))}
          onPointerUp={finish}
          onPointerCancel={finish}
        />
        {empty && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-body text-foreground-muted">
            Sign here with your mouse or finger
          </span>
        )}
      </div>
      <Button disabled={empty} onClick={clear}>
        <Eraser size={13} className="mr-2" /> Clear
      </Button>
    </div>
  )
}
