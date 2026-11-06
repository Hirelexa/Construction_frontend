import { cn } from '../utils/cn'

const palette = [
  'bg-[#FEE2E2] text-[#B91C1C]',
  'bg-[#CFFAFE] text-[#0E7490]',
  'bg-[#FEF3C7] text-[#B45309]',
  'bg-[#EDE9FE] text-[#6D28D9]',
  'bg-[#DCFCE7] text-[#15803D]',
  'bg-[#CCFBF1] text-[#0F766E]',
  'bg-[#FCE7F3] text-[#BE185D]',
]

/** Initials in a coloured circle; colour is derived from the name so it is stable. */
export default function Avatar({
  name,
  size = 28,
  className,
}: {
  name: string
  size?: number
  className?: string
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
  const tone = palette[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length]
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
        tone,
        className,
      )}
    >
      {initials}
    </span>
  )
}
