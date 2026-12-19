import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Card, EmptyState, PageHeader, Text } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import { loadWageRegister, loadWageRegisters, type ContractorWageRegister } from './workspaceApi'
import { money } from './format'
import { ErrorState, Loading } from './ui'
import { PanelShimmer } from '../../TableShimmer'

/** The wage registers HR has approved for the contractor's workers, line by line. */
export default function ContractorWagePage() {
  const [openId, setOpenId] = useState<string | null>(null)
  const result = useAsync('hrms:contractor:wage-registers', loadWageRegisters)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <Loading what="wage registers" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Contractor billing"
        title="Wage register"
        subtitle="What your workers earned in each period, after HR approval."
      />
      {result.data.items.length === 0 ? (
        <EmptyState
          title="No approved wage register yet"
          description="A register appears here once HR approves it for a period."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {result.data.items.map((register) => (
              <li key={register.id}>
                <button
                  type="button"
                  aria-expanded={openId === register.id}
                  className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-hover"
                  onClick={() => setOpenId(openId === register.id ? null : register.id)}
                >
                  <div>
                    <div>
                      {fmtDayYear(register.period_start)} to {fmtDayYear(register.period_end)}
                    </div>
                    <Text variant="caption" tone="muted">
                      {register.project_name} · {register.worker_count} worker
                      {register.worker_count === 1 ? '' : 's'} · net {money(register.net_wages)}
                    </Text>
                  </div>
                  <Badge tone={register.status === 'paid' ? 'success' : 'info'}>
                    {register.status}
                  </Badge>
                </button>
                {openId === register.id && <RegisterLines summary={register} />}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function RegisterLines({ summary }: { summary: ContractorWageRegister }) {
  const detail = useAsync(`hrms:contractor:wage-register:${summary.id}`, () =>
    loadWageRegister(summary.id),
  )
  if (detail.error !== undefined)
    return (
      <div className="px-4 pb-4">
        <ErrorState error={detail.error} />
      </div>
    )
  if (!detail.data)
    return <PanelShimmer label="Loading wage register lines" lines={4} bordered={false} />
  return (
    <div className="overflow-x-auto border-t border-line bg-canvas px-4 py-3">
      <table className="w-full min-w-[560px] text-left text-body">
        <thead className="text-caption text-foreground-muted">
          <tr>
            <th className="py-1 pr-3 font-medium">Worker</th>
            <th className="py-1 pr-3 font-medium">Days</th>
            <th className="py-1 pr-3 font-medium">OT hours</th>
            <th className="py-1 pr-3 font-medium">Gross</th>
            <th className="py-1 pr-3 font-medium">Overtime</th>
            <th className="py-1 pr-3 font-medium">Deductions</th>
            <th className="py-1 font-medium">Net</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {(detail.data.lines ?? []).map((line) => (
            <tr key={line.id}>
              <td className="py-2 pr-3">
                {line.worker_name}{' '}
                <span className="text-foreground-muted">· {line.worker_code}</span>
              </td>
              <td className="py-2 pr-3">{line.approved_days}</td>
              <td className="py-2 pr-3">{line.overtime_hours}</td>
              <td className="py-2 pr-3">{money(line.gross_wages)}</td>
              <td className="py-2 pr-3">{money(line.overtime_amount)}</td>
              <td className="py-2 pr-3">{money(line.lawful_deductions)}</td>
              <td className="py-2 font-medium">{money(line.net_wages)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
