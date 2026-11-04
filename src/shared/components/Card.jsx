import { cn } from '../utils/cn'

/** White bordered container. Default padding is 18px; pass padded={false} to control it yourself. */
export default function Card({ padded = true, className, children, ...props }) {
  return (
    <div
      className={cn('bg-surface border border-line rounded-card', padded && 'p-[18px]', className)}
      {...props}
    >
      {children}
    </div>
  )
}
