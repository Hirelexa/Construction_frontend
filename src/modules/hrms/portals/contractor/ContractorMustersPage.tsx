import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, EmptyState, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadMuster, loadMusters, type ContractorMuster } from './workspaceApi'
import { label, money, musterTone } from './format'
import { ErrorState, Loading } from './ui'
import { PanelShimmer } from '../../TableShimmer'

/** Muster rolls the site manager has sent. The contractor checks them and disputes any wrong day. */
export default function ContractorMustersPage() {
  const [openId, setOpenId] = useState<string | null>(null)
  const result = useAsync('hrms:contractor:musters', loadMusters)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <Loading what="muster rolls" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor workforce"
        title="Muster rolls"
        subtitle="Check each day your crew worked. If a line is wrong, raise a dispute before HR locks it."
      />
      {result.data.items.length === 0 ? (
        <EmptyState
          title="No muster rolls yet"
          description="They appear once the site manager submits a day."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {result.data.items.map((roll) => (
              <li key={roll.id}>
                <button
                  type="button"
                  aria-expanded={openId === roll.id}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-hover"
                  onClick={() => setOpenId(openId === roll.id ? null : roll.id)}
                >
                  <div>
                    <div>
                      {fmtDayYear(roll.work_date)} · {roll.work_order_no ?? 'Work order'}
                    </div>
                    <Text variant="caption" tone="muted">
                      {roll.project_name} · {roll.present_count} present, {roll.absent_count} absent
                      {roll.half_day_count ? `, ${roll.half_day_count} half day` : ''} ·{' '}
                      {money(roll.total_wage)}
                    </Text>
                  </div>
                  <div className="flex items-center gap-2">
                    {roll.invoice_id && <Badge tone="success">Invoiced</Badge>}
                    <Badge tone={musterTone(roll.status)}>{label(roll.status)}</Badge>
                  </div>
                </button>
                {openId === roll.id && <MusterDetail id={roll.id} summary={roll} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function MusterDetail({ id, summary }: { id: string; summary: ContractorMuster }) {
  const detail = useAsync(`hrms:contractor:muster:${id}`, () => loadMuster(id))
  if (detail.error !== undefined)
    return (
      <div className="px-4 pb-4">
        <ErrorState error={detail.error} />
      </div>
    )
  if (!detail.data) return <PanelShimmer label="Loading muster lines" lines={4} bordered={false} />
  const lines = detail.data.lines ?? []
  const canDispute = summary.status !== 'locked'
  return (
    <div className="border-t border-line bg-canvas px-4 py-3">
      {summary.return_reason && (
        <p className="mb-2 rounded-control bg-warning-soft px-3 py-2 text-caption text-warning">
          Sent back: {summary.return_reason}
        </p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-body">
          <thead className="text-caption text-foreground-muted">
            <tr>
              <th className="py-1 pr-3 font-medium">Worker</th>
              <th className="py-1 pr-3 font-medium">Status</th>
              <th className="py-1 pr-3 font-medium">Days</th>
              <th className="py-1 pr-3 font-medium">Hours</th>
              <th className="py-1 pr-3 font-medium">Amount</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {lines.map((line) => (
              <tr key={line.id}>
                <td className="py-2 pr-3">
                  {line.worker_name}{' '}
                  <span className="text-foreground-muted">· {line.worker_code}</span>
                </td>
                <td className="py-2 pr-3">{label(line.status)}</td>
                <td className="py-2 pr-3">{line.payable_days}</td>
                <td className="py-2 pr-3">
                  {line.regular_hours} + {line.overtime_hours} OT
                </td>
                <td className="py-2 pr-3">{money(line.total_amount)}</td>
                <td className="py-2 text-right">
                  {canDispute && (
                    <Link
                      to={`/hrms/contractor/disputes?attendance=${line.attendance_id}`}
                      className="text-caption font-medium text-brand underline"
                    >
                      Dispute
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {summary.status === 'locked' && (
        <p className="mt-2 text-caption text-foreground-muted">
          This roll is locked. Locked rolls can be invoiced from the Invoices page.
        </p>
      )}
    </div>
  )
}
