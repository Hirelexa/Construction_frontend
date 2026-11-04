import { cn } from '../utils/cn'

/** Small green label top-right of a card, e.g. "Module on" / "New". */
export default function StatusTag({ children, className }) {
  return (
    <span className={cn('text-tag text-brand text-right whitespace-pre-line pt-[3px]', className)}>
      {children}
    </span>
  )
}
