import { Link } from 'react-router-dom'
import { Card, Text } from '@shared/components'
import { relativeTime } from '@shared/notifications/relativeTime'
import { cn } from '@shared/utils/cn'
import type { ActivityEntry } from '../data'
import Skeleton from './Skeleton'

const CATEGORY_DOT: Record<string, string> = {
  Security: 'bg-danger',
  Roles: 'bg-info',
  Users: 'bg-brand',
  Organization: 'bg-warning',
}

/** The newest changes in the organization, as a feed. Needs the audit log, so it asks for access. */
export default function RecentActivity({
  entries,
  allowed,
  loading,
  logTo,
}: {
  entries: readonly ActivityEntry[]
  /** False when this role cannot read the audit log. */
  allowed: boolean
  loading: boolean
  /** The full audit log, when this role can open it. */
  logTo?: string
}) {
  return (
    <Card padded={false} className="p-[10px]">
      <div className="flex items-center justify-between px-2 pt-2 pb-1">
        <Text as="h3" variant="subheading">
          Recent activity
        </Text>
        {logTo && entries.length > 0 && (
          <Link to={logTo} className="text-caption font-medium text-brand hover:underline">
            View audit log
          </Link>
        )}
      </div>
      {!allowed ? (
        <Text variant="desc" tone="muted" className="px-2 py-2">
          Audit access is needed to see recent activity.
        </Text>
      ) : loading ? (
        <div className="flex flex-col gap-3 px-2 py-2">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[34px] w-full" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <Text variant="desc" tone="muted" className="px-2 py-2">
          No activity recorded yet.
        </Text>
      ) : (
        <ol aria-label="Recent activity" className="flex flex-col">
          {entries.map((e) => (
            <li key={e.id} className="flex gap-3 px-2 py-[8px]">
              <span
                aria-hidden="true"
                className={cn(
                  'mt-[7px] h-[8px] w-[8px] shrink-0 rounded-full',
                  CATEGORY_DOT[e.category] ?? 'bg-foreground-off',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-desc text-foreground-ink">
                  <span className="font-semibold">{e.actor}</span> · {e.action}
                </p>
                {e.detail && (
                  <p className="truncate text-caption text-foreground-muted" title={e.detail}>
                    {e.detail}
                  </p>
                )}
              </div>
              <time dateTime={e.at} className="shrink-0 text-caption text-foreground-muted">
                {relativeTime(e.at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}
