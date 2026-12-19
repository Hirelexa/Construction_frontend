import type { KeyboardEvent, MouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { KeyRound, SlidersHorizontal } from 'lucide-react'
import { Badge, Button, Card, IconTile, Text } from '@shared/components'
import { cn } from '@shared/utils/cn'
import { moduleBlurb, moduleLabel } from '../data'
import { moduleIcon } from '../moduleIcons'

type ModuleCardProps = {
  /** The catalogue name, which is also the key of its icon. */
  name: string
  desc: string
  /** The page the module opens; the whole card goes there. */
  to?: string
  /** True when this person's role does not switch the module on. */
  off?: boolean
  /** True for a module that is still being built: nothing opens, and the card says so. */
  developing?: boolean
  /** What to do when someone tries to use a module that is still being built. */
  onDeveloping?: () => void
  onConfigure?: () => void
  onRoles?: () => void
  /** False for a module with no settings or roles page of its own: the two buttons are left out. */
  actions?: boolean
}

/**
 * A business module. The whole card opens it; Configure and Roles are the two smaller actions
 * beside it. A module still being built says "Still developing" when pointed at or clicked.
 */
export default function ModuleCard({
  name,
  desc,
  to,
  off = false,
  developing = false,
  onDeveloping,
  onConfigure,
  onRoles,
  actions = true,
}: ModuleCardProps) {
  const navigate = useNavigate()
  const label = moduleLabel(name)
  const open = () => {
    if (developing) onDeveloping?.()
    else if (to) navigate(to)
  }
  const interactive = developing || Boolean(to)
  const stopAnd = (cb?: () => void) => (e: MouseEvent) => {
    e.stopPropagation()
    cb?.()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      open()
    }
  }
  return (
    <Card
      {...(interactive
        ? {
            role: 'link',
            tabIndex: 0,
            'aria-label': developing ? `${label}, still developing` : label,
            onClick: open,
            onKeyDown,
          }
        : {})}
      className={cn(
        'group relative flex h-full flex-col gap-4',
        interactive &&
          'cursor-pointer transition-[border-color,box-shadow] hover:border-brand hover:shadow-[0_12px_30px_-16px_rgb(16_40_34/0.28)] focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35',
        off && 'bg-surface/70',
      )}
    >
      {developing && (
        <span
          role="tooltip"
          className="pointer-events-none absolute top-[-11px] left-1/2 z-10 -translate-x-1/2 rounded-full bg-foreground-ink px-3 py-[5px] text-caption whitespace-nowrap text-white opacity-0 shadow-[0_6px_16px_-6px_rgb(16_40_34/0.45)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          Still developing
        </span>
      )}
      <div className="flex items-start gap-3">
        <IconTile icon={moduleIcon(name)} size="lg" tone={off ? 'slate' : 'brand'} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Text as="h3" variant="cardTitle" className="min-w-0">
              {label}
            </Text>
            {developing ? (
              <Badge tone="warning" className="shrink-0">
                Not developed
              </Badge>
            ) : off ? (
              <Badge tone="neutral" className="shrink-0">
                Module off
              </Badge>
            ) : (
              <Badge tone="success" className="shrink-0">
                <span aria-hidden="true" className="h-[6px] w-[6px] rounded-full bg-success" />
                Module on
              </Badge>
            )}
          </div>
          <Text variant="desc" tone="muted" className="mt-1">
            {moduleBlurb(desc)}
          </Text>
        </div>
      </div>
      {actions && (
        <div className="mt-auto flex flex-wrap items-center gap-2">
          <Button
            onClick={stopAnd(developing ? onDeveloping : onConfigure)}
            disabled={developing ? false : !onConfigure}
          >
            <SlidersHorizontal size={14} className="mr-1.5" aria-hidden="true" />
            Configure
          </Button>
          <Button
            onClick={stopAnd(developing ? onDeveloping : onRoles)}
            disabled={developing ? false : !onRoles}
          >
            <KeyRound size={14} className="mr-1.5" aria-hidden="true" />
            Roles
          </Button>
        </div>
      )}
    </Card>
  )
}
