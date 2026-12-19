import { Badge, Card, EmptyState, Text } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDayYear } from '@shared/utils/format'
import { loadMyAttendance, SOURCE_LABEL } from './api'
import { Problem } from './ui'
import { hoursText, timeOf } from './helpers'
import { PageShimmer } from './TableShimmer'

/** The signed-in person's own check-ins: where they stand now and the last two weeks. */
export default function MyAttendance({ refreshKey = '' }: { refreshKey?: string }) {
  const mine = useAsync(`hrms:me:${refreshKey}`, loadMyAttendance)
  const data = mine.data

  if (mine.error !== undefined) return <Problem>{errorMessage(mine.error)}</Problem>
  if (!data) return <PageShimmer label="Loading attendance" kpis={2} rows={4} />
  if (data.employee_id === null) {
    return (
      <EmptyState
        title="Your login is not linked to an employee record"
        description="Ask HR to link your login to your employee record, then scan a site's QR code to check in."
      />
    )
  }
  const open = data.open_record

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Text variant="caption" tone="muted">
            {data.employee_name}
          </Text>
          <Text as="h2" variant="heading">
            {open ? `Checked in at ${timeOf(open.check_in_at)}` : 'Not checked in'}
          </Text>
          <Text variant="caption" tone="muted">
            {open
              ? `${open.work_site_name ?? 'A site'}. Scan the site's QR code again to check out.`
              : "Scan the QR code at your site's gate with your phone camera to check in."}
          </Text>
        </div>
        <Badge tone={open ? 'info' : 'neutral'}>{open ? 'Working' : 'Off'}</Badge>
      </Card>

      {data.recent.length === 0 ? (
        <EmptyState title="No attendance in the last two weeks" />
      ) : (
        <Card padded={false}>
          <ul aria-label="My recent attendance" className="divide-y divide-line">
            {data.recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="w-[110px] text-subheading">{fmtDayYear(r.work_date)}</span>
                <span className="w-[150px] text-body">
                  {timeOf(r.check_in_at)} to {timeOf(r.check_out_at)}
                </span>
                <span className="w-[70px] text-body">{hoursText(r.hours)}</span>
                <span className="text-caption text-foreground-muted">
                  {r.work_site_name ?? '—'} · {SOURCE_LABEL[r.source]}
                  {r.corrected ? ' · corrected' : ''}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
