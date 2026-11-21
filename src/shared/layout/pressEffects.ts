import { useEffect } from 'react'

const TARGETS = 'button, a[href], [role="tab"], [role="button"], [role="switch"]'

/**
 * Click feedback for every button, link and tab: an ink ripple spreads from the pointer.
 * The ripple is drawn in a separate overlay laid exactly over the pressed control (same
 * position and corner radius), so the control's own markup, styles and behaviour stay as is.
 */
export function usePressEffects() {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return
      const el = (e.target as Element | null)?.closest<HTMLElement>(TARGETS)
      if (!el || el.matches(':disabled, [aria-disabled="true"]')) return
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      const cs = getComputedStyle(el)

      const box = document.createElement('span')
      box.className = 'press-ripple-box'
      Object.assign(box.style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        borderRadius: cs.borderRadius,
      })
      const size = Math.hypot(r.width, r.height) * 2
      const ink = document.createElement('span')
      ink.className = 'press-ripple-ink'
      Object.assign(ink.style, {
        width: `${size}px`,
        height: `${size}px`,
        left: `${e.clientX - r.left - size / 2}px`,
        top: `${e.clientY - r.top - size / 2}px`,
        background: cs.color,
      })
      box.appendChild(ink)
      document.body.appendChild(box)
      const done = () => box.remove()
      ink.addEventListener('animationend', done, { once: true })
      window.setTimeout(done, 900)
    }
    document.addEventListener('pointerdown', onDown, { passive: true })
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])
}
