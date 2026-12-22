import { Link } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, EmptyState, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadSiteAttendanceExceptions, loadSiteScope } from './api'
import { PageShimmer } from '../../TableShimmer'

const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export default function ExceptionsPage() {
  const end = localDate(new Date())
  const startDate = new Date()
  startDate.setDate(startDate.getDate() - 30)
  const start = localDate(startDate)
  const scope = useAsync('hrms:site:scope', loadSiteScope)
  // Exceptions appear as the day goes on: always ask again.
  const exceptions = useAsync(
    `hrms:site:attendance:exceptions:${start}:${end}`,
    () => loadSiteAttendanceExceptions(start, end),
    { freshFor: 0 },
  )

  if (scope.error !== undefined) return <ErrorState error={scope.error} />
  if (!scope.data) return <PageShimmer label="Loading site access" header rows={4} />
  if (exceptions.error !== undefined) return <ErrorState error={exceptions.error} />
  if (!exceptions.data) return <PageShimmer label="Loading exceptions" header rows={5} />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Attendance exceptions"
        subtitle="Missing punches and overtime awaiting HR approval from the last 30 days. Unallocated biometric scans are not yet included."
      />
      {exceptions.data.items.length === 0 ? (
        <EmptyState
          title="No attendance exceptions"
          description="No unresolved attendance exceptions were found in this period."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {exceptions.data.items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div>
                  <Text as="p" variant="body">
                    {item.worker_code} · {item.worker_name} · {fmtDayYear(item.work_date)}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {item.contractor_name} · {item.attendance_code} ·{' '}
                    {item.status.replaceAll('_', ' ')} · {item.state.replaceAll('_', ' ')}
                  </Text>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.issues.map((issue) => (
                      <Badge key={issue} tone="warning">
                        {issue.replaceAll('_', ' ')}
                      </Badge>
                    ))}
                  </div>
                </div>
                {item.issues.some((issue) => issue.startsWith('missing_')) ? (
                  <Link
                    className="text-brand underline"
                    to={`/hrms/site/corrections?date=${item.work_date}&attendance=${item.id}`}
                  >
                    Correct attendance
                  </Link>
                ) : (
                  <Text variant="caption" tone="muted">
                    HR approval required
                  </Text>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
