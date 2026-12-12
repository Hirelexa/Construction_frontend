import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCan } from '@shared/auth/useCan'
import { Badge, Drawer } from '@shared/components'
import { fmtDay, fmtDayYear, inr, towerLabel } from '@shared/utils/format'
import { loadBookingFinance, type BookingFinance } from '../finance/api'
import { getBookingDetail, money } from './api'
import BookingFormSection from './BookingFormSection'
import BuyersSection from './BuyersSection'
import ContractsSection from './ContractsSection'
import DetailsSection from './DetailsSection'
import OwnerDocuments from './OwnerDocuments'
import { useDocuments, useLoad } from './hooks'
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  bookingRef,
  KYC_LABEL,
  KYC_TONE,
} from './labels'

type Props = {
  projectId: string
  bookingId: string
  onClose: () => void
  /** Something the bookings list shows changed (buyers or details). */
  onChanged: () => void
}

/** One booking: buyers, permission-gated extended details, contracts and documents. */
export default function BookingDrawer({ projectId, bookingId, onClose, onChanged }: Props) {
  const canFinance = useCan('finance:view')
  const [fin, setFin] = useState<BookingFinance | null>(null)
  const { state, reload } = useLoad(
    useCallback(() => getBookingDetail(projectId, bookingId), [projectId, bookingId]),
  )
  const docs = useDocuments({ bookingId })

  useEffect(() => {
    if (!canFinance) return
    let active = true
    loadBookingFinance(projectId, bookingId)
      .then((res) => {
        if (active) setFin(res)
      })
      .catch(() => {
        // Ignore if finance data is unavailable for this role/mock.
      })
    return () => {
      active = false
    }
  }, [canFinance, projectId, bookingId])

  if (state.status !== 'ready') {
    return (
      <Drawer open onClose={onClose} title="Booking" className="max-w-[560px]">
        {state.status === 'loading' ? (
          <p role="status" className="text-body text-foreground-muted">
            Loading booking…
          </p>
        ) : (
          <p role="alert" className="text-body text-foreground-muted">
            {state.message}
          </p>
        )}
      </Drawer>
    )
  }

  const { booking: b, parties, contracts, details } = state.data
  const ref = bookingRef(b.booking_number)
  const cancelled = b.status === 'cancelled'
  const hasPrimary = parties.some((p) => p.role === 'primary')
  const changed = () => {
    reload()
    onChanged()
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Booking ${ref} · ${b.buyer_name}`}
      subtitle={`${b.unit.number} · ${b.unit.unit_type} · ${towerLabel(b.unit.tower)} · floor ${b.unit.floor}`}
      className="max-w-[560px]"
    >
      <div className="flex flex-col gap-5">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex gap-2">
              <Badge tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
              <Badge tone={KYC_TONE[b.kyc_status]}>{KYC_LABEL[b.kyc_status]}</Badge>
            </span>
            <span className="text-caption text-foreground-muted">
              Booked on {fmtDayYear(b.booked_on)}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-card border border-line bg-canvas p-3 text-body">
            <div>
              <div className="text-caption text-foreground-muted">Agreement value</div>
              <div className="text-subheading">{inr(money(b.agreement_value) ?? 0)}</div>
            </div>
            <div>
              <div className="text-caption text-foreground-muted">Saleable area</div>
              <div className="text-subheading">
                {(money(b.unit.saleable_area) ?? 0).toLocaleString('en-IN')} sq ft
              </div>
            </div>
            <div>
              <div className="text-caption text-foreground-muted">Registered on</div>
              <div className="text-subheading">
                {b.registered_on ? fmtDayYear(b.registered_on) : '—'}
              </div>
            </div>
          </div>
          {(() => {
            const agreement = fin?.agreementValue ?? money(b.agreement_value) ?? 0
            const paid = fin?.received ?? money(b.amount_paid) ?? 0
            const balanceLeft = Math.max(0, agreement - paid)
            return (
              <div className="mt-3 rounded-card border border-line bg-surface p-3 text-body">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <div className="text-caption text-foreground-muted">Total paid</div>
                    <div className="text-subheading font-semibold text-success tabular-nums">
                      {inr(paid)}
                    </div>
                  </div>
                  <div>
                    <div className="text-caption text-foreground-muted">Balance left</div>
                    <div className="text-subheading font-semibold text-foreground-ink tabular-nums">
                      {inr(balanceLeft)}
                    </div>
                  </div>
                  <div className="flex items-end justify-end">
                    <Link
                      to="/crm/finance/invoices"
                      className="text-caption font-medium text-brand hover:underline"
                    >
                      Open in Finance →
                    </Link>
                  </div>
                </div>
                {fin && (
                  <div className="mt-3 border-t border-line pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-caption font-semibold text-foreground-muted">
                      <span>Payment transactions ({fin.payments.length})</span>
                      {fin.advance > 0 && <span>Advance: {inr(fin.advance)}</span>}
                    </div>
                    {fin.payments.length === 0 ? (
                      <p className="text-caption text-foreground-muted">
                        No payment receipts recorded yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-line/60">
                        {fin.payments.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between py-1.5 text-caption"
                          >
                            <div>
                              <span className="font-mono font-medium text-foreground-ink">
                                {p.receiptNumber}
                              </span>{' '}
                              <span className="text-foreground-muted">
                                · {fmtDay(p.receivedOn)} · {p.mode.toUpperCase()}
                                {p.reference ? ` (${p.reference})` : ''}
                              </span>
                            </div>
                            <span className="font-semibold text-foreground-ink tabular-nums">
                              {inr(p.amount)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )
          })()}
        </div>

        <BuyersSection
          projectId={projectId}
          bookingId={b.id}
          parties={parties}
          cancelled={cancelled}
          onSaved={changed}
        />
        <BookingFormSection
          projectId={projectId}
          bookingId={b.id}
          aosOverdue={Boolean(b.aos_overdue)}
          paid={money(b.amount_paid) ?? 0}
          agreementValue={money(b.agreement_value) ?? 0}
          twoApplicants={parties.length > 1}
          onChanged={changed}
        />
        <DetailsSection
          projectId={projectId}
          bookingId={b.id}
          details={details}
          registeredOn={b.registered_on}
          onSaved={changed}
          onReload={reload}
        />
        <ContractsSection
          projectId={projectId}
          bookingId={b.id}
          bookingLabel={ref}
          contracts={contracts}
          blockedReason={
            cancelled
              ? 'A cancelled booking cannot have a contract.'
              : hasPrimary
                ? null
                : 'Add a primary buyer before generating a contract.'
          }
          onChanged={() => {
            reload()
            docs.reload() // a signed copy is a document of the booking
          }}
        />
        <OwnerDocuments owner={{ bookingId: b.id }} docs={docs} />
      </div>
    </Drawer>
  )
}
