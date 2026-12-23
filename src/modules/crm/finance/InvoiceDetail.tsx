import { useState } from 'react'
import { Ban, Download, FileText, Plus, Send } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  ProgressBar,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { useOrganizationLogo } from '@shared/branding/useOrganizationLogo'
import { imageUrlToEmbeddedLogo } from '@shared/branding/logoDataUrl'
import { withSignature, type Signature } from '@shared/branding/signature'
import SignatureToggle from '@shared/branding/SignatureToggle'
import logo from '../../../assets/bonsai-logo.png'
import { cn } from '@shared/utils/cn'
import { fmtDay, fmtDayYear, inr } from '@shared/utils/format'
import { downloadBlob } from '@shared/utils/download'
import { downloadHtmlAsPdf } from '@shared/utils/htmlPdf'
import {
  applyAdvance,
  demandLetterHtml,
  downloadReceipt,
  loadInvoice,
  loadSignature,
  sendDemandLetterEmail,
  sendReminder,
  voidInvoice,
  type DemandLetterHtmlOut,
} from './api'
import { bookingCode } from './bookingNumber'
import InvoiceAdminActions from './InvoiceAdminActions'
import InvoicePdfModal from './InvoicePdfModal'
import { withPdfStyle, withPrintStyle, withWordStyle } from './printStyle'
import { useFinance } from './useFinance'
import { RECON_LABEL, RECON_TONE, STATUS_LABEL, STATUS_TONE } from './status'

/** `account_missing`: the project has no complete collection account, so the letter has no bank
 * details. A backend that does not send it yet counts as not missing. */
type LetterPreview = DemandLetterHtmlOut & { account_missing?: boolean }

type Props = {
  invoiceId: string
  /** Goes up after every change, so the invoice is read again. */
  rev: number
  onRecordPayment: () => void
  onChanged: () => void
  onDeleted: (id: string) => void
}

/**
 * The organization's own logo, or the default one when it has none or it cannot be loaded. The same
 * object URL is used on screen and in print, and nothing is drawn while the logo is still loading so
 * the default does not flash (or get printed) first.
 */
function InvoiceLogo() {
  const organization = useSession()?.organization ?? ''
  const { url, loading } = useOrganizationLogo()
  const [broken, setBroken] = useState<string | null>(null)
  if (url !== null && broken !== url) {
    return (
      <img
        src={url}
        alt={organization}
        onError={() => setBroken(url)}
        className="h-[44px] w-auto max-w-[220px] object-contain object-left"
      />
    )
  }
  if (loading) return <span aria-hidden="true" className="block h-[44px] w-[120px]" />
  return <img src={logo} alt="Bonsai housing" className="h-[44px] w-auto" />
}

/** A printable demand invoice with its payments, as the server has it. */
export default function InvoiceDetail({
  invoiceId,
  rev,
  onRecordPayment,
  onChanged,
  onDeleted,
}: Props) {
  const { projectId, name } = useFinance()
  const toast = useToast()
  const canInvoice = useCan('finance:invoice')
  const canPay = useCan('finance:payments')
  const found = useAsync(`invoice:${invoiceId}:${rev}`, () => loadInvoice(projectId, invoiceId))
  const [voiding, setVoiding] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [letterModal, setLetterModal] = useState<
    (LetterPreview & { signature: Signature | null }) | null
  >(null)
  const [signed, setSigned] = useState(true)
  const [pdfOpen, setPdfOpen] = useState(false)
  const [letterSaving, setLetterSaving] = useState(false)
  const [emailTo, setEmailTo] = useState('')
  const [emailSending, setEmailSending] = useState(false)
  const { url: orgLogoUrl } = useOrganizationLogo()
  const organization = useSession()?.organization ?? ''

  const v = found.data
  if (found.error) {
    return (
      <Card role="alert" className="py-10 text-center text-body text-danger">
        {errorMessage(found.error)}
      </Card>
    )
  }
  if (!v) {
    return (
      <Card className="py-16 text-center text-body text-foreground-muted">
        <span role="status">Loading invoice…</span>
      </Card>
    )
  }

  const live = v.status !== 'void'
  const run = async (work: () => Promise<string>) => {
    setBusy(true)
    setError(undefined)
    try {
      toast(await work())
      onChanged()
      return true
    } catch (e) {
      setError(errorMessage(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const remind = () =>
    run(async () => {
      const r = await sendReminder(projectId, v.id)
      return r.changed > 0 ? `Reminder logged for ${v.buyer}` : 'No reminder was needed'
    })
  const payFromAdvance = () =>
    run(async () => {
      const paid = await applyAdvance(projectId, v.id)
      return `${inr(paid.received - v.received)} of the advance applied to ${v.number}`
    })
  const letter = async () => {
    setBusy(true)
    setError(undefined)
    try {
      const [preview, signature]: [LetterPreview, Signature | null] = await Promise.all([
        demandLetterHtml(projectId, v.id),
        loadSignature(projectId),
      ])
      const embedded = await imageUrlToEmbeddedLogo(orgLogoUrl ?? logo, 42)
      const logoTag = embedded
        ? `<img src="${embedded.dataUrl}" width="${embedded.width}" height="${embedded.height}" alt="${organization || 'Company logo'}" style="width:${embedded.width}px;height:${embedded.height}px;display:block;" />`
        : ''
      setLetterModal({
        ...preview,
        signature,
        html: preview.html.replace('<!--COMPANY_LOGO-->', logoTag),
      })
      setEmailTo(preview.buyer_email ?? '')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const receipt = async (payment: { id: string; receipt: string }) => {
    setBusy(true)
    setError(undefined)
    try {
      await downloadReceipt(projectId, payment)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  const accountMissing = letterModal?.account_missing ?? false
  const letterHtml =
    letterModal && withSignature(letterModal.html, signed ? letterModal.signature : null)
  const downloadLetterWord = () => {
    if (!letterModal || !letterHtml) return
    downloadBlob(
      letterModal.word_filename,
      new Blob(['\ufeff', withWordStyle(letterHtml)], { type: 'application/msword;charset=utf-8' }),
    )
  }
  /** Always one A4 page, saved straight to a file: no print dialog, no browser header or footer. */
  const downloadLetterPdf = async () => {
    if (!letterModal || !letterHtml) return
    setLetterSaving(true)
    try {
      await downloadHtmlAsPdf(
        withPdfStyle(letterHtml),
        `Demand letter ${v.number.replace(/\//g, '-')}.pdf`,
        'one-page',
      )
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setLetterSaving(false)
    }
  }
  const sendLetterEmail = async () => {
    if (!letterModal) return
    setEmailSending(true)
    try {
      const res = await sendDemandLetterEmail(projectId, v.id, emailTo.trim() || undefined)
      toast(`Demand letter emailed to ${res.sent_to}`)
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setEmailSending(false)
    }
  }
  const doVoid = async () => {
    if (await run(async () => (await voidInvoice(projectId, v.id, reason), `${v.number} voided`))) {
      setVoiding(false)
      setReason('')
    }
  }

  return (
    <div className="invoice-print-page flex flex-col gap-3">
      {error && (
        <p role="alert" className="text-caption text-danger print:hidden">
          {error}
        </p>
      )}

      <Card padded={false} aria-label={`Invoice ${v.number}`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-6 py-3 sm:px-8 print:hidden">
          <h2 className="mr-auto text-heading">Invoice details</h2>
          {canInvoice && live && v.balance > 0 && (
            <Button disabled={busy} onClick={() => void remind()}>
              <Send size={13} className="mr-2" /> Send reminder
            </Button>
          )}
          <InvoiceAdminActions invoice={v} onChanged={onChanged} onDeleted={onDeleted} />
          {canInvoice && live && v.received === 0 && (
            <Button disabled={busy} onClick={() => setVoiding(true)}>
              <Ban size={13} className="mr-2" /> Void
            </Button>
          )}
          {live && (
            <Button disabled={busy} onClick={() => void letter()}>
              <FileText size={13} className="mr-2" /> Demand letter
            </Button>
          )}
          <Button onClick={() => setPdfOpen(true)}>
            <Download size={13} className="mr-2" /> Download invoice
          </Button>
          {canPay && (
            <Button variant="primary" disabled={!live || v.balance === 0} onClick={onRecordPayment}>
              <Plus size={13} className="mr-2" /> Record payment
            </Button>
          )}
        </div>
        {live && v.balance > 0 && v.advance > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-canvas px-6 py-3 text-body sm:px-8 print:hidden">
            <span>
              {v.buyer} has already paid <strong>{inr(v.advance)}</strong> that is not used on any
              invoice.
            </span>
            {canPay && (
              <Button disabled={busy} onClick={() => void payFromAdvance()}>
                Apply {inr(Math.min(v.advance, v.balance))} to this invoice
              </Button>
            )}
          </div>
        )}
        <div className="p-6 sm:p-8">
          <div className="grid items-start gap-x-8 gap-y-6 sm:grid-cols-2">
            <div>
              <InvoiceLogo />
              <div className="mt-1 text-caption text-foreground-muted">{name}</div>
            </div>
            <div className="sm:text-right">
              <div className="text-eyebrow uppercase text-foreground-muted">Demand invoice</div>
              <div className="text-[20px] font-semibold">{v.number}</div>
              <div className="text-caption text-foreground-muted">
                Raised {fmtDayYear(v.issuedOn)} · due {fmtDayYear(v.dueOn)}
              </div>
              <Badge tone={STATUS_TONE[v.status]} className="mt-1">
                {STATUS_LABEL[v.status]}
              </Badge>
            </div>
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Billed to</div>
              <div className="text-subheading">{v.buyer}</div>
              {v.address && <div className="text-caption text-foreground-muted">{v.address}</div>}
            </div>
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Agreement value</div>
              <div className="text-subheading">{inr(v.agreementValue)}</div>
              <div className="text-caption text-foreground-muted">
                {v.unit ? `Flat ${v.unit} · ` : ''}Booking {bookingCode(v.bookingNumber)}
              </div>
            </div>
          </div>
          <hr className="mt-5 border-line" />

          {v.status === 'void' && v.voidReason && (
            <p className="mt-4 text-body text-danger">Voided: {v.voidReason}</p>
          )}

          <div className="mt-5">
            <table className="w-full text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  <th className="border-b border-line py-2 font-medium">Milestone</th>
                  <th className="border-b border-line py-2 text-center font-medium">Share</th>
                  <th className="border-b border-line py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="py-3">{v.milestone ?? 'Invoice'}</td>
                  <td className="py-3 text-center">
                    {v.sharePercent === null ? '—' : `${v.sharePercent}%`}
                  </td>
                  <td className="py-3 text-right">{inr(v.taxable)}</td>
                </tr>
              </tbody>
            </table>
            <div className="mt-3 grid items-end gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,1fr)_260px]">
              <div className="order-last sm:order-none">
                <ProgressBar value={v.percentPaid} tone="mint" label="Paid" />
                <div className="mt-1 text-caption text-foreground-muted">{v.percentPaid}% paid</div>
              </div>
              <div className="flex flex-col gap-1 text-body">
                {v.tax > 0 && (
                  <div className="flex justify-between">
                    <span className="text-foreground-muted">Tax ({v.taxPercent}%)</span>
                    <span>{inr(v.tax)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-foreground-muted">Invoice total</span>
                  <strong>{inr(v.total)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-foreground-muted">Received</span>
                  <strong className="text-success">{inr(v.received)}</strong>
                </div>
                <hr className="my-1 border-line" />
                <div className="flex justify-between text-subheading">
                  <span>Balance due</span>
                  <span>{inr(v.balance)}</span>
                </div>
              </div>
            </div>
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <h3 className="text-subheading">Payments against this invoice</h3>
            <ol className="mt-3 flex flex-col gap-4">
              <li className="grid grid-cols-[52px_14px_1fr] items-start gap-3 text-body">
                <span className="whitespace-nowrap text-foreground-muted">
                  {fmtDay(v.issuedOn)}
                </span>
                <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-lavender" />
                <span>
                  <span className="block text-subheading">Invoice raised</span>
                  <span className="block text-caption text-foreground-muted">
                    {v.milestone ?? 'Ad hoc invoice'} · {inr(v.total)}
                  </span>
                </span>
              </li>
              {v.timeline.map((p) => (
                <li
                  key={p.id}
                  className="grid grid-cols-[52px_14px_1fr_auto] items-start gap-3 text-body"
                >
                  <span className="whitespace-nowrap text-foreground-muted">{fmtDay(p.on)}</span>
                  <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-mint" />
                  <span>
                    <span className="block text-subheading">{inr(p.amount)} received</span>
                    <span className="block text-caption text-foreground-muted">
                      {p.mode.replace('_', ' ')}
                      {p.reference ? ` · ref ${p.reference}` : ''} · receipt {p.receipt}
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-2">
                    <Badge tone={RECON_TONE[p.recon]}>{RECON_LABEL[p.recon]}</Badge>
                    <Button
                      className="h-[30px] px-3 text-caption print:hidden"
                      aria-label={`Download receipt ${p.receipt}`}
                      disabled={busy}
                      onClick={() => void receipt({ id: p.paymentId, receipt: p.receipt })}
                    >
                      <Download size={12} className="mr-1.5" /> Receipt
                    </Button>
                  </span>
                </li>
              ))}
              {live && v.balance > 0 && (
                <li className="grid grid-cols-[52px_14px_1fr_auto] items-start gap-3 text-body">
                  <span className="whitespace-nowrap text-foreground-muted">{fmtDay(v.dueOn)}</span>
                  <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-peach" />
                  <span>
                    <span className="block text-subheading">Balance due</span>
                    <span className="block text-caption text-foreground-muted">
                      {inr(v.balance)}
                      {v.reminders.length > 0 &&
                        ` · ${v.reminders.length} reminder${v.reminders.length === 1 ? '' : 's'} sent`}
                    </span>
                  </span>
                  <Badge
                    tone={v.status === 'overdue' ? 'danger' : 'warning'}
                    className={cn(v.status === 'overdue' && 'font-semibold')}
                  >
                    {v.status === 'overdue' ? 'Overdue' : 'Open'}
                  </Badge>
                </li>
              )}
            </ol>
          </div>
        </div>
      </Card>

      <Modal
        closeOnBackdrop={false}
        open={voiding}
        onClose={() => setVoiding(false)}
        title={`Void ${v.number}`}
        subtitle="Only an invoice with nothing received can be voided. The record stays, marked void."
        footer={
          <>
            <Button onClick={() => setVoiding(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={reason.trim().length < 3 || busy}
              onClick={() => void doVoid()}
            >
              Void invoice
            </Button>
          </>
        }
      >
        <FormField label="Reason" required>
          <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </FormField>
        {error && (
          <p role="alert" className="mt-2 text-caption text-danger">
            {error}
          </p>
        )}
      </Modal>
      {pdfOpen && <InvoicePdfModal invoiceId={v.id} onClose={() => setPdfOpen(false)} />}
      <Modal
        open={letterModal !== null}
        onClose={() => setLetterModal(null)}
        title="Demand letter for disbursement"
        subtitle="Preview, download as Word/PDF, or email this formatted demand letter to the buyer."
        className="max-w-[820px]"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            {letterModal && (
              <div className="w-full">
                <SignatureToggle
                  signature={letterModal.signature}
                  checked={signed}
                  onChange={setSigned}
                />
              </div>
            )}
            <div className="flex flex-1 items-center gap-2 min-w-[220px]">
              <Input
                type="email"
                placeholder="Buyer email address"
                value={emailTo}
                onChange={(e) => setEmailTo(e.target.value)}
                className="h-[36px]"
              />
              {canInvoice && (
                <Button
                  variant="primary"
                  disabled={accountMissing || emailSending || !emailTo.trim()}
                  onClick={() => void sendLetterEmail()}
                >
                  <Send size={13} className="mr-1.5" />
                  {emailSending ? 'Sending…' : 'Send email'}
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button disabled={accountMissing} onClick={downloadLetterWord}>
                <Download size={13} className="mr-1.5" /> Word
              </Button>
              <Button
                disabled={accountMissing || letterSaving}
                onClick={() => void downloadLetterPdf()}
              >
                <Download size={13} className="mr-1.5" /> {letterSaving ? 'Preparing PDF…' : 'PDF'}
              </Button>
              <Button onClick={() => setLetterModal(null)}>Close</Button>
            </div>
          </div>
        }
      >
        {accountMissing && (
          <p
            role="alert"
            className="mb-3 rounded-control bg-warning-soft px-3 py-2 text-body font-medium print:hidden"
          >
            The project&apos;s collection account is not filled in, so this letter has no bank
            details. Add it in the project settings before you send or download it.
          </p>
        )}
        {letterModal && (
          <iframe
            title="Demand letter preview"
            srcDoc={withPrintStyle(letterHtml ?? '')}
            className="h-[520px] w-full rounded-control border border-line bg-white"
          />
        )}
      </Modal>
    </div>
  )
}
