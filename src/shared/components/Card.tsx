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
        'bg-surface border border-line rounded-card shadow-[0_1px_2px_rgb(45_60_35/0.04)]',
        padded && 'p-card',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
