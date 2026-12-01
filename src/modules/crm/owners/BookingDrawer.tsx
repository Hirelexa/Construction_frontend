import { useCallback } from 'react'
import { Badge, Drawer } from '@shared/components'
import { fmtDayYear, inr, towerLabel } from '@shared/utils/format'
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
  const { state, reload } = useLoad(
    useCallback(() => getBookingDetail(projectId, bookingId), [projectId, bookingId]),
  )
  const docs = useDocuments({ bookingId })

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
          <p className="mt-2 text-caption text-foreground-muted">
            Payments for this booking are tracked in Finance.
          </p>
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
