import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Car, Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  Textarea,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { fmtDayTime, inr, toLocalMinute, towerLabel } from '@shared/utils/format'
import { nonNegativeNumberError, optionalTextError } from '@shared/utils/validators'
import { cn } from '@shared/utils/cn'
import {
  cancelBookingOfUnit,
  transition,
  loadBookedParking,
  loadUnitDetail,
  updateUnitAdditionalPrice,
  type Action,
  type Unit,
  type UnitDetail,
} from './api'
import { useAsync } from '@shared/api/useAsync'
import { listMedia, type Media } from './mediaApi'
import { parkingSummary } from './parkingSummary'
import UnitVisualsSection from './UnitVisualsSection'
import NewBookingModal from '../owners/NewBookingModal'
import { PERM } from '../owners/api'
import { errorMessage } from './useInventory'
import { planOf, planPath } from './plans/plans'

const NO_MEDIA: Media[] = []

const TONE: Record<UnitStatus, BadgeTone> = {
  open: 'success',
  not_released: 'neutral',
  hold: 'warning',
  booked: 'info',
  registered: 'outline',
}

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={cn('flex items-center justify-between text-body', strong && 'text-subheading')}>
    <span className={strong ? '' : 'text-foreground-muted'}>{label}</span>
    <span>{value}</span>
  </div>
)

type Props = {
  unit: Unit
  towerName: string
  projectId: string
  /** Goes up after every reload of the page's data, so the detail is fetched again. */
  rev: number
  reload: () => Promise<void>
  /** The flat's pricing from the page's list, shown at once while its own detail loads. */
  facts?: UnitDetail
  /**
   * False while the flat is only being swept over with the pointer: the panel shows what is already
   * known and asks the server nothing until the pointer rests on the flat.
   */
  settled?: boolean
}

/** Right-hand panel: price breakup, open-for-booking switch, hold and release. */
export default function SelectedFlat({
  unit,
  towerName,
  projectId,
  rev,
  reload,
  facts,
  settled = true,
}: Props) {
  const navigate = useNavigate()
  const toast = useToast()
  const canOpen = useCan('inventory:open')
  const canHold = useCan('inventory:hold')
  const canManage = useCan('inventory:manage')
  const canCancelBooking = useCan('sales:manage_bookings')
  const mayBook = useCan(PERM.book)
  const mayBookAlt = useCan(PERM.bookAlt)
  const canBook = mayBook || mayBookAlt
  // The booking form opens here, on this flat; the new booking then opens on the Bookings page.
  const [booking, setBooking] = useState(false)
  // Booking a 2 BHK or 3 BHK flat starts from its floor plan page; other flats open the booking
  // form here.
  const book = () => {
    const plan = planOf({ name: unit.type })
    if (plan) navigate(planPath(plan, unit.number))
    else setBooking(true)
  }
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [cancelProblem, setCancelProblem] = useState<string | null>(null)
  const [editingPrice, setEditingPrice] = useState(false)
  const [addAmount, setAddAmount] = useState('')
  const [addReason, setAddReason] = useState('')
  const [busy, setBusy] = useState(false)
  // Same keys as the media panel and the parking card, so each list is fetched once for the page.
  // Every list is shared through the page cache: a flat hovered before shows its answers at once.
  // The keys change after every edit (rev), so an answer from the last minute is still right.
  const enabled = { enabled: settled, freshFor: 60_000 }
  const drawings =
    useAsync(
      `flat-drawings:${projectId}:${unit.id}:${rev}`,
      () => listMedia(projectId, 'drawing', unit.id),
      enabled,
    ).data ?? NO_MEDIA
  const parkingLayouts =
    useAsync(
      `parking-layout:${projectId}:${rev}`,
      () => listMedia(projectId, 'parking_layout'),
      enabled,
    ).data ?? NO_MEDIA
  const otherMedia =
    useAsync(`other-media:${projectId}:${rev}`, () => listMedia(projectId, 'media_other'), enabled)
      .data ?? NO_MEDIA
  // The flat's own detail (with its hold and parking); until it arrives, the list's pricing.
  const own = useAsync(
    `unit-detail:${projectId}:${unit.id}:${rev}`,
    () => loadUnitDetail(projectId, unit.id),
    enabled,
  ).data
  const detail = own ?? facts ?? null
  // What a booked flat was sold for parking: the bays are allotted later when only a type and a
  // number of bays were chosen, so "no bay" must not read as "no parking".
  const booked = unit.status === 'booked' || unit.status === 'registered'
  const sold = useAsync(
    `unit-booked-parking:${projectId}:${unit.id}:${rev}`,
    () => loadBookedParking(projectId, unit.id),
    { enabled: settled && booked, freshFor: 60_000 },
  ).data
  const parking = parkingSummary({
    type: sold?.type,
    level: sold?.level,
    size: sold?.size,
    bays: sold?.bays,
    allotted: detail?.parking,
  })
  const switchable = unit.status === 'open' || unit.status === 'not_released'

  /** Send one transition for this flat, then refresh. The server decides whether it is allowed. */
  const act = async (action: Action, done: string) => {
    setBusy(true)
    try {
      const result = await transition(projectId, action, { unitIds: [unit.id] })
      toast(result.changed > 0 ? done : (result.firstReason ?? 'Nothing changed'))
      await reload()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const cancelBooking = async () => {
    setBusy(true)
    setCancelProblem(null)
    try {
      await cancelBookingOfUnit(projectId, unit.id, reason.trim())
      toast(`Booking cancelled. ${unit.number} is open for booking again`)
      setCancelling(false)
      setReason('')
      await reload()
    } catch (error) {
      // Kept in the dialog: the usual cause is money received, which the person has to read.
      setCancelProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const money = (n: number | undefined) => (n === undefined ? '—' : inr(n))

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Selected flat</div>
          <h2 className="text-[24px] leading-[30px] font-semibold">{unit.number}</h2>
          <p className="text-body text-foreground-muted">
            {unit.type} · {towerLabel(towerName)} · floor {unit.floor} · {unit.facing.toLowerCase()}{' '}
            facing
          </p>
        </div>
        <Badge tone={TONE[unit.status]}>{UNIT_STATUS_LABEL[unit.status]}</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-card border border-line bg-canvas p-3">
        {[
          ['Carpet', detail ? `${detail.carpet.toLocaleString('en-IN')} sq ft` : '—'],
          ['Saleable', `${unit.saleable.toLocaleString('en-IN')} sq ft`],
          ['Rate', detail ? `${inr(detail.rate)} / sq ft` : '—'],
          ['View', detail?.view ?? '—'],
        ].map(([k, v]) => (
          <div key={k}>
            <div className="text-caption text-foreground-muted">{k}</div>
            <div className="text-subheading">{v}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <Row label="Base price" value={money(detail?.breakup.base)} />
        <Row label="Floor rise" value={money(detail?.breakup.floorRise)} />
        {(detail?.breakup.viewCharge ?? 0) > 0 && (
          <Row label="View charge" value={money(detail?.breakup.viewCharge)} />
        )}
        {(detail?.breakup.additionalPrice ?? 0) > 0 && (
          <Row
            label={
              detail?.breakup.additionalPriceReason
                ? `Additional (${detail.breakup.additionalPriceReason})`
                : 'Additional price'
            }
            value={money(detail?.breakup.additionalPrice)}
          />
        )}
        <hr className="border-line" />
        <Row label="Total" value={inr(detail?.breakup.total ?? unit.price)} strong />
        {canManage &&
          unit.status !== 'booked' &&
          unit.status !== 'registered' &&
          detail?.version && (
            <Button
              size="sm"
              variant="outline"
              className="mt-1 self-start"
              onClick={() => {
                setAddAmount(
                  (detail.breakup.additionalPrice ?? 0) > 0
                    ? String(detail.breakup.additionalPrice)
                    : '',
                )
                setAddReason(detail.breakup.additionalPriceReason ?? '')
                setEditingPrice(true)
              }}
            >
              <Plus size={13} className="mr-1" />
              {(detail.breakup.additionalPrice ?? 0) > 0
                ? 'Edit additional price'
                : 'Add additional price'}
            </Button>
          )}
      </div>

      {switchable && (
        <div className="rounded-card border border-line bg-pale p-3">
          <label className="flex cursor-pointer items-center gap-3 text-subheading">
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={unit.status === 'open'}
              disabled={!canOpen || busy}
              onChange={(e) =>
                void (e.target.checked
                  ? act('open', `${unit.number} is open for booking`)
                  : act('hold_back', `${unit.number} held back from Sales`))
              }
              aria-label="Open for booking"
            />
            <span className="relative h-[20px] w-[36px] shrink-0 rounded-full bg-line-input transition peer-checked:bg-brand peer-disabled:opacity-50 after:absolute after:top-[2px] after:left-[2px] after:h-[16px] after:w-[16px] after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-[16px]" />
            Open for booking
          </label>
          <p className="mt-2 text-caption text-foreground-muted">
            {canOpen
              ? 'Sales can book this flat now. Switch off to hold it back.'
              : 'You need the Open for booking permission to change this.'}
          </p>
        </div>
      )}

      {unit.status === 'hold' && (
        <div className="rounded-card border border-line bg-warning-soft p-3 text-body text-warning">
          Held by {detail?.heldBy ?? 'a team member'}
          {detail?.holdUntil ? ` until ${fmtDayTime(toLocalMinute(detail.holdUntil))}` : ''}.
        </div>
      )}

      <div className="flex items-start gap-2 text-body text-foreground-muted">
        <Car size={15} className="mt-[3px] shrink-0" aria-hidden="true" />
        <div>
          {parking.state === 'none' ? (
            'No parking linked'
          ) : parking.state === 'pending' ? (
            <span className="text-warning">Parking sold, bays not allotted yet</span>
          ) : (
            `Comes with parking ${parking.headline}`
          )}
          {parking.detail && <div className="text-caption">{parking.detail}</div>}
          {sold?.amount ? (
            <div className="text-caption">Parking charged {inr(sold.amount)}</div>
          ) : null}
        </div>
      </div>

      {/* Visual layouts: Floor Plan, Parking Lot, Parking Grid & Customer View */}
      <UnitVisualsSection
        projectId={projectId}
        unit={unit}
        towerName={towerName}
        detail={detail}
        drawings={drawings}
        parkingLayouts={parkingLayouts}
        otherMedia={otherMedia}
        onBook={canBook ? book : undefined}
      />

      {/* Wraps, so a booked flat's three buttons stay inside the card. */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={busy || unit.status !== 'open' || !canBook}
          title={
            !canBook
              ? 'You need permission to book units'
              : unit.status === 'open'
                ? 'Proceed to book this flat'
                : 'Only open flats can be booked'
          }
          onClick={book}
        >
          Book this flat
        </Button>
        {unit.status === 'booked' && (
          <Button
            disabled={busy || !canCancelBooking}
            title={canCancelBooking ? undefined : 'You need permission to manage bookings'}
            onClick={() => {
              setCancelProblem(null)
              setCancelling(true)
            }}
          >
            Cancel booking
          </Button>
        )}
        {unit.status === 'hold' ? (
          <Button
            disabled={busy || !(canHold || canOpen)}
            onClick={() => void act('release', `Hold released on ${unit.number}`)}
          >
            Release hold
          </Button>
        ) : (
          <Button
            disabled={busy || unit.status !== 'open' || !canHold}
            onClick={() => void act('hold', `${unit.number} is on hold`)}
          >
            Hold this flat
          </Button>
        )}
      </div>

      {canBook && (
        <NewBookingModal
          open={booking}
          onClose={() => {
            setBooking(false)
            // Closing may have saved a draft, which holds the flat.
            void reload()
          }}
          projectId={projectId}
          startUnit={{ id: unit.id, number: unit.number }}
          onCreated={(id) => navigate(`/crm/bookings?booking=${encodeURIComponent(id)}`)}
        />
      )}

      <Modal
        closeOnBackdrop={false}
        open={cancelling}
        title={`Cancel the booking of ${unit.number}`}
        onClose={() => setCancelling(false)}
        footer={
          <>
            <Button onClick={() => setCancelling(false)}>Keep booking</Button>
            <Button
              variant="primary"
              className="bg-danger border-danger"
              disabled={!reason.trim() || busy}
              onClick={() => void cancelBooking()}
            >
              Cancel booking
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-body">
            The flat goes back to open for booking, its parking is freed and the lead returns to
            where it was. A booking with money received cannot be cancelled until that is dealt
            with.
          </p>
          <FormField label="Reason" required>
            <Textarea
              value={reason}
              maxLength={300}
              placeholder="Why is the booking being cancelled?"
              onChange={(e) => setReason(e.target.value)}
            />
          </FormField>
          {cancelProblem && (
            <p role="alert" className="text-caption text-danger">
              {cancelProblem}
            </p>
          )}
        </div>
      </Modal>
      <Modal
        open={editingPrice}
        title={`Additional price for ${unit.number}`}
        subtitle="Add extra charges (e.g. interior package, modular kitchen) with a reason. Customers and Sales will see the updated total."
        onClose={() => setEditingPrice(false)}
        footer={
          <>
            <Button onClick={() => setEditingPrice(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={
                busy ||
                Boolean(
                  (addAmount.trim() && nonNegativeNumberError(addAmount)) ||
                  optionalTextError(addReason, 120, 'Reason') ||
                  (Number(addAmount || 0) > 0 && !addReason.trim()),
                )
              }
              onClick={() => {
                if (!detail?.version) return
                const amt = Number(addAmount || 0)
                if (Number.isNaN(amt) || amt < 0) {
                  toast('Enter a valid non-negative amount.')
                  return
                }
                setBusy(true)
                void updateUnitAdditionalPrice(
                  projectId,
                  unit.id,
                  detail.version,
                  amt.toFixed(2),
                  amt > 0 ? addReason.trim() : null,
                )
                  .then(async () => {
                    toast(`Updated price for ${unit.number}`)
                    setEditingPrice(false)
                    await reload()
                  })
                  .catch((err) => toast(errorMessage(err)))
                  .finally(() => setBusy(false))
              }}
            >
              {busy ? 'Saving…' : 'Save price'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField
            label="Reason / description"
            required={Number(addAmount || 0) > 0}
            error={
              optionalTextError(addReason, 120, 'Reason') ??
              (Number(addAmount || 0) > 0 && !addReason.trim()
                ? 'Reason is required when adding an amount'
                : undefined)
            }
          >
            <Input
              placeholder="e.g. Interior upgrade, Modular kitchen"
              maxLength={120}
              value={addReason}
              onChange={(e) => setAddReason(e.target.value)}
            />
          </FormField>
          <FormField
            label="Additional amount (₹)"
            error={addAmount.trim() ? nonNegativeNumberError(addAmount) : undefined}
          >
            <Input
              type="number"
              min={0}
              placeholder="e.g. 500000"
              value={addAmount}
              onChange={(e) => setAddAmount(e.target.value)}
            />
          </FormField>
          {detail && (
            <p className="text-caption text-foreground-muted">
              New total price:{' '}
              <strong className="text-foreground-ink">
                {inr(
                  detail.breakup.base +
                    detail.breakup.floorRise +
                    detail.breakup.viewCharge +
                    Math.max(0, Number(addAmount || 0)),
                )}
              </strong>
            </p>
          )}
        </div>
      </Modal>
    </Card>
  )
}
