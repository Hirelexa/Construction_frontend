import type { LucideIcon } from 'lucide-react'
import { cn } from '../utils/cn'

const SIZES = {
  sm: { box: 'h-[24px] w-[24px] rounded-[7px]', icon: 13 },
  md: { box: 'h-[32px] w-[32px] rounded-[9px]', icon: 16 },
  lg: { box: 'h-[40px] w-[40px] rounded-[11px]', icon: 19 },
}

export type IconTone = 'brand' | 'amber' | 'slate' | 'onDark'

/**
 * A line icon set on a softly raised tile: light top edge, gentle cast shadow and a
 * single muted tint. One style for navigation, card headers and list items.
 */
export default function IconTile({
  icon: Icon,
  size = 'md',
  tone = 'brand',
  className,
}: {
  icon: LucideIcon
  size?: keyof typeof SIZES
  tone?: IconTone
  className?: string
}) {
  const s = SIZES[size]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'icon-tile flex shrink-0 items-center justify-center',
        `icon-tile-${tone}`,
        s.box,
        className,
      )}
    >
      <Icon size={s.icon} strokeWidth={1.9} />
    </span>
  )
}
