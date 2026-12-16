import type { ReactNode } from 'react'
import { MoreVertical } from 'lucide-react'
import { Popover } from '@shared/components'

type Props = {
  ariaLabel: string
  children: (close: () => void) => ReactNode
}

/** Compact three-dot row action menu rendered in fixed coordinates so table scrollboxes never clip it. */
export default function RowActionMenu({ ariaLabel, children }: Props) {
  return (
    <div className="flex justify-end">
      <Popover
        placement="beside"
        className="w-[210px]"
        trigger={({ open, toggle }) => (
          <button
            type="button"
            aria-label={ariaLabel}
            aria-expanded={open}
            onClick={toggle}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-control text-foreground-muted transition-colors hover:bg-hover hover:text-foreground-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <MoreVertical size={16} aria-hidden="true" />
          </button>
        )}
      >
        {(close) => <div className="flex flex-col gap-0.5">{children(close)}</div>}
      </Popover>
    </div>
  )
}
