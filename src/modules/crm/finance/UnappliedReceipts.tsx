import { useState } from 'react'
import { Badge, Button, Card, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay, inr } from '@shared/utils/format'
import {
  applyAdvance,
  loadBookingFinance,
  loadUnappliedReceipts,
  MODE_LABEL,
  type InvoiceRow,
  type PaymentMode,
  type UnappliedReceipt,
} from './api'
import { STATUS_LABEL, STATUS_TONE } from './status'

/**
 * Receipts the buyer has paid that no invoice has been paid from yet. Nothing is applied on its
 * own: a person picks the invoice. The server pays that invoice from the buyer's advance, oldest
 * receipt first, up to the invoice's balance, so it may use an older receipt of the same buyer
 * before this one.
 */
export default function UnappliedReceipts({
  projectId,
  rev,
  canApply,
  onChanged,
}: {
  projectId: string
  rev: number
  canApply: boolean
  onChanged: () => void
}) {
  const [reloads, setReloads] = useState(0)
  const [more, setMore] = useState<{
    key: string
    items: UnappliedReceipt[]
    next: string | null
  }>()
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<string>()
  const [openId, setOpenId] = useState<string>()
  const key = `${projectId}|${rev}|${reloads}`
  const first = useAsync(`unapplied:${key}`, () => loadUnappliedReceipts(projectId))
  const extra = more?.key === key ? more : undefined
  const items = [...(first.data?.items ?? []), ...(extra?.items ?? [])]
  const next = extra ? extra.next : (first.data?.next ?? null)

  // Nothing to apply, nothing to show: the panel is a worklist, not a permanent section.
  if (first.data && items.length === 0) return null
  if (!first.data && !first.error) return null

  const showMore = async () => {
    if (!next) return
    setLoadingMore(true)
    setMoreError(undefined)
    try {
      const page = await loadUnappliedReceipts(projectId, next)
      setMore({ key, items: [...(extra?.items ?? []), ...page.items], next: page.next })
    } catch (e) {
      setMoreError(errorMessage(e))
    } finally {
      setLoadingMore(false)
    }
  }
  const applied = () => {
    setOpenId(undefined)
    setReloads((r) => r + 1)
    onChanged()
  }

  return (
    <Card padded={false} className="print:hidden">
      <div className="flex flex-col gap-1 border-b border-line px-5 py-4">
        <h2 className="text-[15px] font-semibold">Receipts not applied to an invoice</h2>
        <p className="text-desc text-foreground-muted">
          These receipts are recorded but no invoice has been paid from them. Nothing is applied
          automatically. Choose an invoice and the buyer&apos;s advance pays it, oldest receipt
          first, up to its balance.
        </p>
      </div>
      {first.error ? (
        <p role="alert" className="px-5 py-3 text-body text-danger">
          {errorMessage(first.error)}
        </p>
      ) : null}
      <ul aria-label="Receipts not applied" className="divide-y divide-line">
        {items.map((r) => (
          <li key={r.id} className="px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium">
                  {r.payer} · Booking #{r.bookingNumber}
                </div>
                <div className="text-caption text-foreground-muted">
                  {r.receiptNumber} · {MODE_LABEL[r.mode as PaymentMode] ?? r.mode}
                  {r.reference ? ` · ${r.reference}` : ''} · {fmtDay(r.receivedOn)}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="font-semibold">{inr(r.unapplied)}</div>
                  <div className="text-caption text-foreground-muted">
                    not applied{r.unapplied < r.amount ? ` of ${inr(r.amount)}` : ''}
                  </div>
                </div>
                <Button
                  disabled={!canApply}
                  title={canApply ? undefined : 'Your role cannot apply receipts'}
                  onClick={() => setOpenId(openId === r.id ? undefined : r.id)}
                >
                  {openId === r.id ? 'Close' : 'Apply to an invoice'}
                </Button>
              </div>
            </div>
            {openId === r.id && (
              <OpenInvoices projectId={projectId} receipt={r} onApplied={applied} />
            )}
          </li>
        ))}
      </ul>
      {(next || moreError) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-2">
          {next && (
            <Button
              className="h-[30px] px-[10px] text-caption"
              disabled={loadingMore}
              onClick={() => void showMore()}
            >
              Show more
            </Button>
          )}
          {moreError && (
            <span role="alert" className="text-caption text-danger">
              {moreError}
            </span>
          )}
        </div>
      )}
    </Card>
  )
}

/** The buyer's invoices that still have a balance, each with its own Apply button. */
function OpenInvoices({
  projectId,
  receipt,
  onApplied,
}: {
  projectId: string
  receipt: UnappliedReceipt
  onApplied: () => void
}) {
  const toast = useToast()
  const [busy, setBusy] = useState<string>()
  const [error, setError] = useState<string>()
  const booking = useAsync(`unapplied-booking:${projectId}:${receipt.bookingId}`, () =>
    loadBookingFinance(projectId, receipt.bookingId),
  )
  const open: InvoiceRow[] = (booking.data?.invoices ?? []).filter(
    (i) => i.status !== 'void' && i.status !== 'paid' && i.balance > 0,
  )
  const apply = async (invoice: InvoiceRow) => {
    setBusy(invoice.id)
    setError(undefined)
    try {
      await applyAdvance(projectId, invoice.id)
      toast(`Applied to ${invoice.number}`)
      onApplied()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <div className="mt-3 rounded-control border border-line p-3">
      {booking.loading && !booking.data && (
        <p className="text-caption text-foreground-muted">Loading this buyer&apos;s invoices…</p>
      )}
      {booking.error ? (
        <p role="alert" className="text-caption text-danger">
          {errorMessage(booking.error)}
        </p>
      ) : null}
      {booking.data && open.length === 0 && (
        <p className="text-caption text-foreground-muted">
          This buyer has no invoice with a balance to apply it to.
        </p>
      )}
      {open.length > 0 && (
        <ul aria-label={`Open invoices of booking ${receipt.bookingNumber}`} className="divide-y">
          {open.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <div className="font-medium">
                  {i.number}
                  {i.milestone ? ` · ${i.milestone}` : ''}{' '}
                  <Badge tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Badge>
                </div>
                <div className="text-caption text-foreground-muted">
                  Due {fmtDay(i.dueOn)} · balance {inr(i.balance)}
                </div>
              </div>
              <Button
                variant="primary"
                disabled={busy !== undefined}
                aria-label={`Apply to invoice ${i.number}`}
                onClick={() => void apply(i)}
              >
                {busy === i.id ? 'Applying…' : 'Apply'}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-2 text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
