import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, EmptyState, Input, PageHeader, Text } from '@shared/components'
import { loadMonthlyMuster } from './api'
import { localDate } from './today'
import { TableShimmer } from '../../TableShimmer'

const MARK: Record<string, string> = {
  P: 'text-success',
  A: 'text-danger',
  H: 'text-warning',
}

/**
 * The month's attendance, one block per contractor and one row per worker, so the site manager can
 * check it before the month is paid. It also says how many of the days are locked.
 */
export default function SiteMonthlyMuster() {
  const [month, setMonth] = useState(localDate().slice(0, 7))
  const muster = useAsync(`hrms:site:monthly:${month}`, () => loadMonthlyMuster(month))
  const data = muster.data

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Site operations"
        title="Monthly muster roll"
        subtitle="P present · H half day · A absent. The month is ready once every recorded day is locked."
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-caption text-foreground-muted">
          Month
          <Input
            type="month"
            value={month}
            max={localDate().slice(0, 7)}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        {muster.data && (
          <>
            <Text variant="caption" tone="muted">
              {muster.data.locked_days} of {muster.data.recorded_days} recorded days locked
            </Text>
            {muster.data.recorded_days > 0 &&
              (muster.data.all_locked ? (
                <Badge tone="success">Ready to confirm</Badge>
              ) : (
                <Badge tone="warning">Days still open</Badge>
              ))}
          </>
        )}
      </div>
      {muster.error !== undefined ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {errorMessage(muster.error)}
        </p>
      ) : !data ? (
        <TableShimmer
          label="Loading the month"
          columns={[
            { id: 'worker', header: 'Worker', width: 160, variant: 'double' },
            { id: 'days', header: 'Payable days', width: 110 },
            { id: 'ot', header: 'Overtime hours', width: 110 },
            { id: 'status', header: 'Marks', width: 140, variant: 'pill' },
          ]}
          rows={5}
        />
      ) : data.contractors.length === 0 ? (
        <EmptyState
          title="No attendance this month"
          description="Nothing was recorded on your sites in this month."
        />
      ) : (
        data.contractors.map((contractor) => (
          <Card key={contractor.contractor_id} padded={false}>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <Text as="h2" variant="subheading">
                {contractor.contractor_name}
              </Text>
              <Text variant="caption" tone="muted">
                {contractor.payable_days} payable days · {contractor.overtime_hours} overtime hours
              </Text>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-caption">
                <thead>
                  <tr className="border-y border-line text-left text-foreground-muted">
                    <th className="sticky left-0 bg-surface px-3 py-2">Worker</th>
                    {Array.from({ length: data.days_in_month }, (_, i) => (
                      <th key={i} className="px-1 py-2 text-center">
                        {i + 1}
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right">P</th>
                    <th className="px-2 py-2 text-right">H</th>
                    <th className="px-2 py-2 text-right">A</th>
                    <th className="px-2 py-2 text-right">Days</th>
                    <th className="px-2 py-2 text-right">OT h</th>
                  </tr>
                </thead>
                <tbody>
                  {contractor.workers.map((worker) => (
                    <tr key={worker.worker_id} className="border-b border-line">
                      <td className="sticky left-0 bg-surface px-3 py-2 whitespace-nowrap">
                        {worker.worker_name}
                        <span className="text-foreground-muted">
                          {' '}
                          · {worker.trade_name ?? worker.worker_code}
                        </span>
                      </td>
                      {Array.from({ length: data.days_in_month }, (_, i) => {
                        const mark = worker.days[String(i + 1)]
                        return (
                          <td
                            key={i}
                            className={`px-1 py-2 text-center ${mark ? MARK[mark] : 'text-foreground-muted'}`}
                          >
                            {mark ?? '·'}
                          </td>
                        )
                      })}
                      <td className="px-2 py-2 text-right">{worker.present}</td>
                      <td className="px-2 py-2 text-right">{worker.half_days}</td>
                      <td className="px-2 py-2 text-right">{worker.absent}</td>
                      <td className="px-2 py-2 text-right">{worker.payable_days}</td>
                      <td className="px-2 py-2 text-right">{worker.overtime_hours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))
      )}
    </div>
  )
}
