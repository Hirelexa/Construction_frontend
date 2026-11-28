import { useEffect, useState } from 'react'
import { Button, Modal, useToast } from '@shared/components'
import { inrShort, towerLabel } from '@shared/utils/format'
import { loadPriceList, transition, type ApiTower, type PriceRow, type Unit } from './api'
import { errorMessage } from './useInventory'

type PriceListProps = {
  open: boolean
  onClose: () => void
  projectId: string
  projectName: string
  towers: readonly ApiTower[]
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** Price list: from-price per tower and type, plus the rate per sq ft. Loaded when opened. */
export function PriceListModal({ open, onClose, projectId, projectName, towers }: PriceListProps) {
  const [rows, setRows] = useState<PriceRow[] | null>(null)
  const [failed, setFailed] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let live = true
    loadPriceList(projectId, [...towers])
      .then((r) => {
        if (live) setRows(r)
      })
      .catch((error: unknown) => {
        if (live) setFailed(errorMessage(error))
      })
    return () => {
      live = false
    }
  }, [open, projectId, towers])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Price list"
      subtitle={`${projectName} · all-inclusive of floor rise and view charges`}
      className="max-w-[640px]"
    >
      {failed ? (
        <p className="text-body text-foreground-muted">{failed}</p>
      ) : rows === null ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading prices…
        </p>
      ) : (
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
                <td className="px-2 py-2">{towerLabel(r.tower)}</td>
                <td className="px-2 py-2">{r.type}</td>
                <td className="px-2 py-2">{r.count}</td>
                <td className="px-2 py-2">{r.saleable.toLocaleString('en-IN')} sq ft</td>
                <td className="px-2 py-2">
                  {r.rateFrom === r.rateTo
                    ? rupees(r.rateFrom)
                    : `${rupees(r.rateFrom)} – ${rupees(r.rateTo)}`}
                </td>
                <td className="px-2 py-2">
                  {inrShort(r.from)} – {inrShort(r.to)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Modal>
  )
}

type OpenProps = {
  open: boolean
  onClose: () => void
  projectId: string
  units: readonly Unit[]
  towers: readonly ApiTower[]
  reload: () => Promise<void>
}

/** Bulk action: release every not-yet-released flat to Sales. */
export function OpenUnitsModal({ open, onClose, projectId, units, towers, reload }: OpenProps) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const pending = units.filter((u) => u.status === 'not_released')
  const byTower = towers.map(
    (t) => [t.name, pending.filter((u) => u.towerId === t.id).length] as const,
  )

  const run = async () => {
    setBusy(true)
    try {
      // The server picks the flats with the same filter, so it opens exactly what was counted.
      const result = await transition(projectId, 'open', { status: ['not_released'] })
      toast(
        result.skipped > 0
          ? `${result.changed} flats opened, ${result.skipped} skipped: ${result.firstReason}`
          : `${result.changed} flats opened for booking`,
      )
      onClose()
      await reload()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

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
            disabled={pending.length === 0 || busy}
            onClick={() => void run()}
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
        {byTower.map(([name, n]) => (
          <li key={name}>
            {towerLabel(name)}: {n} flats
          </li>
        ))}
      </ul>
    </Modal>
  )
}
