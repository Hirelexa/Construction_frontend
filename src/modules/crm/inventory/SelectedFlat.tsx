import { useEffect, useState } from 'react'
import { Car } from 'lucide-react'
import { Badge, Button, Card, useToast, type BadgeTone } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { UNIT_STATUS_LABEL } from '@shared/data/selectors'
import type { UnitStatus } from '@shared/data/types'
import { fmtDayTime, inr, toLocalMinute } from '@shared/utils/format'
import { cn } from '@shared/utils/cn'
import { transition, loadUnitDetail, type Action, type Unit, type UnitDetail } from './api'
import { errorMessage } from './useInventory'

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
}

/** Right-hand panel: price breakup, open-for-booking switch, hold and release. */
export default function SelectedFlat({ unit, towerName, projectId, rev, reload }: Props) {
  const toast = useToast()
  const canOpen = useCan('inventory:open')
  const canHold = useCan('inventory:hold')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState<{ unitId: string; detail: UnitDetail } | null>(null)
  const detail = loaded?.unitId === unit.id ? loaded.detail : null
  const switchable = unit.status === 'open' || unit.status === 'not_released'

  useEffect(() => {
    let live = true
    loadUnitDetail(projectId, unit.id)
      .then((d) => live && setLoaded({ unitId: unit.id, detail: d }))
      .catch(() => undefined) // the numbers from the list stay on screen
    return () => {
      live = false
    }
  }, [projectId, unit.id, rev])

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

  const money = (n: number | undefined) => (n === undefined ? '—' : inr(n))

  return (
    <Card className="flex flex-col gap-3 xl:sticky xl:top-[78px]">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Selected flat</div>
          <h2 className="text-[24px] leading-[30px] font-semibold">{unit.number}</h2>
          <p className="text-body text-foreground-muted">
            {unit.type} · tower {towerName} · floor {unit.floor} · {unit.facing.toLowerCase()}{' '}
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
        <hr className="border-line" />
        <Row label="Total" value={inr(detail?.breakup.total ?? unit.price)} strong />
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

      <p className="flex items-center gap-2 text-body text-foreground-muted">
        <Car size={15} aria-hidden="true" />
        {detail && detail.parking.length > 0
          ? `Comes with parking ${detail.parking.join(', ')}`
          : 'No parking linked'}
      </p>

      <div className="flex gap-2">
        {/* Booking is created by the booking flow, which moves the flat to booked. */}
        <Button
          variant="primary"
          disabled
          title="Flats are booked from Sales, which is not connected yet"
        >
          Book this flat
        </Button>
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
    </Card>
  )
}
