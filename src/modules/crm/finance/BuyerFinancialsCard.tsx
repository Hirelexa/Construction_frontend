import { useMemo, useState } from 'react'
import { Download, FileText, Plus, Search } from 'lucide-react'
import { Badge, Button, Card, Chip } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useOrganizationLogo } from '@shared/branding/useOrganizationLogo'
import { imageUrlToEmbeddedLogo } from '@shared/branding/logoDataUrl'
import logo from '../../../assets/bonsai-logo.png'
import { downloadBlob } from '@shared/utils/download'
import { fmtDay, inr } from '@shared/utils/format'
import {
  demandLetter,
  findBookings,
  loadBookingFinance,
  type BookingFinance,
  type BookingPick,
} from './api'
import { STATUS_LABEL, STATUS_TONE } from './status'

type StatusFilter = 'all' | 'booked' | 'registered'

type Props = {
  projectId: string
  bookingId?: string
  rev?: number
  onSelectInvoice?: (invoiceId: string) => void
  onRaiseInvoice?: () => void
  onRecordPayment?: (booking?: BookingPick) => void
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

async function downloadStatementDoc(
  detail: BookingFinance,
  booking: BookingPick,
  organization: string,
  logoSrc: string,
) {
  const embedded = await imageUrlToEmbeddedLogo(logoSrc, 42)
  const logoHeader = embedded
    ? `<div style="margin-bottom:10px;"><img src="${embedded.dataUrl}" width="${embedded.width}" height="${embedded.height}" alt="${escapeHtml(organization || 'Company logo')}" style="width:${embedded.width}px;height:${embedded.height}px;display:block;" /></div>`
    : ''
  const balanceLeft = Math.max(0, detail.agreementValue - detail.received)
  const paymentRows =
    detail.payments.length === 0
      ? `<tr><td colspan="5" style="padding:8px;color:#666;">No payment receipts recorded for this booking yet.</td></tr>`
      : detail.payments
          .map(
            (p) => `<tr>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(p.receiptNumber)}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(fmtDay(p.receivedOn))}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(p.mode.toUpperCase())}${p.reference ? ` · ${escapeHtml(p.reference)}` : ''}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(p.status)}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;font-weight:600;">${escapeHtml(inr(p.amount))}</td>
            </tr>`,
          )
          .join('')

  const invoiceSection =
    detail.invoices.length === 0
      ? ''
      : `
        <h2 style="font-size:14pt;margin-top:20px;margin-bottom:8px;">Invoices (${detail.invoices.length})</h2>
        <table style="width:100%;border-collapse:collapse;font-size:10pt;">
          <thead>
            <tr style="background:#f3f4f6;">
              <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Invoice #</th>
              <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Status</th>
              <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">Total</th>
              <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">Balance</th>
            </tr>
          </thead>
          <tbody>
            ${detail.invoices
              .map(
                (inv) => `<tr>
                  <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(inv.number)}</td>
                  <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(STATUS_LABEL[inv.status])}</td>
                  <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${escapeHtml(inr(inv.total))}</td>
                  <td style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">${escapeHtml(inr(inv.balance))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>`

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>Financial Statement - Booking #${booking.number}</title>
</head>
<body style="font-family:Calibri,Arial,sans-serif;color:#111827;margin:24px;">
  ${logoHeader}
  ${organization ? `<div style="font-size:11pt;font-weight:700;color:#0f766e;margin-bottom:2px;">${escapeHtml(organization)}</div>` : ''}
  <h1 style="font-size:18pt;margin-bottom:4px;">Buyer Financial Statement</h1>
  <p style="color:#4b5563;margin-top:0;">
    <strong>Buyer:</strong> ${escapeHtml(detail.buyer)} &nbsp;|&nbsp;
    <strong>Booking #:</strong> ${booking.number} &nbsp;|&nbsp;
    <strong>Flat / Unit:</strong> ${escapeHtml(booking.unit)} &nbsp;|&nbsp;
    <strong>Status:</strong> ${escapeHtml(detail.status)}
  </p>

  <h2 style="font-size:14pt;margin-top:18px;margin-bottom:8px;">Financial Summary</h2>
  <table style="width:100%;border-collapse:collapse;font-size:10.5pt;">
    <tr>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Agreement Value</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;">${escapeHtml(inr(detail.agreementValue))}</td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Total Paid</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;color:#047857;font-weight:600;">${escapeHtml(inr(detail.received))}</td>
    </tr>
    <tr>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Balance Left</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;font-weight:600;">${escapeHtml(inr(balanceLeft))}</td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Invoiced / Pending</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;">${escapeHtml(inr(detail.invoiced))} / ${escapeHtml(inr(detail.pending))}</td>
    </tr>
    <tr>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Advance</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;">${escapeHtml(inr(detail.advance))}</td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;background:#f9fafb;"><strong>Overdue</strong></td>
      <td style="border:1px solid #d1d5db;padding:6px 10px;">${escapeHtml(inr(detail.overdue))}</td>
    </tr>
  </table>

  ${invoiceSection}

  <h2 style="font-size:14pt;margin-top:20px;margin-bottom:8px;">Transactions (${detail.payments.length})</h2>
  <table style="width:100%;border-collapse:collapse;font-size:10pt;">
    <thead>
      <tr style="background:#f3f4f6;">
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Receipt #</th>
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Date</th>
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Mode / Reference</th>
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Status</th>
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      ${paymentRows}
    </tbody>
  </table>
</body>
</html>`

  downloadBlob(
    `statement-booking-${booking.number}.doc`,
    new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }),
  )
}

/**
 * Per-person (booking) & overall booking financial summary inside Finance:
 * shows Agreement Value, Total Paid, Balance Left, Advance/Overdue, Invoices, and payment transactions.
 */
export default function BuyerFinancialsCard({
  projectId,
  bookingId,
  rev = 0,
  onSelectInvoice,
  onRaiseInvoice,
  onRecordPayment,
}: Props) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [internalId, setInternalId] = useState('')
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const bookingsAsync = useAsync(`buyer-fin-list:${projectId}:${rev}`, () =>
    findBookings(projectId, ''),
  )
  const bookings = useMemo(() => bookingsAsync.data ?? [], [bookingsAsync.data])
  const loadingList = bookingsAsync.loading
  const listError = bookingsAsync.error ? errorMessage(bookingsAsync.error) : undefined

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase()
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status.toLowerCase() !== statusFilter) return false
      if (!q) return true
      return (
        b.buyer.toLowerCase().includes(q) ||
        b.unit.toLowerCase().includes(q) ||
        String(b.number).includes(q)
      )
    })
  }, [bookings, search, statusFilter])

  const selectedId =
    bookingId ??
    (filteredBookings.some((b) => b.id === internalId)
      ? internalId
      : (filteredBookings[0]?.id ?? ''))
  const setSelectedId = setInternalId

  const detailAsync = useAsync(
    selectedId ? `buyer-fin-detail:${projectId}:${selectedId}:${rev}` : 'buyer-fin-detail:none',
    () => (selectedId ? loadBookingFinance(projectId, selectedId) : Promise.resolve(null)),
  )
  const detail = detailAsync.data ?? null
  const loadingDetail = detailAsync.loading
  const { url: orgLogoUrl } = useOrganizationLogo()
  const organization = useSession()?.organization ?? ''

  const selectedBooking = bookings.find((b) => b.id === selectedId)
  const totalAgreement = bookings.reduce((acc, b) => acc + b.agreementValue, 0)
  const balanceLeft = detail ? Math.max(0, detail.agreementValue - detail.received) : 0

  const handleDownloadInvoice = async (invoiceId: string, invoiceNumber: string) => {
    setDownloadingId(invoiceId)
    try {
      const blob = await demandLetter(projectId, invoiceId)
      downloadBlob(`invoice-${invoiceNumber.replace(/\//g, '-')}.pdf`, blob)
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-subheading font-semibold text-foreground-ink">
            Person &amp; Booking Financials
          </div>
          <div className="text-caption text-foreground-muted">
            {bookings.length > 0
              ? `Overall booked value: ${inr(totalAgreement)} across ${bookings.length} booking${bookings.length === 1 ? '' : 's'}`
              : 'Buyer-wise agreement value, payments received, balance left, and downloadable statements'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {detail && selectedBooking && (
            <Button
              type="button"
              className="h-[34px] px-3 text-caption"
              onClick={() =>
                void downloadStatementDoc(
                  detail,
                  selectedBooking,
                  organization,
                  orgLogoUrl ?? logo,
                )
              }
            >
              <Download size={13} className="mr-1.5" />
              Download statement
            </Button>
          )}
          {onRecordPayment && (
            <Button
              type="button"
              className="h-[34px] px-3 text-caption"
              onClick={() => onRecordPayment(selectedBooking)}
            >
              Record payment
            </Button>
          )}
          {onRaiseInvoice && (
            <Button type="button" className="h-[34px] px-3 text-caption" onClick={onRaiseInvoice}>
              <Plus size={13} className="mr-1" />
              Raise invoice
            </Button>
          )}
        </div>
      </div>

      {listError ? (
        <p role="alert" className="py-4 text-body text-danger">
          Could not load buyer financials: {listError}
        </p>
      ) : loadingList && bookings.length === 0 ? (
        <p role="status" className="py-4 text-body text-foreground-muted">
          Loading buyer financials…
        </p>
      ) : bookings.length === 0 ? (
        <p className="py-4 text-body text-foreground-muted">
          No bookings in this project yet. Create a booking to see buyer financials and transactions.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative block min-w-[220px]">
                <Search size={14} className="absolute top-[10px] left-3 text-foreground-muted" />
                <input
                  aria-label="Filter buyers"
                  placeholder="Search buyer, flat or booking #"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-[34px] w-full rounded-control border border-line-input bg-surface pr-3 pl-8 text-caption outline-none focus:border-brand"
                />
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'booked', 'registered'] as const).map((st) => (
                  <Chip
                    key={st}
                    active={statusFilter === st}
                    onClick={() => setStatusFilter(st)}
                  >
                    {st === 'all' ? 'All' : st === 'booked' ? 'Booked' : 'Registered'}
                  </Chip>
                ))}
              </div>
            </div>
            <select
              aria-label="Select buyer booking"
              className="h-[34px] rounded-control border border-line-input bg-surface px-3 text-caption outline-none focus:border-brand"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {filteredBookings.length === 0 ? (
                <option value="">No matching buyers</option>
              ) : (
                filteredBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    #{b.number} · {b.buyer} ({b.unit})
                  </option>
                ))
              )}
            </select>
          </div>

          {filteredBookings.length === 0 ? (
            <p className="py-3 text-caption text-foreground-muted">
              No buyers match your current search or filter.
            </p>
          ) : loadingDetail && !detail ? (
            <p role="status" className="py-3 text-caption text-foreground-muted">
              Loading financial details…
            </p>
          ) : (
            detail && (
              <>
                <div className="grid gap-3 rounded-control border border-line bg-canvas p-3 sm:grid-cols-5">
                  <div>
                    <div className="text-caption text-foreground-muted">Agreement value</div>
                    <div className="text-subheading font-semibold tabular-nums">
                      {inr(detail.agreementValue)}
                    </div>
                  </div>
                  <div>
                    <div className="text-caption text-foreground-muted">Total paid</div>
                    <div className="text-subheading font-semibold text-success tabular-nums">
                      {inr(detail.received)}
                    </div>
                  </div>
                  <div>
                    <div className="text-caption text-foreground-muted">Balance left</div>
                    <div className="text-subheading font-semibold text-foreground-ink tabular-nums">
                      {inr(balanceLeft)}
                    </div>
                  </div>
                  <div>
                    <div className="text-caption text-foreground-muted">Invoiced / Pending</div>
                    <div className="text-body font-medium tabular-nums">
                      {inr(detail.invoiced)} / {inr(detail.pending)}
                    </div>
                  </div>
                  <div>
                    <div className="text-caption text-foreground-muted">Advance / Overdue</div>
                    <div className="text-body font-medium tabular-nums">
                      {inr(detail.advance)} /{' '}
                      <span className={detail.overdue > 0 ? 'text-danger' : ''}>
                        {inr(detail.overdue)}
                      </span>
                    </div>
                  </div>
                </div>

                {detail.invoices.length > 0 && (
                  <div>
                    <div className="mb-1.5 text-caption font-semibold text-foreground-muted">
                      Invoices for {detail.buyer} ({detail.invoices.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {detail.invoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-1.5 text-caption"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectInvoice?.(inv.id)}
                            className="font-medium text-brand hover:underline"
                          >
                            {inv.number}
                          </button>
                          <span className="tabular-nums">{inr(inv.total)}</span>
                          <Badge tone={STATUS_TONE[inv.status]}>{STATUS_LABEL[inv.status]}</Badge>
                          <button
                            type="button"
                            disabled={downloadingId === inv.id}
                            onClick={() => void handleDownloadInvoice(inv.id, inv.number)}
                            className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] hover:bg-hover disabled:opacity-50"
                            title="Download invoice PDF"
                          >
                            <FileText size={12} />
                            {downloadingId === inv.id ? 'Downloading…' : 'PDF'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-caption font-semibold text-foreground-muted">
                    Transactions for {detail.buyer} ({detail.payments.length})
                  </div>
                  {detail.payments.length === 0 ? (
                    <p className="text-caption text-foreground-muted">
                      No payment receipts recorded for this booking yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-caption">
                        <thead className="border-b border-line text-foreground-muted">
                          <tr>
                            <th className="py-1.5 pr-3">Receipt #</th>
                            <th className="py-1.5 pr-3">Date</th>
                            <th className="py-1.5 pr-3">Mode / Reference</th>
                            <th className="py-1.5 pr-3">Status</th>
                            <th className="py-1.5 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line/60">
                          {detail.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="py-1.5 pr-3 font-mono font-medium">
                                {p.receiptNumber}
                              </td>
                              <td className="py-1.5 pr-3">{fmtDay(p.receivedOn)}</td>
                              <td className="py-1.5 pr-3">
                                {p.mode.toUpperCase()}
                                {p.reference ? ` · ${p.reference}` : ''}
                              </td>
                              <td className="py-1.5 pr-3">
                                <Badge
                                  tone={
                                    p.status === 'cleared' || p.status === 'recorded'
                                      ? 'success'
                                      : 'neutral'
                                  }
                                >
                                  {p.status}
                                </Badge>
                              </td>
                              <td className="py-1.5 text-right font-semibold tabular-nums">
                                {inr(p.amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )
          )}
        </>
      )}
    </Card>
  )
}
