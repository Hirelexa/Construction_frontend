import { useState } from 'react'
import { Download, FileText, Plus } from 'lucide-react'
import { Badge, Button, Card, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useOrganizationLogo } from '@shared/branding/useOrganizationLogo'
import { imageUrlToEmbeddedLogo } from '@shared/branding/logoDataUrl'
import { escapeHtml } from '@shared/branding/signature'
import logo from '../../../assets/bonsai-logo.png'
import { downloadBlob } from '@shared/utils/download'
import { fmtDay, inr } from '@shared/utils/format'
import {
  downloadReceipt,
  loadBookingFinance,
  MODE_LABEL,
  type BookingFinance,
  type BookingPaymentRow,
  type BookingPick,
  type InvoiceRow,
  type PaymentMode,
} from './api'
import InvoiceAdminActions from './InvoiceAdminActions'
import InvoicePdfModal from './InvoicePdfModal'
import { STATUS_LABEL, STATUS_TONE } from './status'

type Props = {
  projectId: string
  booking: BookingPick
  rev?: number
  onSelectInvoice?: (invoice: InvoiceRow) => void
  onRaiseInvoice?: () => void
  onRecordPayment?: () => void
  onInvoiceChanged: () => void
  onInvoiceDeleted: (id: string) => void
}

/** What a payment went to, in words: for the downloaded statement. */
function paidText(p: BookingPaymentRow): string {
  const parts = p.paid.map((i) => (p.paid.length > 1 ? `${i.number} (${inr(i.amount)})` : i.number))
  if (p.status === 'recorded' && p.unallocated > 0) parts.push(`${inr(p.unallocated)} advance`)
  return parts.join(', ') || '—'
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
      ? `<tr><td colspan="6" style="padding:8px;color:#666;">No payment receipts recorded for this booking yet.</td></tr>`
      : detail.payments
          .map(
            (p) => `<tr>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(p.receiptNumber)}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(fmtDay(p.receivedOn))}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(p.mode.toUpperCase())}${p.reference ? ` · ${escapeHtml(p.reference)}` : ''}</td>
              <td style="border:1px solid #d1d5db;padding:6px 8px;">${escapeHtml(paidText(p))}</td>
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
        <th style="border:1px solid #d1d5db;padding:6px 8px;text-align:left;">Invoice</th>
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
 * One buyer's account inside Finance: agreement value, paid, balance left, advance and overdue, with
 * the invoices and receipts behind them. The list above it decides whose account it is.
 */
export default function BuyerFinancialsCard({
  projectId,
  booking,
  rev = 0,
  onSelectInvoice,
  onRaiseInvoice,
  onRecordPayment,
  onInvoiceChanged,
  onInvoiceDeleted,
}: Props) {
  const toast = useToast()
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)

  const account = useAsync(`buyer-fin-detail:${projectId}:${booking.id}:${rev}`, () =>
    loadBookingFinance(projectId, booking.id),
  )
  const detail = account.data
  const { url: orgLogoUrl } = useOrganizationLogo()
  const organization = useSession()?.organization ?? ''

  const balanceLeft = detail ? Math.max(0, detail.agreementValue - detail.received) : 0

  const handleDownloadReceipt = async (p: BookingPaymentRow) => {
    setDownloadingId(p.id)
    try {
      await downloadReceipt(projectId, { id: p.id, receipt: p.receiptNumber })
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setDownloadingId(null)
    }
  }

  const openInvoice = (invoiceId: string) => {
    const invoice = detail?.invoices.find((i) => i.id === invoiceId)
    if (invoice) onSelectInvoice?.(invoice)
  }

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-heading">{booking.buyer}</h2>
          <div className="text-caption text-foreground-muted">
            Booking #{booking.number} · Flat {booking.unit}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {detail && (
            <Button
              type="button"
              className="h-[34px] px-3 text-caption"
              onClick={() =>
                void downloadStatementDoc(detail, booking, organization, orgLogoUrl ?? logo)
              }
            >
              <Download size={13} className="mr-1.5" />
              Download statement
            </Button>
          )}
          {onRecordPayment && (
            <Button type="button" className="h-[34px] px-3 text-caption" onClick={onRecordPayment}>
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

      {account.error ? (
        <p role="alert" className="py-4 text-body text-danger">
          Could not load buyer financials: {errorMessage(account.error)}
        </p>
      ) : !detail ? (
        <p role="status" className="py-4 text-body text-foreground-muted">
          Loading financial details…
        </p>
      ) : (
        <>
          <div className="grid gap-3 rounded-control border border-line bg-canvas p-3 sm:grid-cols-3 xl:grid-cols-5">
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
                      onClick={() => onSelectInvoice?.(inv)}
                      className="font-medium text-brand hover:underline"
                    >
                      {inv.number}
                    </button>
                    <span className="tabular-nums">{inr(inv.total)}</span>
                    <Badge tone={STATUS_TONE[inv.status]}>{STATUS_LABEL[inv.status]}</Badge>
                    <button
                      type="button"
                      aria-label={`Preview PDF of ${inv.number}`}
                      onClick={() => setPreviewId(inv.id)}
                      className="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] hover:bg-hover"
                      title="Preview and download invoice PDF"
                    >
                      <FileText size={12} />
                      PDF
                    </button>
                    <InvoiceAdminActions
                      compact
                      invoice={inv}
                      onChanged={onInvoiceChanged}
                      onDeleted={onInvoiceDeleted}
                    />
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
                      <th className="py-1.5 pr-3">Invoice</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5 text-right">Amount</th>
                      <th className="py-1.5 pl-4">
                        <span className="sr-only">Receipt</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/60">
                    {detail.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-1.5 pr-3 font-mono font-medium">{p.receiptNumber}</td>
                        <td className="py-1.5 pr-3">{fmtDay(p.receivedOn)}</td>
                        <td className="py-1.5 pr-3">
                          {MODE_LABEL[p.mode as PaymentMode] ?? p.mode}
                          {p.reference ? ` · ${p.reference}` : ''}
                        </td>
                        <td className="py-1.5 pr-3">
                          {p.paid.map((i) => (
                            <div key={i.invoiceId}>
                              <button
                                type="button"
                                title={`Open ${i.number}`}
                                onClick={() => openInvoice(i.invoiceId)}
                                className="cursor-pointer font-medium whitespace-nowrap text-brand hover:underline"
                              >
                                {i.number}
                              </button>
                              <span className="text-foreground-muted">
                                {' · '}
                                {i.milestone ?? 'Ad hoc invoice'}
                                {i.amount !== p.amount && ` · ${inr(i.amount)}`}
                              </span>
                            </div>
                          ))}
                          {p.status === 'recorded' && p.unallocated > 0 ? (
                            <div className="text-foreground-muted">
                              {inr(p.unallocated)} not used on an invoice yet
                            </div>
                          ) : (
                            p.paid.length === 0 && '—'
                          )}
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
                        <td className="w-px py-1.5 pl-4 text-right whitespace-nowrap">
                          {p.status === 'recorded' && (
                            <button
                              type="button"
                              aria-label={`Download receipt ${p.receiptNumber}`}
                              disabled={downloadingId === p.id}
                              onClick={() => void handleDownloadReceipt(p)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded border border-line px-2 py-0.5 text-[11px] hover:bg-hover disabled:opacity-50"
                            >
                              <Download size={12} />
                              {downloadingId === p.id ? 'Downloading…' : 'Receipt'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
      {previewId && <InvoicePdfModal invoiceId={previewId} onClose={() => setPreviewId(null)} />}
    </Card>
  )
}
