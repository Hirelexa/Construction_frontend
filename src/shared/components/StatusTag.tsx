import type { HTMLAttributes } from 'react'
import { cn } from '../utils/cn'

type StatusTagProps = HTMLAttributes<HTMLSpanElement>

/** Small green label top-right of a card, e.g. "Module on" / "New". */
export default function StatusTag({ children, className }: StatusTagProps) {
  return (
    <span
      className={cn(
        'shrink-0 whitespace-nowrap text-tag text-brand text-right pt-[3px]',
        className,
      )}
    >
      {children}
    </span>
  )
}
