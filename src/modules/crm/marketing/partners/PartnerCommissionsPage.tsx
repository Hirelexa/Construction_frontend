import { useState } from 'react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Pagination,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { authedFetch } from '@shared/auth/authedFetch'
import { useCan } from '@shared/auth/useCan'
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
  partner_name?: string | null
  partner_code?: string | null
  booking_number?: number | null
  buyer_name?: string | null
  unit_number?: string | null
}

export function PartnerCommissionsCard({
  partnerId,
  title,
}: {
  partnerId?: string
  title?: string
}) {
  const toast = useToast()
  const canApprove = useCan('partners:commission_approve')
  const canPay = useCan('partners:commission_pay')
  const [rev, setRev] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)

  const params = new URLSearchParams({
    limit: String(rowsPerPage),
    offset: String((page - 1) * rowsPerPage),
  })
  if (partnerId) params.set('partner_id', partnerId)
  const path = `/partners/commissions?${params}`
  type CommissionPage = {
    items: CommissionRow[]
    total: number
    total_net: string
  }
  const commissions = useAsync<CommissionPage>(
    `partner-commissions:${partnerId ?? 'all'}:${page}:${rowsPerPage}:${rev}`,
    () => authedFetch<CommissionPage>(path),
  )
  const rows = commissions.data?.items ?? []
  const total = commissions.data?.total ?? 0
  const totalNet = Number(commissions.data?.total_net ?? 0)

  const act = async (id: string, action: 'approve' | 'pay') => {
    setBusyId(id)
    try {
      await authedFetch(`/partners/commissions/${id}/${action}`, { method: 'POST' })
      toast(action === 'approve' ? 'Commission approved' : 'Commission marked as paid')
      setRev((r) => r + 1)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      {title && (
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-heading">{title}</h2>
          {rows.length > 0 && (
            <span className="text-caption font-medium text-foreground-ink">
              Total: {inr(totalNet)}
            </span>
          )}
        </div>
      )}
      {commissions.error ? (
        <p role="alert" className="text-caption text-danger">
          Could not load commissions: {errorMessage(commissions.error)}
        </p>
      ) : commissions.loading ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading commissions…
        </p>
      ) : rows.length === 0 ? (
        partnerId ? (
          <p className="text-body text-foreground-muted">
            No commissions accrued for this partner yet.
          </p>
        ) : (
          <EmptyState
            title="No commission entries yet"
            description="Accrued brokerage tranches appear here once partner bookings are created or payments are recorded."
          />
        )
      ) : (
        <div className="divide-y divide-line text-caption">
          {rows.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {!partnerId && (
                    <span className="text-body font-semibold text-foreground-ink">
                      {c.partner_name ?? 'Channel Partner'}
                      {c.partner_code ? ` (${c.partner_code})` : ''}
                    </span>
                  )}
                  {c.booking_number && (
                    <span className={partnerId ? 'text-body font-semibold text-foreground-ink' : 'text-foreground-muted'}>
                      {!partnerId ? '· ' : ''}Booking #{c.booking_number}
                      {c.unit_number ? ` · Flat ${c.unit_number}` : ''}
                      {c.buyer_name ? ` · ${c.buyer_name}` : ''}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-foreground-muted">
                  <span className="font-medium text-foreground-ink">
                    Net Payable: {inr(Number(c.net_payable))}
                  </span>{' '}
                  · Gross {inr(Number(c.gross_amount))} · TDS {inr(Number(c.tds_amount))} ·{' '}
                  {Number(c.gst_amount) > 0 ? `GST ${inr(Number(c.gst_amount))} · ` : ''}
                  {fmtDay(c.created_at)}
                  {c.paid_at ? ` · Paid ${fmtDay(c.paid_at)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  tone={
                    c.status === 'paid'
                      ? 'success'
                      : c.status === 'approved'
                        ? 'info'
                        : 'warning'
                  }
                >
                  {c.status}
                </Badge>
                {canApprove && c.status === 'accrued' && (
                  <Button
                    size="sm"
                    disabled={busyId === c.id}
                    onClick={() => void act(c.id, 'approve')}
                  >
                    Approve
                  </Button>
                )}
                {canPay && (c.status === 'accrued' || c.status === 'approved') && (
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === c.id}
                    onClick={() => void act(c.id, 'pay')}
                  >
                    Mark paid
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {total > 0 && (
        <Pagination
          page={page}
          rows={rowsPerPage}
          total={total}
          rowOptions={[20, 50, 100]}
          onPage={setPage}
          onRows={(r) => {
            setRowsPerPage(r)
            setPage(1)
          }}
        />
      )}
    </Card>
  )
}

export default function PartnerCommissionsPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Channel Partners"
        title="Commissions Ledger"
        subtitle="Accrued, approved, and paid channel partner brokerage tranches."
      />
      <PartnerCommissionsCard />
    </div>
  )
}
