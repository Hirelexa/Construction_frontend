import { Button, Modal, useToast } from '@shared/components'
import { openUnitsForBooking } from '@shared/data/store'
import { unitPrice } from '@shared/data/selectors'
import type { Unit } from '@shared/data/types'
import { inrShort } from '@shared/utils/format'

type Props = { open: boolean; onClose: () => void; units: readonly Unit[] }

/** Price list: from-price per tower and type, plus the rate per sq ft. */
export function PriceListModal({ open, onClose, units }: Props) {
  const rows = ['A', 'B', 'C'].flatMap((tower) =>
    (['2 BHK', '3 BHK'] as const).map((type) => {
      const mine = units.filter((u) => u.tower === tower && u.type === type)
      const prices = mine.map(unitPrice)
      return {
        key: `${tower}-${type}`,
        tower,
        type,
        count: mine.length,
        rate: mine[0]?.rate ?? 0,
        saleable: mine[0]?.saleable ?? 0,
        from: prices.length ? Math.min(...prices) : 0,
        to: prices.length ? Math.max(...prices) : 0,
      }
    }),
  )
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Price list"
      subtitle="Cedar · all-inclusive of floor rise and view charges"
      className="max-w-[640px]"
    >
      <table className="w-full text-left text-body">
        <thead>
          <tr className="text-label uppercase text-foreground-muted">
            {['Tower', 'Type', 'Flats', 'Saleable', 'Rate / sq ft', 'Price range'].map((h) => (
              <th key={h} className="border-b border-line px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line">
              <td className="px-2 py-2">Tower {r.tower}</td>
              <td className="px-2 py-2">{r.type}</td>
              <td className="px-2 py-2">{r.count}</td>
              <td className="px-2 py-2">{r.saleable.toLocaleString('en-IN')} sq ft</td>
              <td className="px-2 py-2">₹{r.rate.toLocaleString('en-IN')}</td>
              <td className="px-2 py-2">
                {inrShort(r.from)} – {inrShort(r.to)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Modal>
  )
}

/** Bulk action: release every not-yet-released flat to Sales. */
export function OpenUnitsModal({ open, onClose, units }: Props) {
  const toast = useToast()
  const pending = units.filter((u) => u.status === 'not_released')
  const byTower = ['A', 'B', 'C'].map(
    (t) => [t, pending.filter((u) => u.tower === t).length] as const,
  )
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Open units for booking"
      subtitle="Released flats become bookable by the sales team."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={pending.length === 0}
            onClick={() => {
              const n = openUnitsForBooking(pending.map((u) => u.id))
              toast(`${n} flats opened for booking`)
              onClose()
            }}
          >
            Open {pending.length} flats
          </Button>
        </>
      }
    >
      <p className="text-body text-foreground-body">
        {pending.length === 0
          ? 'Every flat has already been released.'
          : `${pending.length} flats are not released yet:`}
      </p>
      <ul className="mt-2 text-body text-foreground-muted">
        {byTower.map(([t, n]) => (
          <li key={t}>
            Tower {t}: {n} flats
          </li>
        ))}
      </ul>
    </Modal>
  )
}
