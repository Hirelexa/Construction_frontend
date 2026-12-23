import { Badge, DataTable } from '@shared/components'
import type { rc4 } from '@shared/api/planning'
import { Money } from './ui'

const BASIS_TEXT = {
  indicative: 'Indicative: calculated here from the stated terms, not a lender statement',
  contractual: 'Contractual: the lender schedule on record',
  actual: 'Actual: what has been settled',
} as const

/** An instalment schedule with its basis and totals. Indicative and contractual are never mixed. */
export function ScheduleView({ schedule }: { schedule: rc4.Rc4Schedule }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={schedule.basis === 'indicative' ? 'warning' : 'success'}>
          {schedule.basis}
        </Badge>
        <span className="text-caption text-foreground-muted">{BASIS_TEXT[schedule.basis]}</span>
      </div>
      <DataTable
        embedded
        rowKey={(r) => String(r.sequence)}
        rows={schedule.rows}
        emptyMessage="No instalments."
        columns={[
          { id: 'n', header: '#', render: (r) => r.sequence },
          { id: 'd', header: 'Due', render: (r) => r.due_on },
          { id: 'o', header: 'Opening principal', render: (r) => <Money value={r.opening} /> },
          { id: 'p', header: 'Principal', render: (r) => <Money value={r.principal} /> },
          { id: 'i', header: 'Interest', render: (r) => <Money value={r.interest} /> },
          { id: 'c', header: 'Capitalized', render: (r) => <Money value={r.capitalized} /> },
          { id: 'f', header: 'Fees', render: (r) => <Money value={r.fees} /> },
          { id: 'u', header: 'Due', render: (r) => <Money value={r.due} strong /> },
          { id: 's', header: 'Settled', render: (r) => <Money value={r.settled} /> },
          { id: 'x', header: 'Closing principal', render: (r) => <Money value={r.closing} /> },
        ]}
      />
      <p className="text-caption text-foreground-muted">
        Total principal <Money value={schedule.total_principal} /> · interest{' '}
        <Money value={schedule.total_interest} /> · fees <Money value={schedule.total_fees} />
      </p>
      {schedule.assumptions.length > 0 && (
        <ul className="list-disc pl-5 text-caption text-foreground-muted">
          {schedule.assumptions.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
