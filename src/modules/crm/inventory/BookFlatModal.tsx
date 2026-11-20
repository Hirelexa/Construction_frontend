import { useMemo, useState } from 'react'
import { Badge, Button, Input, Modal, useToast } from '@shared/components'
import { bookUnit, useDataset } from '@shared/data/store'
import type { Unit } from '@shared/data/types'
import { fmtDayTime } from '@shared/utils/format'
import { cn } from '@shared/utils/cn'

type Props = { unit: Unit; open: boolean; onClose: () => void }

/** Lead picker: choose which lead from the funnel this flat is booked for. */
export default function BookFlatModal({ unit, open, onClose }: Props) {
  const d = useDataset()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string>()
  const channelName = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels])
  const leads = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return d.leads
      .filter((l) => !l.duplicateOf && l.stage !== 'Booked' && l.stage !== 'Lost')
      .filter((l) => !needle || `${l.name} ${l.phone}`.toLowerCase().includes(needle))
      .slice(0, 30)
  }, [d.leads, q])

  const confirm = () => {
    if (!picked) return
    const id = bookUnit(unit.id, picked)
    if (id) toast(`${unit.id} booked as ${id}`)
    setPicked(undefined)
    setQ('')
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Book ${unit.id}`}
      subtitle="Pick the lead this flat is being booked for."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!picked} onClick={confirm}>
            Create booking
          </Button>
        </>
      }
    >
      <Input
        aria-label="Search leads"
        placeholder="Search lead by name or phone"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <ul className="mt-3 flex max-h-[320px] flex-col gap-1 overflow-y-auto">
        {leads.map((l) => (
          <li key={l.id}>
            <button
              type="button"
              onClick={() => setPicked(l.id)}
              aria-pressed={picked === l.id}
              className={cn(
                'flex w-full items-center justify-between gap-3 rounded-control border px-3 py-2 text-left',
                picked === l.id ? 'border-brand bg-pale' : 'border-line hover:bg-hover',
              )}
            >
              <span>
                <span className="block text-body text-foreground-ink">{l.name}</span>
                <span className="block text-caption text-foreground-muted">
                  {l.phone} · {channelName.get(l.channelId)} · {fmtDayTime(l.arrivedAt)}
                </span>
              </span>
              <Badge tone="info">{l.stage}</Badge>
            </button>
          </li>
        ))}
        {leads.length === 0 && (
          <li className="py-4 text-center text-body text-foreground-muted">No matching leads</li>
        )}
      </ul>
    </Modal>
  )
}
