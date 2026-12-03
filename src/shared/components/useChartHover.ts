import { useRef, useState, type MouseEvent } from 'react'

/**
 * Hover state for a chart: which item is under the pointer and where (px, relative to the
 * chart container `ref`). Spread `bind(item)` onto each hoverable mark and call `clear` when
 * the pointer leaves the chart. `edge` keeps the card's x that many px inside the container, so a
 * wide card never spills out at the first or last mark.
 */
export function useChartHover<T>(edge = 0) {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ item: T; x: number; y: number } | null>(null)
  const place = (item: T, e: MouseEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const x = e.clientX - r.left
    setHover({
      item,
      x: edge > 0 ? Math.min(Math.max(x, edge), Math.max(r.width - edge, edge)) : x,
      y: e.clientY - r.top,
    })
  }
  const bind = (item: T) => ({
    onMouseEnter: (e: MouseEvent) => place(item, e),
    onMouseMove: (e: MouseEvent) => place(item, e),
  })
  return { ref, hover, bind, clear: () => setHover(null) }
}
