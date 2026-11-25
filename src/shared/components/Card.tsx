import type { HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

type CardProps = HTMLAttributes<HTMLDivElement> & {
  padded?: boolean
}

/** White bordered container. Default padding is 18px; pass padded={false} to control it yourself. */
export default function Card({ padded = true, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'bg-surface border border-line/80 rounded-card shadow-[0_1px_2px_rgb(16_40_34/0.04),0_10px_28px_-16px_rgb(16_40_34/0.14)]',
        padded && 'p-card',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
