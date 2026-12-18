import { useCallback, useState } from 'react'
import { useCan } from '@shared/auth/useCan'
import { Badge, Button, FormField, Input, useToast } from '@shared/components'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  cancelBooking,
  errorText,
  getBookingTerms,
  getSalesBooking,
  money,
  signBooking,
  type SalesBooking,
  type Signatory,
} from './api'
import { AOS_SHARE, SIGNATORIES } from './bookingForm'
import { useLoad } from './hooks'

/** Signing and cancelling a booking are booking-manager actions on the server. */
const MANAGE = 'sales:manage_bookings'

type Props = {
  projectId: string
  bookingId: string
  /** The list's flag: still booked, past the AOS date, and no agreement date yet. */
  aosOverdue: boolean
  /** Whether the booking has a second applicant (Applicant 2 signs only then). */
  twoApplicants: boolean
  /** Money received so far, and the agreement value: the AOS is given once 20% is received. */
  paid: number
  agreementValue: number
  onChanged: () => void
}

/**
 * The printed booking form on a booking: when the Agreement of Sale is due, the six signature
 * boxes (ticked now or later) and cancelling a booking that missed its AOS, with the project's
 * cancellation charge. Hidden for someone who cannot read the booking on the Sales side.
 */
export default function BookingFormSection({
  projectId,
  bookingId,
  aosOverdue,
  twoApplicants,
  paid,
  agreementValue,
  onChanged,
}: Props) {
  const { state, set } = useLoad(
    useCallback(() => getSalesBooking(projectId, bookingId), [projectId, bookingId]),
  )
  if (state.status !== 'ready') return null
  return (
    <FormSection
      projectId={projectId}
      booking={state.data}
      aosOverdue={aosOverdue}
      twoApplicants={twoApplicants}
      paid={paid}
      needed={Math.round(agreementValue * AOS_SHARE * 100) / 100}
      onSaved={(next) => {
        set(next)
        // A signature changes only this section; a cancel changes the booking everywhere.
        if (next.status === 'cancelled') onChanged()
      }}
    />
  )
}

function FormSection({
  projectId,
  booking: b,
  aosOverdue,
  twoApplicants,
  paid,
  needed,
  onSaved,
}: {
  projectId: string
  booking: SalesBooking
  aosOverdue: boolean
  twoApplicants: boolean
  paid: number
  needed: number
  onSaved: (next: SalesBooking) => void
}) {
  const canManage = useCan(MANAGE)
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<{ reason: string; charge: string } | null>(null)
  const live = b.status === 'booked'
  const boxes = SIGNATORIES.filter((s) => s.id !== 'applicant_2' || twoApplicants)

  const sign = async (role: Signatory, signed: boolean) => {
    setBusy(role)
    setError(null)
    try {
      onSaved(await signBooking(projectId, b, role, signed))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const startCancel = async () => {
    setError(null)
    let charge = ''
    if (aosOverdue) {
      // A missed AOS is cancelled with the project's charge, as the terms say.
      try {
        const terms = await getBookingTerms(projectId)
        charge = String(money(terms.cancellation_charge) ?? '')
      } catch {
        charge = ''
      }
    }
    setCancelling({
      reason: aosOverdue ? 'Agreement of Sale not signed by the due date' : '',
      charge,
    })
  }

  const cancel = async () => {
    if (!cancelling) return
    setBusy('cancel')
    setError(null)
    try {
      const charge = cancelling.charge.trim()
      const next = await cancelBooking(
        projectId,
        b,
        cancelling.reason.trim(),
        charge ? Number(charge).toFixed(2) : null,
      )
      setCancelling(null)
      toast('Booking cancelled')
      onSaved(next)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const chargeOk = /^\d+(\.\d{1,2})?$/.test(cancelling?.charge.trim() || '0')

  return (
    <section aria-label="Booking form" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-subheading">Booking form</h3>
        {aosOverdue && live && <Badge tone="danger">AOS overdue</Badge>}
      </div>

      <dl className="grid grid-cols-2 gap-3 rounded-card border border-line bg-canvas p-3 text-body">
        <div>
          <dt className="text-caption text-foreground-muted">AOS due by</dt>
          <dd className="text-subheading">{b.aos_due_on ? fmtDayYear(b.aos_due_on) : '—'}</dd>
        </div>
        {live && (
          <div className="col-span-2">
            <dt className="text-caption text-foreground-muted">
              Received towards the AOS (20% is needed before it is given)
            </dt>
            <dd className="text-subheading">
              {inr(paid)} of {inr(needed)}{' '}
              {paid >= needed ? (
                <Badge tone="success">Ready for the AOS</Badge>
              ) : (
                <Badge tone="warning">{inr(needed - paid)} to go</Badge>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-caption text-foreground-muted">Car parking</dt>
          <dd className="text-subheading">{parkingLabel(b)}</dd>
        </div>
        {b.status === 'cancelled' && (
          <>
            <div>
              <dt className="text-caption text-foreground-muted">Cancellation charge</dt>
              <dd className="text-subheading">
                {b.cancellation_charge ? inr(money(b.cancellation_charge) ?? 0) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-foreground-muted">Reason</dt>
              <dd className="text-body">{b.cancel_reason ?? '—'}</dd>
            </div>
          </>
        )}
      </dl>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-label text-foreground-ink">Signatures</legend>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {boxes.map((s) => {
            const done = b.signatures[s.id]
            return (
              <li key={s.id}>
                <label className="flex items-start gap-3 text-body text-foreground-ink">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 accent-brand"
                    checked={Boolean(done)}
                    disabled={!canManage || !live || busy !== null}
                    onChange={(e) => void sign(s.id, e.target.checked)}
                  />
                  <span>
                    {s.label}
                    {done && (
                      <span className="block text-caption text-foreground-muted">
                        Ticked by {done.name} · {fmtDayYear(done.at.slice(0, 10))}
                      </span>
                    )}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </fieldset>

      {canManage && live && !cancelling && (
        <div>
          <Button variant="danger" className="h-[30px] px-3" onClick={() => void startCancel()}>
            Cancel booking
          </Button>
        </div>
      )}
      {cancelling && (
        <div className="flex flex-col gap-3 rounded-card border border-danger/40 p-3">
          <FormField label="Reason">
            <Input
              value={cancelling.reason}
              maxLength={300}
              onChange={(e) => setCancelling({ ...cancelling, reason: e.target.value })}
            />
          </FormField>
          <FormField
            label="Cancellation charge (₹)"
            error={chargeOk ? undefined : 'Enter an amount'}
          >
            <Input
              inputMode="decimal"
              value={cancelling.charge}
              placeholder="No charge"
              onChange={(e) => setCancelling({ ...cancelling, charge: e.target.value })}
            />
          </FormField>
          <p className="text-caption text-foreground-muted">
            The flat and its parking go back to open. A booking with money received cannot be
            cancelled until that is dealt with in Finance.
          </p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy !== null || !cancelling.reason.trim() || !chargeOk}
              onClick={() => void cancel()}
            >
              Cancel booking
            </Button>
            <Button disabled={busy !== null} onClick={() => setCancelling(null)}>
              Keep booking
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-body text-danger">
          {error}
        </p>
      )}
    </section>
  )
}

const BAY: Record<string, string> = {
  package: 'package',
  side_by_side: 'side by side',
  back_to_back: 'back to back',
  open: 'open',
  covered: 'covered',
}

function parkingLabel(b: SalesBooking): string {
  if (!b.parking_type) return 'None'
  if (b.parking_type === 'package' && b.parking_level) {
    return b.parking_level.replace(/\+/g, ' + ')
  }
  const kind = BAY[b.parking_type] ?? b.parking_type
  return b.parking_level ? `${b.parking_level}, ${kind}` : kind
}
