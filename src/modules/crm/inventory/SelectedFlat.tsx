import { useState } from 'react'
import { Car } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, useToast, type BadgeTone } from '@shared/components'
import { useSession } from '@shared/auth/session'
import { holdUnit, releaseHold, setUnitOpenForBooking } from '@shared/data/store'
import { UNIT_STATUS_LABEL, unitPrice } from '@shared/data/selectors'
import type { Unit, UnitStatus } from '@shared/data/types'
import { fmtDayTime, inr } from '@shared/utils/format'
import { cn } from '@shared/utils/cn'
import BookFlatModal from './BookFlatModal'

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

/** Right-hand panel: price breakup, open-for-booking switch, hold and book actions. */
export default function SelectedFlat({ unit }: { unit: Unit }) {
  const toast = useToast()
  const userName = useSession()?.name ?? 'Unknown user'
  const [booking, setBooking] = useState(false)
  const switchable = unit.status === 'open' || unit.status === 'not_released'
  const base = unit.saleable * unit.rate

  return (
    <Card className="flex flex-col gap-3 xl:sticky xl:top-[78px]">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Selected flat</div>
          <h2 className="text-[24px] leading-[30px] font-semibold">{unit.id}</h2>
          <p className="text-body text-foreground-muted">
            {unit.type} · floor {unit.floor} · {unit.facing.toLowerCase()} facing
          </p>
        </div>
        <Badge tone={TONE[unit.status]}>{UNIT_STATUS_LABEL[unit.status]}</Badge>
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-card border border-line bg-canvas p-3">
        {[
          ['Carpet', `${unit.carpet.toLocaleString('en-IN')} sq ft`],
          ['Saleable', `${unit.saleable.toLocaleString('en-IN')} sq ft`],
          ['Rate', `${inr(unit.rate)} / sq ft`],
          ['View', unit.view],
        ].map(([k, v]) => (
          <div key={k}>
            <div className="text-caption text-foreground-muted">{k}</div>
            <div className="text-subheading">{v}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <Row label="Base price" value={inr(base)} />
        <Row label="Floor rise" value={inr(unit.floorRise)} />
        {unit.viewCharge > 0 && <Row label="Garden-view charge" value={inr(unit.viewCharge)} />}
        <hr className="border-line" />
        <Row label="Total" value={inr(unitPrice(unit))} strong />
      </div>

      {switchable && (
        <div className="rounded-card border border-line bg-pale p-3">
          <label className="flex cursor-pointer items-center gap-3 text-subheading">
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={unit.status === 'open'}
              onChange={(e) => {
                setUnitOpenForBooking(unit.id, e.target.checked)
                toast(
                  e.target.checked
                    ? `${unit.id} is open for booking`
                    : `${unit.id} held back from Sales`,
                )
              }}
              aria-label="Open for booking"
            />
            <span className="relative h-[20px] w-[36px] shrink-0 rounded-full bg-line-input transition peer-checked:bg-brand after:absolute after:top-[2px] after:left-[2px] after:h-[16px] after:w-[16px] after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-[16px]" />
            Open for booking
          </label>
          <p className="mt-2 text-caption text-foreground-muted">
            Sales can book this flat now. Switch off to hold it back.
          </p>
        </div>
      )}

      {unit.status === 'hold' && (
        <div className="rounded-card border border-line bg-warning-soft p-3 text-body text-warning">
          Held by {unit.heldBy ?? 'a team member'}
          {unit.holdUntil ? ` until ${fmtDayTime(unit.holdUntil)}` : ''}.
        </div>
      )}

      <p className="flex items-center gap-2 text-body text-foreground-muted">
        <Car size={15} aria-hidden="true" />
        {unit.parkingId ? `Comes with parking ${unit.parkingId}` : 'No parking linked'}
      </p>

      {unit.bookingId && (
        <Link to="/owners/bookings" className="text-body text-brand">
          Booked as {unit.bookingId} · view in Owners
        </Link>
      )}

      <div className="flex gap-2">
        <Button
          variant="primary"
          disabled={unit.status !== 'open' && unit.status !== 'hold'}
          onClick={() => setBooking(true)}
        >
          Book this flat
        </Button>
        {unit.status === 'hold' ? (
          <Button
            onClick={() => {
              releaseHold(unit.id)
              toast(`Hold released on ${unit.id}`)
            }}
          >
            Release hold
          </Button>
        ) : (
          <Button
            disabled={unit.status !== 'open'}
            onClick={() => {
              holdUnit(unit.id, userName)
              toast(`${unit.id} held for 48 h`)
            }}
          >
            Hold 48 h
          </Button>
        )}
      </div>
      <BookFlatModal unit={unit} open={booking} onClose={() => setBooking(false)} />
    </Card>
  )
}
