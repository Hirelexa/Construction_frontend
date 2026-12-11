import { Badge, Card, EmptyState, PageHeader } from '@shared/components'
import { authedFetch } from '@shared/auth/authedFetch'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay, inr } from '@shared/utils/format'

type CommissionRow = {
  id: string
  project_id: string
  partner_id: string
  booking_id: string | null
  gross_amount: string
  tds_amount: string
  gst_amount: string
  net_payable: string
  status: string
  paid_at: string | null
  created_at: string
}

export default function PartnerCommissionsPage() {
  const commissions = useAsync<CommissionRow[]>('partner-commissions', () =>
    authedFetch<CommissionRow[]>('/partners/commissions'),
  )
  const rows = commissions.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Channel Partners"
        title="Commissions Ledger"
        subtitle="Accrued, approved, and paid channel partner brokerage tranches."
      />
      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title="No commission entries yet"
            description="Accrued brokerage tranches appear here once partner bookings cross milestone thresholds."
          />
        ) : (
          <div className="divide-y divide-line text-caption">
            {rows.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <span className="font-medium text-foreground-ink">
                    Net Payable: {inr(Number(c.net_payable))}
                  </span>
                  <p className="text-foreground-muted">
                    Gross {inr(Number(c.gross_amount))} · TDS {inr(Number(c.tds_amount))} ·{' '}
                    {fmtDay(c.created_at)}
                  </p>
                </div>
                <Badge tone={c.status === 'paid' ? 'success' : 'neutral'}>{c.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
