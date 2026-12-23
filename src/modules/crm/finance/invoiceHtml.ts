import { escapeHtml, SIGNATURE_GAP } from '@shared/branding/signature'
import { MODE_LABEL, type InvoiceDetail } from './api'
import { bookingCode } from './bookingNumber'

/** `Rs. 11,90,000/-` (paise only when there are some), as the demand letter prints money. */
function rupees(amount: number): string {
  const digits = Number.isInteger(amount) ? 0 : 2
  return `Rs. ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}/-`
}

/** `15/11/2026`, as the demand letter prints dates. */
const day = (iso: string): string => iso.slice(0, 10).split('-').reverse().join('/')

const LINE = 'border-bottom:1px solid #e5e7eb;'
const HEAD = `padding:9px 12px;${LINE}color:#475569;text-transform:uppercase;font-size:11px;`

function amountRow(label: string, amount: number, color = '#111827'): string {
  return `<tr>
          <td style="padding:8px 12px;${LINE}color:#4b5563;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;${LINE}text-align:right;font-weight:600;color:${color};">${rupees(amount)}</td>
        </tr>`
}

function paymentsTable(v: InvoiceDetail): string {
  if (v.timeline.length === 0) return ''
  const cell = `padding:8px 12px;${LINE}color:#111827;`
  const rows = v.timeline
    .map(
      (p) => `<tr>
          <td style="${cell}">${escapeHtml(p.receipt)}</td>
          <td style="${cell}">${day(p.on)}</td>
          <td style="${cell}">${escapeHtml(MODE_LABEL[p.mode])}${p.reference ? ` &middot; ${escapeHtml(p.reference)}` : ''}</td>
          <td style="${cell}text-align:right;font-weight:600;">${rupees(p.amount)}</td>
        </tr>`,
    )
    .join('')
  return `
    <div style="font-weight:700;color:#0f172a;font-size:13px;margin-bottom:8px;">Payments received</div>
    <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;margin:0 0 20px;font-size:13px;">
      <thead>
        <tr style="background:#f8fafc;">
          <th style="${HEAD}text-align:left;">Receipt</th>
          <th style="${HEAD}text-align:left;">Date</th>
          <th style="${HEAD}text-align:left;">Mode</th>
          <th style="${HEAD}text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`
}

/** The box under the tables: when to pay, or that there is nothing to pay. */
function notice(v: InvoiceDetail): string {
  const [text, background, border, color] =
    v.status === 'void'
      ? [`VOID${v.voidReason ? `: ${v.voidReason}` : ''}`, '#fee2e2', '#ef4444', '#991b1b']
      : v.balance <= 0
        ? ['PAID IN FULL', '#dcfce7', '#22c55e', '#166534']
        : [`DUE DATE FOR PAYMENT: ${day(v.dueOn)}`, '#fef3c7', '#f59e0b', '#92400e']
  return `<div style="display:inline-block;background:${background};border:1px solid ${border};border-radius:6px;padding:8px 14px;font-size:13px;font-weight:700;color:${color};margin-bottom:8px;">${escapeHtml(text)}</div>`
}

/**
 * The invoice as a document, for the preview, print and Word. Its look follows the demand letter
 * (`letter_html` in the backend's finance/demand.py): change the two together.
 */
export function invoiceHtml(
  v: InvoiceDetail,
  { project, company, logoTag }: { project: string; company: string; logoTag: string },
): string {
  const title = escapeHtml(company || project)
  const flat = v.unit ? `Flat No. ${v.unit}, ` : ''
  const share = v.sharePercent === null ? '' : ` (${v.sharePercent}% of the agreement value)`
  return `<!DOCTYPE html>
<html lang="en" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word">
<head><meta charset="utf-8" /><title>Invoice ${escapeHtml(v.number.replace(/\//g, '-'))}</title></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:'Segoe UI',Arial,sans-serif;color:#1f2937;line-height:1.55;">
  <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;padding:32px 36px;">
    <table style="width:100%;border-collapse:collapse;border-bottom:2px solid #0f766e;padding-bottom:14px;margin-bottom:20px;">
      <tr>
        <td style="vertical-align:middle;">
          ${logoTag}
          <div style="font-size:18px;font-weight:700;color:#0f172a;margin-top:4px;">${title}</div>
          <div style="font-size:12px;color:#64748b;">Project: ${escapeHtml(project)}</div>
        </td>
        <td style="vertical-align:top;text-align:right;font-size:13px;color:#475569;">
          <div style="font-weight:700;color:#0f766e;text-transform:uppercase;letter-spacing:0.06em;font-size:11px;">Demand Invoice</div>
          <div style="margin-top:4px;font-weight:700;color:#0f172a;font-size:15px;">${escapeHtml(v.number)}</div>
          <div><strong>Date:</strong> ${day(v.issuedOn)}</div>
          <div><strong>Due:</strong> ${day(v.dueOn)}</div>
        </td>
      </tr>
    </table>
    <div style="margin-bottom:18px;font-size:14px;">
      <div style="color:#64748b;font-size:12px;text-transform:uppercase;letter-spacing:0.04em;">Billed to,</div>
      <div style="font-weight:700;color:#0f172a;font-size:15px;margin-top:2px;">${escapeHtml(v.buyer)}</div>
      ${v.address ? `<div style="font-size:13px;color:#475569;">${escapeHtml(v.address)}</div>` : ''}
    </div>
    <div style="background:#f0fdfa;border-left:4px solid #0f766e;padding:10px 14px;margin:16px 0 20px;font-weight:700;color:#0f172a;font-size:14px;">
      ${escapeHtml(`${flat}Booking ${bookingCode(v.bookingNumber)}`)} &middot; Agreement value ${rupees(v.agreementValue)}
    </div>
    <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;margin:0 0 20px;font-size:13px;">
      <thead>
        <tr style="background:#f8fafc;">
          <th style="${HEAD}text-align:left;">Particulars</th>
          <th style="${HEAD}text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${amountRow(`${v.milestone ?? 'Instalment Amount'}${share}`, v.taxable)}
        ${v.tax > 0 ? amountRow(`GST (${v.taxPercent}%)`, v.tax) : ''}
        ${amountRow('Invoice total', v.total)}
        ${amountRow('Received', v.received, '#15803d')}
        <tr style="background:#f0fdfa;">
          <td style="padding:10px 12px;font-weight:700;color:#0f172a;">Balance due</td>
          <td style="padding:10px 12px;text-align:right;font-weight:700;font-size:15px;color:#0f766e;">${rupees(v.balance)}</td>
        </tr>
      </tbody>
    </table>${paymentsTable(v)}
    ${notice(v)}
    <div style="font-size:14px;color:#0f172a;margin-top:22px;">
      <div>Thanking you,</div>
      ${SIGNATURE_GAP}
      <div style="font-weight:700;">Authorized Signatory</div>
      <div style="font-size:12px;color:#64748b;">For ${title}</div>
    </div>
  </div>
</body>
</html>`
}
