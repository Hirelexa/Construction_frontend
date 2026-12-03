import { Link } from 'react-router-dom'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { Card, IconTile, Text } from '@shared/components'

export type QuickAction = { label: string; hint: string; to: string; icon: LucideIcon }

/** The few things an administrator most often comes here to do; only the ones this role may do. */
export default function QuickActions({ actions }: { actions: readonly QuickAction[] }) {
  return (
    <Card padded={false} className="p-[10px]">
      <Text as="h3" variant="subheading" className="px-2 pt-2 pb-1">
        Quick actions
      </Text>
      {actions.length === 0 ? (
        <Text variant="desc" tone="muted" className="px-2 py-2">
          Nothing to do from here with your current role.
        </Text>
      ) : (
        <ul className="flex flex-col">
          {actions.map((a) => (
            <li key={a.label}>
              <Link
                to={a.to}
                className="group flex items-center gap-3 rounded-control px-2 py-[7px] transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35"
              >
                <IconTile icon={a.icon} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block text-subheading text-foreground-ink">{a.label}</span>
                  <span className="block truncate text-caption text-foreground-muted">
                    {a.hint}
                  </span>
                </span>
                <ChevronRight
                  size={15}
                  aria-hidden="true"
                  className="shrink-0 text-foreground-off transition-transform group-hover:translate-x-[2px] group-hover:text-brand"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
