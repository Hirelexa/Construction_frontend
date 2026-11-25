import { useRef, useState, type MouseEvent } from 'react'

/**
 * Hover state for a chart: which item is under the pointer and where (px, relative to the
 * chart container `ref`). Spread `bind(item)` onto each hoverable mark and call `clear` when
 * the pointer leaves the chart.
 */
export function useChartHover<T>() {
  const ref = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<{ item: T; x: number; y: number } | null>(null)
  const place = (item: T, e: MouseEvent) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    setHover({ item, x: e.clientX - r.left, y: e.clientY - r.top })
  }
  const bind = (item: T) => ({
    onMouseEnter: (e: MouseEvent) => place(item, e),
    onMouseMove: (e: MouseEvent) => place(item, e),
  })
  return { ref, hover, bind, clear: () => setHover(null) }
}
