import { HardHat } from 'lucide-react'
import { cn } from '../utils/cn'

/** Product name. The one place it is written, so a rename is a one-line change. */
export const PRODUCT_NAME = 'Construction OS'

const sizes = {
  md: { box: 'h-[30px] w-[30px]', icon: 17, text: 'text-[17px]' },
  lg: { box: 'h-[36px] w-[36px]', icon: 20, text: 'text-[20px]' },
}

/**
 * Product logo: icon mark plus the "Construction OS" wordmark. Client (tenant) branding does not
 * belong here; this is the SaaS product's own identity.
 */
export default function BrandMark({
  size = 'md',
  className,
}: {
  size?: keyof typeof sizes
  className?: string
}) {
  const s = sizes[size]
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'flex shrink-0 items-center justify-center rounded-control bg-brand text-white',
          s.box,
        )}
      >
        <HardHat size={s.icon} />
      </span>
      <span className={cn('font-semibold tracking-[-0.01em] text-foreground-ink', s.text)}>
        Construction <span className="text-brand">OS</span>
      </span>
    </span>
  )
}
