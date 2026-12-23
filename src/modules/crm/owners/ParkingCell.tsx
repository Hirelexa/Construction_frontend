import { parkingSummary } from '../inventory/parkingSummary'
import type { BookingRow } from './api'

/** The bays of the flat, or that they are not allotted yet, with what was sold under it. */
export default function ParkingCell({ b }: { b: BookingRow }) {
  const s = parkingSummary({
    type: b.parking_type,
    level: b.parking_level,
    size: b.parking_size,
    bays: b.parking_bays,
    allotted: b.parking_slots,
  })
  return (
    <>
      <div className={s.state === 'pending' ? 'text-warning' : undefined}>{s.headline}</div>
      {s.detail && <div className="text-caption text-foreground-muted">{s.detail}</div>}
    </>
  )
}
