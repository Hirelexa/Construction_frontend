import { useRef, useState } from 'react'
import { Button, FormField, Input, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { OptionSelect } from '../owners/controls'
import {
  createParkingArea,
  createParkingSlot,
  importParking,
  loadStructure,
  type ImportReport,
} from './extension'

/**
 * Setting up the parking of a project: a parking area, the bays in it, and a bulk import of bays.
 * These live in Project management > Area & Building Configuration; the Inventory pages only
 * show the bays and allot them.
 */

export function ImportModal({
  open,
  projectId,
  onClose,
  onDone,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)

  const check = async (chosen: File) => {
    setFile(chosen)
    setReport(null)
    setBusy(true)
    try {
      setReport(await importParking(projectId, chosen, true))
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  const run = async () => {
    if (!file) return
    setBusy(true)
    try {
      const done = await importParking(projectId, file, false)
      toast(`${done.created} bays added, ${done.updated} updated.`)
      setFile(null)
      setReport(null)
      onDone()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Bulk import parking"
      subtitle="Choose a CSV of bays. Every row is checked first; nothing is written until you import."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !report?.ok} onClick={() => void run()}>
            {busy ? 'Working…' : 'Import'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          aria-label="Parking CSV file"
          onChange={(e) => e.target.files?.[0] && void check(e.target.files[0])}
        />
        {report && (
          <div className="rounded-card border border-line px-3 py-3 text-body">
            <p>
              {report.created} to add, {report.updated} to update, {report.unchanged} unchanged.
            </p>
            {report.errors.length > 0 && (
              <ul role="alert" className="mt-2 list-disc pl-5 text-danger">
                {report.errors.slice(0, 8).map((e) => (
                  <li key={`${e.row}-${e.message}`}>
                    Row {e.row}: {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}

export function AddAreaModal({
  open,
  projectId,
  onClose,
  onDone,
}: {
  open: boolean
  projectId: string
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [sortOrder, setSortOrder] = useState('0')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const clean = name.trim()
    if (!clean) {
      toast('Enter a parking area name (e.g. Basement 1).')
      return
    }
    setBusy(true)
    try {
      await createParkingArea(projectId, {
        name: clean,
        sort_order: Number(sortOrder) || 0,
      })
      toast(`Parking area "${clean}" created.`)
      setName('')
      setSortOrder('0')
      onDone()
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
      title="Add parking area"
      subtitle="Create a basement, stilt, or open parking zone before adding bays."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void save()}>
            {busy ? 'Creating…' : 'Create area'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Area name">
          <Input
            placeholder="e.g. Basement 1"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Sort order">
          <Input
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}

export function AddBayModal({
  open,
  projectId,
  rev,
  onClose,
  onDone,
}: {
  open: boolean
  projectId: string
  rev: number
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const structure = useAsync(
    open ? `parking-areas:${projectId}:${rev}` : 'parking-areas:closed',
    () => (open ? loadStructure(projectId) : Promise.resolve(null)),
  )
  const areas = structure.data?.parking_areas ?? []
  const [areaId, setAreaId] = useState('')
  const [startBay, setStartBay] = useState('1')
  const [count, setCount] = useState('1')
  const [vehicleType, setVehicleType] = useState<'car' | 'bike'>('car')
  const [floor, setFloor] = useState('')
  const [status, setStatus] = useState<'free' | 'separate_sale'>('free')
  const [salePrice, setSalePrice] = useState('')
  const [busy, setBusy] = useState(false)

  const activeAreaId = areas.some((a) => a.id === areaId) ? areaId : (areas[0]?.id ?? '')

  const save = async () => {
    if (!activeAreaId) {
      toast('Create a parking area first.')
      return
    }
    const start = Number(startBay)
    const total = Number(count)
    if (!Number.isInteger(start) || start < 1) {
      toast('Starting bay number must be 1 or greater.')
      return
    }
    if (!Number.isInteger(total) || total < 1 || total > 50) {
      toast('Number of bays must be between 1 and 50.')
      return
    }
    if (status === 'separate_sale' && (!salePrice.trim() || Number(salePrice) <= 0)) {
      toast('Enter a valid sale price for separate-sale bays.')
      return
    }
    const parsedFloor = floor.trim() === '' ? null : Number(floor)
    if (parsedFloor !== null && (!Number.isInteger(parsedFloor) || parsedFloor < 0)) {
      toast('Floor must be a whole number (0 or greater).')
      return
    }
    setBusy(true)
    try {
      for (let i = 0; i < total; i += 1) {
        await createParkingSlot(projectId, {
          area_id: activeAreaId,
          bay_number: start + i,
          vehicle_type: vehicleType,
          floor: parsedFloor,
          status,
          sale_price: status === 'separate_sale' ? salePrice.trim() : null,
        })
      }
      toast(
        total === 1
          ? `Bay ${start} added.`
          : `${total} bays (${start}–${start + total - 1}) added.`,
      )
      onDone()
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
      title="Add parking bay"
      subtitle="Add one or more consecutive parking bays to an existing area."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy || !activeAreaId} onClick={() => void save()}>
            {busy ? 'Adding…' : 'Add bay'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Parking area">
          {areas.length === 0 ? (
            <p className="text-caption text-danger">
              No parking areas yet. Click &ldquo;Add area&rdquo; first.
            </p>
          ) : (
            <OptionSelect
              label="Parking area"
              value={activeAreaId}
              onChange={setAreaId}
              options={areas.map((a) => ({ id: a.id, label: a.name }))}
            />
          )}
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Starting bay number">
            <Input
              type="number"
              min={1}
              value={startBay}
              onChange={(e) => setStartBay(e.target.value)}
            />
          </FormField>
          <FormField label="Number of bays (1–50)">
            <Input
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
          </FormField>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Vehicle type">
            <OptionSelect
              label="Vehicle type"
              value={vehicleType}
              onChange={(v) => setVehicleType(v as 'car' | 'bike')}
              options={[
                { id: 'car', label: 'Car' },
                { id: 'bike', label: 'Bike' },
              ]}
            />
          </FormField>
          <FormField label="Floor (optional)">
            <Input
              type="number"
              min={0}
              placeholder="e.g. 0"
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Status">
          <OptionSelect
            label="Status"
            value={status}
            onChange={(v) => setStatus(v as 'free' | 'separate_sale')}
            options={[
              { id: 'free', label: 'Free (for allotment)' },
              { id: 'separate_sale', label: 'For separate sale' },
            ]}
          />
        </FormField>
        {status === 'separate_sale' && (
          <FormField label="Sale price (₹)">
            <Input
              type="number"
              min={1}
              placeholder="e.g. 500000"
              value={salePrice}
              onChange={(e) => setSalePrice(e.target.value)}
            />
          </FormField>
        )}
      </div>
    </Modal>
  )
}
