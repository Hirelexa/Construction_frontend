import { useRef, type PointerEvent } from 'react'
import { Building2, Home, Megaphone, TrendingUp, Wallet } from 'lucide-react'
import BrandMark, { PRODUCT_NAME } from '@shared/layout/BrandMark'
import WelcomeScene from './WelcomeScene'

const AREAS = [
  [Megaphone, 'Marketing'],
  [TrendingUp, 'Sales'],
  [Building2, 'Inventory'],
  [Wallet, 'Finance'],
  [Home, 'Owners'],
] as const

/** Stagger the entrance of each block. */
const rise = (ms: number) => ({ animationDelay: `${ms}ms` })

/**
 * First-visit hero panel: the product name, a short promise and an interactive 3D scene.
 * The pointer position tilts the scene and shifts the floating cards (CSS variables on the panel).
 */
export default function WelcomePanel() {
  const panel = useRef<HTMLElement>(null)

  function onMove(e: PointerEvent<HTMLElement>) {
    const el = panel.current
    if (!el || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const r = el.getBoundingClientRect()
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1
    el.style.setProperty('--mx', nx.toFixed(3))
    el.style.setProperty('--my', ny.toFixed(3))
    el.style.setProperty('--ry', `${(nx * 14).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-ny * 8).toFixed(2)}deg`)
  }

  function onLeave() {
    const el = panel.current
    if (!el) return
    for (const v of ['--mx', '--my', '--ry', '--rx']) el.style.removeProperty(v)
  }

  return (
    <aside
      ref={panel}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      className="relative hidden overflow-hidden bg-navy text-white lg:flex lg:flex-col"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-32 h-[460px] w-[460px] rounded-full bg-brand/30 blur-3xl motion-safe:animate-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-40 h-[520px] w-[520px] rounded-full bg-teal/15 blur-3xl motion-safe:animate-drift"
        style={{ animationDelay: '-9s' }}
      />

      <div className="relative flex h-full flex-col px-12 py-10">
        <BrandMark tone="light" className="motion-safe:animate-rise" />

        <div className="mt-12 max-w-[500px] motion-safe:animate-rise" style={rise(120)}>
          <div className="text-eyebrow uppercase text-sidebar-muted">Welcome</div>
          <h2 className="mt-2 text-[36px] leading-[44px] font-semibold tracking-[-0.015em]">
            Every project, one clear picture.
          </h2>
          <p className="mt-3 text-input text-sidebar-text">
            {PRODUCT_NAME} follows leads, flats, collections and owners for each development, so
            your team never has to switch tools.
          </p>
        </div>

        <div className="flex flex-1 items-center justify-center py-4">
          <div className="motion-safe:animate-rise" style={rise(260)}>
            <WelcomeScene />
          </div>
        </div>

        <ul className="flex flex-wrap gap-2 motion-safe:animate-rise" style={rise(400)}>
          {AREAS.map(([Icon, label]) => (
            <li
              key={label}
              className="flex items-center gap-[6px] rounded-full border border-white/15 bg-white/5 px-3 py-[6px] text-caption text-sidebar-text"
            >
              <Icon size={13} aria-hidden="true" />
              {label}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}
