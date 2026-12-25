import { Badge, DataTable, StatTile } from '@shared/components'
import { fpna, toPaise, type rc4 } from '@shared/api/planning'
import { displayMoney } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { Money } from './ui'

/**
 * The calculation version of the newest planning forecast snapshot (RC4 final: `fpna-forecast/4`), as the
 * server recorded it. Null when the role cannot read forecast versions or none states one.
 */
export function useForecastEngine(): string | null {
  const { projectId, can } = useFpna()
  const q = useRc2Query(
    `fpna-engine:${projectId}`,
    () => fpna.versions.list(projectId, { kind: 'planning', limit: 20 }),
    can('fpna_forecast:view'),
  )
  const newest = [...(q.data?.items ?? [])]
    .filter((v) => v.engine_version)
    .sort((a, b) => b.calculated_at.localeCompare(a.calculated_at))[0]
  return newest?.engine_version ?? null
}

/** Drawn as a share of the sanction, from the server's two figures; null when nothing is sanctioned. */
function drawnShare(drawn: string, sanctioned: string): string | null {
  const s = toPaise(sanctioned)
  if (s <= 0n) return null
  const bp = (toPaise(drawn) * 10000n) / s // basis points, truncated
  return `${bp / 100n}.${String(bp % 100n).padStart(2, '0')}%`
}

/**
 * How the forecast charges a company facility (F11, engine `fpna-forecast/4`): interest and repayments on the
 * drawn amount, not the sanction (scaled by drawn ÷ sanctioned); fees unchanged. A draw is financing in and never
 * revenue; interest and repayments are financing out.
 */
export function DebtBasis({ facility }: { facility: rc4.Rc4Facility }) {
  const engine = useForecastEngine()
  const share = drawnShare(facility.drawn, facility.terms.sanctioned)
  return (
    <section aria-label="Forecast basis" className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Sanctioned" value={displayMoney(facility.terms.sanctioned)} />
        <StatTile label="Drawn" value={displayMoney(facility.drawn)} />
        <StatTile label="Undrawn" value={displayMoney(facility.undrawn)} />
        <StatTile label="Outstanding" value={displayMoney(facility.principal_outstanding)} />
      </div>
      <p role="note" className="rounded-control bg-info-soft px-3 py-2 text-caption">
        <span className="font-medium">Interest on the drawn amount.</span> The forecast charges
        interest and repayments on what has been drawn ({displayMoney(facility.drawn)}
        {share ? `, ${share} of the sanction` : ''}), not on the sanctioned limit; fees are
        unchanged. The undrawn {displayMoney(facility.undrawn)} carries no debt service. A draw is
        financing in and never revenue; interest and repayments are financing out.
        {engine && (
          <>
            {' '}
            Forecast calculation version: <span className="font-medium">{engine}</span>.
          </>
        )}
      </p>
    </section>
  )
}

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
