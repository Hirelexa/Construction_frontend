import { useMemo, useState } from 'react'
import { Button, Drawer, FormField, Input, useToast } from '@shared/components'
import { bookUnit, useDataset } from '@shared/data/store'
import { unitPrice } from '@shared/data/selectors'
import { inr } from '@shared/utils/format'

type Props = { open: boolean; onClose: () => void; onCreated: (bookingId: string) => void }

/** Add a booking: pick an open flat and the lead it is booked for. */
export default function AddBookingDrawer({ open, onClose, onCreated }: Props) {
  const d = useDataset()
  const toast = useToast()
  const [unitId, setUnitId] = useState('')
  const [q, setQ] = useState('')
  const [leadId, setLeadId] = useState('')

  const units = d.units.filter((u) => u.status === 'open' || u.status === 'hold').slice(0, 200)
  const leads = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return d.leads
      .filter((l) => !l.duplicateOf && l.stage !== 'Booked' && l.stage !== 'Lost')
      .filter((l) => !needle || `${l.name} ${l.phone}`.toLowerCase().includes(needle))
      .slice(0, 8)
  }, [d.leads, q])
  const unit = units.find((u) => u.id === unitId)

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add booking"
      subtitle="Book an open flat for a lead. Agreement and loan details can be added afterwards."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!unit || !leadId}
            onClick={() => {
              const id = bookUnit(unitId, leadId)
              if (id) {
                toast(`Booking ${id} created`)
                onCreated(id)
              }
              setUnitId('')
              setLeadId('')
              setQ('')
              onClose()
            }}
          >
            Create booking
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Flat" required>
          <select
            aria-label="Flat"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
          >
            <option value="">Select an open flat</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.id} · {u.type} · {inr(unitPrice(u))}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Lead" required>
          <Input
            aria-label="Search lead"
            placeholder="Search by name or phone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </FormField>
        <ul className="flex flex-col gap-1">
          {leads.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                aria-pressed={leadId === l.id}
                onClick={() => setLeadId(l.id)}
                className={`flex w-full justify-between rounded-control border px-3 py-2 text-left text-body ${leadId === l.id ? 'border-brand bg-pale' : 'border-line hover:bg-hover'}`}
              >
                <span>{l.name}</span>
                <span className="text-caption text-foreground-muted">{l.phone}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Drawer>
  )
}
