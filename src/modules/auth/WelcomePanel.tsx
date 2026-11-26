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
      className="relative hidden overflow-hidden bg-navy bg-[linear-gradient(155deg,#0a2a26_0%,#0f3d37_50%,#145a50_100%)] text-white lg:flex lg:flex-col"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 -right-32 h-[460px] w-[460px] rounded-full bg-[#2fbf9b]/35 blur-3xl motion-safe:animate-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-48 -left-40 h-[520px] w-[520px] rounded-full bg-[#8fd0cc]/20 blur-3xl motion-safe:animate-drift"
        style={{ animationDelay: '-9s' }}
      />

      <div className="relative flex h-full min-h-0 flex-col px-12 py-10 [@media(max-height:800px)]:py-6">
        <BrandMark tone="light" className="motion-safe:animate-rise" />

        <div
          className="mt-12 max-w-[500px] motion-safe:animate-rise [@media(max-height:800px)]:mt-6"
          style={rise(120)}
        >
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-caption font-semibold tracking-[0.08em] text-[#b9f0de] uppercase ring-1 ring-white/20">
            Welcome
          </div>
          <h2 className="mt-4 text-[40px] leading-[48px] font-semibold tracking-[-0.02em] text-white">
            Every project, <span className="text-[#9fe8cf]">one clear picture.</span>
          </h2>
          <p className="mt-4 text-[16px] leading-[26px] text-white/90">
            {PRODUCT_NAME} follows leads, flats, collections and owners for each development, so
            your team never has to switch tools.
          </p>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center py-2">
          <div
            className="origin-center motion-safe:animate-rise [@media(max-height:900px)]:scale-[0.86] [@media(max-height:800px)]:scale-[0.72] [@media(max-height:700px)]:scale-[0.58]"
            style={rise(260)}
          >
            <WelcomeScene />
          </div>
        </div>

        <ul className="flex flex-wrap gap-2 motion-safe:animate-rise" style={rise(400)}>
          {AREAS.map(([Icon, label]) => (
            <li
              key={label}
              className="flex items-center gap-[6px] rounded-full border border-white/30 bg-white/10 px-3 py-[6px] text-caption font-medium text-white"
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
