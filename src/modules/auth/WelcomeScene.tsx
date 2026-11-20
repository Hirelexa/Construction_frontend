import type { CSSProperties, ReactNode } from 'react'
import { ProgressBar } from '@shared/components'

/*
 * A small isometric development drawn with CSS 3D transforms (no libraries, no images).
 * Towers sway slowly; the whole scene tilts with the pointer (CSS variables --rx / --ry set by the
 * panel) and the glass cards float at a different depth for parallax. Motion is off for visitors
 * who prefer reduced motion.
 */

type Shade = { front: string; side: string; left: string; top: string; glass: string }

const BLUE: Shade = {
  front: '#3a58c9',
  side: '#2a418f',
  left: '#4a69e0',
  top: '#8da3f2',
  glass: '#c7d3ff',
}
const TEAL: Shade = {
  front: '#2f9d93',
  side: '#217068',
  left: '#3bb3a8',
  top: '#93d9d1',
  glass: '#d6f5f1',
}
const LAVENDER: Shade = {
  front: '#7f8bc4',
  side: '#5a6598',
  left: '#919cd2',
  top: '#c4cbea',
  glass: '#eef0fb',
}

/** Rows of lit windows as a repeating tile; `opacity` differs per face so the lighting reads. */
const windows = (color: string, opacity: number): string => {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' width='20' height='26'>` +
    `<rect x='5' y='6' width='10' height='13' rx='1.5' fill='${color}' fill-opacity='${opacity}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

type CuboidProps = {
  /** Footprint width (x), height (y) and depth (z) in px. */
  w: number
  h: number
  d: number
  /** Offsets from the scene centre on the ground plane. */
  x: number
  z: number
  shade: Shade
}

const GROUND = 300

function Cuboid({ w, h, d, x, z, shade }: CuboidProps) {
  const face: CSSProperties = { position: 'absolute', backfaceVisibility: 'hidden' }
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: GROUND - h,
        width: w,
        height: h,
        marginLeft: -w / 2,
        transformStyle: 'preserve-3d',
        transform: `translate3d(${x}px, 0, ${z}px)`,
      }}
    >
      <div
        style={{
          ...face,
          inset: 0,
          background: shade.front,
          backgroundImage: windows(shade.glass, 0.42),
          transform: `translateZ(${d / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          inset: 0,
          background: shade.side,
          transform: `rotateY(180deg) translateZ(${d / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: d,
          height: h,
          left: (w - d) / 2,
          background: shade.side,
          backgroundImage: windows(shade.glass, 0.22),
          transform: `rotateY(90deg) translateZ(${w / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: d,
          height: h,
          left: (w - d) / 2,
          background: shade.left,
          transform: `rotateY(-90deg) translateZ(${w / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: w,
          height: d,
          top: (h - d) / 2,
          background: shade.top,
          transform: `rotateX(90deg) translateZ(${h / 2}px)`,
        }}
      />
    </div>
  )
}

const preserve: CSSProperties = { transformStyle: 'preserve-3d' }

function GlassCard({
  className,
  delay,
  depth,
  children,
}: {
  className: string
  delay: string
  /** Parallax strength: how far the card shifts with the pointer. */
  depth: number
  children: ReactNode
}) {
  return (
    <div
      className={`absolute ${className}`}
      style={{
        transform: `translate(calc(var(--mx, 0) * ${depth}px), calc(var(--my, 0) * ${depth * 0.7}px))`,
        transition: 'transform 0.2s ease-out',
      }}
    >
      <div
        className="w-[200px] rounded-card border border-white/20 bg-navy/65 p-3 shadow-[0_18px_40px_rgb(5_10_40/0.35)] backdrop-blur-md motion-safe:animate-float"
        style={{ animationDelay: delay }}
      >
        {children}
      </div>
    </div>
  )
}

/** The 3D scene plus its floating cards. Decorative: hidden from assistive technology. */
export default function WelcomeScene() {
  return (
    <div
      data-testid="welcome-scene"
      aria-hidden="true"
      className="relative h-[400px] w-[540px] max-w-full select-none"
    >
      <div style={{ perspective: 1500, width: '100%', height: '100%' }}>
        {/* pointer tilt */}
        <div
          style={{
            ...preserve,
            width: '100%',
            height: '100%',
            transform: 'rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))',
            transition: 'transform 0.2s ease-out',
          }}
        >
          {/* fixed camera angle */}
          <div
            style={{
              ...preserve,
              width: '100%',
              height: '100%',
              transform: 'translateY(-10px) rotateX(-22deg)',
            }}
          >
            {/* slow sway */}
            <div style={preserve} className="h-full w-full motion-safe:animate-sway">
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: GROUND - 280,
                  width: 560,
                  height: 560,
                  marginLeft: -280,
                  borderRadius: 24,
                  border: '1px solid rgb(255 255 255 / 0.14)',
                  background:
                    'linear-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px) 0 0 / 40px 40px, linear-gradient(90deg, rgb(255 255 255 / 0.06) 1px, transparent 1px) 0 0 / 40px 40px, rgb(255 255 255 / 0.04)',
                  transform: 'rotateX(90deg)',
                }}
              />
              <Cuboid w={300} h={22} d={190} x={10} z={0} shade={LAVENDER} />
              <Cuboid w={92} h={210} d={92} x={-105} z={-35} shade={BLUE} />
              <Cuboid w={104} h={290} d={104} x={15} z={25} shade={BLUE} />
              <Cuboid w={84} h={165} d={84} x={125} z={-40} shade={TEAL} />
              <Cuboid w={56} h={95} d={56} x={-20} z={85} shade={LAVENDER} />
            </div>
          </div>
        </div>
      </div>

      <GlassCard className="top-[8px] left-[-12px]" delay="0s" depth={16}>
        <div className="flex items-baseline justify-between text-caption text-sidebar-text">
          <span>Flats sold</span>
          <span className="text-subheading text-white">142 / 240</span>
        </div>
        <ProgressBar value={59} tone="brand" className="mt-2 bg-white/15!" />
      </GlassCard>

      <GlassCard className="top-[118px] right-[-34px]" delay="-2.4s" depth={26}>
        <div className="flex items-baseline justify-between text-caption text-sidebar-text">
          <span>Collected</span>
          <span className="text-subheading text-white">79%</span>
        </div>
        <ProgressBar value={79} tone="mint" className="mt-2 bg-white/15!" />
      </GlassCard>

      <GlassCard className="bottom-[28px] left-[10px]" delay="-4.6s" depth={34}>
        <div className="flex items-center gap-2 text-caption text-sidebar-text">
          <span className="h-[8px] w-[8px] rounded-full bg-mint" />
          New bookings this month
        </div>
        <div className="mt-1 text-stat leading-[36px] text-white">7</div>
      </GlassCard>
    </div>
  )
}
