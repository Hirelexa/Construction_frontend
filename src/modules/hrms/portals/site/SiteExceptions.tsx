import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, EmptyState, PageHeader, Text, type BadgeTone } from '@shared/components'
import { loadSiteExceptions, type SiteException } from './api'
import { localDate } from './today'
import { PageShimmer } from '../../TableShimmer'

const KIND: Record<SiteException['kind'], { label: string; tone: BadgeTone; fix: string }> = {
  not_marked: { label: 'Not marked', tone: 'danger', fix: 'Mark attendance' },
  missing_check_out: { label: 'No check-out', tone: 'warning', fix: 'Add check-out' },
  missing_check_in: { label: 'No check-in', tone: 'warning', fix: 'Add check-in' },
}

/** What still needs the manager's attention today: workers not marked, and times left blank. */
export default function SiteExceptions() {
  const date = localDate()
  const list = useAsync(`hrms:site:exceptions:${date}`, () => loadSiteExceptions(date))

  if (list.error !== undefined) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
        {errorMessage(list.error)}
      </p>
    )
  }
  if (!list.data) return <PageShimmer label="Loading exceptions" header rows={5} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Exceptions"
        subtitle="Workers deployed on your sites who are not marked today, or whose times are incomplete."
      />
      {list.data.length === 0 ? (
        <EmptyState
          title="Nothing to fix"
          description="Every deployed worker is marked and complete."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {list.data.map((row) => {
              const kind = KIND[row.kind]
              return (
                <li
                  key={`${row.kind}-${row.worker_id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div>
                      {row.worker_name} · {row.worker_code}
                    </div>
                    <Text variant="caption" tone="muted">
                      {row.contractor_name} · {row.work_order_no} · {row.project_name}
                    </Text>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge tone={kind.tone}>{kind.label}</Badge>
                    <Link
                      to={
                        row.kind === 'not_marked'
                          ? '/hrms/site/attendance'
                          : '/hrms/site/corrections'
                      }
                      className="text-caption text-brand"
                    >
                      {kind.fix}
                    </Link>
                  </div>
                </li>
              )
            })}
          </ul>
        </Card>
      )}
    </div>
  )
}
