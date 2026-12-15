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
        'bg-surface border border-line/80 rounded-card shadow-[0_1px_2px_rgb(30_60_140/0.05),0_12px_30px_-16px_rgb(30_60_140/0.22)]',
        padded && 'p-card',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
