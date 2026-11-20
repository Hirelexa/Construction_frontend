import { Download, Plus, Send } from 'lucide-react'
import { Badge, Button, Card, ProgressBar, useToast, type BadgeTone } from '@shared/components'
import { useDataset } from '@shared/data/store'
import type { InvoiceView } from '@shared/data/selectors'
import type { ReconState } from '@shared/data/types'
import logo from '../../../assets/bonsai-logo.png'
import { cn } from '@shared/utils/cn'
import { daysBetween, fmtDay, fmtDayYear, inr, pct } from '@shared/utils/format'

const RECON_TONE: Record<ReconState, BadgeTone> = {
  Reconciled: 'success',
  'Match suggested': 'info',
  Unmatched: 'neutral',
}

type Props = { invoice: InvoiceView; onRecordPayment: () => void }

/** A printable demand invoice with its payment timeline. */
export default function InvoiceDetail({ invoice: v, onRecordPayment }: Props) {
  const d = useDataset()
  const toast = useToast()
  const booking = d.bookings.find((b) => b.id === v.bookingId)
  const unit = d.units.find((u) => u.id === v.unit)
  const owner = d.owners.find((o) => o.id === booking?.ownerId)
  const payments = d.payments
    .filter((p) => p.invoiceId === v.id)
    .sort((a, b) => a.date.localeCompare(b.date))
  const left = daysBetween(d.today, v.dueOn)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap justify-end gap-2 print:hidden">
        <Button
          onClick={() =>
            toast(
              v.balance > 0 ? `Reminder sent to ${v.buyer}` : 'Nothing to remind: invoice is paid',
            )
          }
        >
          <Send size={13} className="mr-2" /> Send reminder
        </Button>
        <Button onClick={() => window.print()}>
          <Download size={13} className="mr-2" /> PDF
        </Button>
        <Button variant="primary" disabled={v.balance === 0} onClick={onRecordPayment}>
          <Plus size={13} className="mr-2" /> Record payment
        </Button>
      </div>

      <Card className="p-6 sm:p-8" aria-label={`Invoice ${v.number}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <img src={logo} alt="Bonsai housing" className="h-[44px] w-auto" />
            <div className="mt-1 text-caption text-foreground-muted">
              Cedar · RERA escrow account ••4471
            </div>
          </div>
          <div className="text-right">
            <div className="text-eyebrow uppercase text-foreground-muted">Demand invoice</div>
            <div className="text-[20px] font-semibold">{v.number}</div>
            <div className="text-caption text-foreground-muted">
              Raised {fmtDayYear(v.raisedOn)} · due {fmtDayYear(v.dueOn)}
            </div>
          </div>
        </div>
        <hr className="my-5 border-line" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Billed to</div>
            <div className="text-subheading">
              {v.buyer}
              {owner?.coOwner ? ` & ${owner.coOwner}` : ''}
            </div>
            <div className="text-caption text-foreground-muted">
              Flat {v.unit} · {unit?.type} · Tower {unit?.tower}
            </div>
          </div>
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Agreement value</div>
            <div className="text-subheading">{booking ? inr(booking.agreementValue) : '—'}</div>
            <div className="text-caption text-foreground-muted">Booking {v.bookingId}</div>
          </div>
        </div>

        <table className="mt-6 w-full text-left text-body">
          <thead>
            <tr className="text-label uppercase text-foreground-muted">
              <th className="border-b border-line py-2 font-medium">Milestone</th>
              <th className="border-b border-line py-2 text-center font-medium">Share</th>
              <th className="border-b border-line py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="py-3">{v.milestone}</td>
              <td className="py-3 text-center">{v.share}%</td>
              <td className="py-3 text-right">{inr(v.amount)}</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-2 ml-auto flex w-full max-w-[260px] flex-col gap-1 text-body">
          <div className="flex justify-between">
            <span className="text-foreground-muted">Invoice total</span>
            <strong>{inr(v.amount)}</strong>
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
        <ProgressBar value={pct(v.received, v.amount)} tone="mint" className="mt-4" label="Paid" />
        <div className="mt-1 text-caption text-foreground-muted">
          {pct(v.received, v.amount)}% paid
        </div>

        <h3 className="mt-6 text-subheading">Payments against this invoice</h3>
        <ol className="mt-3 flex flex-col gap-4">
          <li className="grid grid-cols-[44px_14px_1fr] items-start gap-3 text-body">
            <span className="text-foreground-muted">{fmtDay(v.raisedOn)}</span>
            <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-lavender" />
            <span>
              <span className="block text-subheading">Invoice raised</span>
              <span className="block text-caption text-foreground-muted">
                {v.milestone} milestone · {inr(v.amount)}
              </span>
            </span>
          </li>
          {payments.map((p) => (
            <li
              key={p.id}
              className="grid grid-cols-[44px_14px_1fr_auto] items-start gap-3 text-body"
            >
              <span className="text-foreground-muted">{fmtDay(p.date)}</span>
              <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-mint" />
              <span>
                <span className="block text-subheading">{inr(p.amount)} received</span>
                <span className="block text-caption text-foreground-muted">
                  {p.mode} · ref {p.ref}
                </span>
              </span>
              <Badge tone={RECON_TONE[p.recon]}>{p.recon}</Badge>
            </li>
          ))}
          {v.balance > 0 && (
            <li className="grid grid-cols-[44px_14px_1fr_auto] items-start gap-3 text-body">
              <span className="text-foreground-muted">{fmtDay(v.dueOn)}</span>
              <span className="mt-[5px] h-[10px] w-[10px] rounded-full bg-peach" />
              <span>
                <span className="block text-subheading">Balance due</span>
                <span className="block text-caption text-foreground-muted">
                  {inr(v.balance)} · reminder goes out {fmtDay(v.dueOn)}
                </span>
              </span>
              <Badge
                tone={left < 0 ? 'danger' : 'warning'}
                className={cn(left < 0 && 'font-semibold')}
              >
                {left < 0 ? `${-left} days late` : `${left} days left`}
              </Badge>
            </li>
          )}
        </ol>
      </Card>
    </div>
  )
}
