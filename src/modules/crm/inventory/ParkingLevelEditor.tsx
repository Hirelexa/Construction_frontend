import { useState } from 'react'
import { Button, FormField, Input, Segmented, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import type { ApiArea, LevelLayout, Slot } from './api'
import { addLevelBays, removeBay, saveBayDetails, saveLevelLayout, setBaySale } from './extension'
import { bayLabel, parseLayout } from './levelGrid'

const VEHICLES = [
  { id: 'car', label: 'Car' },
  { id: 'bike', label: 'Bike' },
] as const
const SALE = [
  { id: 'free', label: 'Free' },
  { id: 'separate_sale', label: 'For separate sale' },
] as const
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/
const MAX_ADD = 200

type Props = {
  projectId: string
  area: ApiArea
  level: string
  /** The level's bays in bay-number order. */
  bays: readonly Slot[]
  saved: LevelLayout
  /** The two layout fields as typed, kept by the card so the grid redraws as they change. */
  perRow: string
  driveway: string
  onLayoutText: (perRow: string, driveway: string) => void
  /** The bay picked on the grid, if any. */
  picked: Slot | null
  onPick: (id: string | null) => void
  /** Called after anything was saved, to load the new state. */
  onChanged: () => void
}

/** What "Edit layout" shows above the grid: the rows, new bays, and the one bay picked. */
export default function ParkingLevelEditor(props: Props) {
  return (
    <div className="mb-3 flex flex-col gap-3 rounded-[10px] border border-line bg-canvas p-3">
      <LayoutRows {...props} />
      <AddBays {...props} />
      {props.picked ? (
        <BayEditor
          key={`${props.picked.id}-${props.picked.version}`}
          {...props}
          bay={props.picked}
          label={bayLabel(
            props.level,
            props.bays.findIndex((b) => b.id === props.picked?.id),
          )}
        />
      ) : (
        <p className="text-desc text-foreground-muted">
          Click a bay to change its type or size, offer it for sale, or remove it.
        </p>
      )}
    </div>
  )
}

function LayoutRows({
  projectId,
  area,
  level,
  saved,
  perRow,
  driveway,
  onLayoutText,
  onChanged,
}: Props) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const parsed = parseLayout(perRow, driveway)
  const unchanged =
    'layout' in parsed &&
    parsed.layout.bays_per_row === saved.bays_per_row &&
    parsed.layout.driveway_after === saved.driveway_after

  async function save() {
    if (!('layout' in parsed)) return
    setBusy(true)
    try {
      await saveLevelLayout(projectId, area.id, level, parsed.layout)
      toast(`${level} layout saved.`)
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Bays per row">
          <Input
            inputMode="numeric"
            className="w-[110px]"
            value={perRow}
            onChange={(e) => onLayoutText(e.target.value.replace(/\D/g, ''), driveway)}
          />
        </FormField>
        <FormField label="Driveway after every … rows (0 = none)">
          <Input
            inputMode="numeric"
            className="w-[110px]"
            value={driveway}
            onChange={(e) => onLayoutText(perRow, e.target.value.replace(/\D/g, ''))}
          />
        </FormField>
        <Button
          variant="primary"
          size="sm"
          disabled={busy || !('layout' in parsed) || unchanged}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : `Save ${level} layout`}
        </Button>
      </div>
      {'error' in parsed && <p className="mt-1 text-desc text-danger">{parsed.error}</p>}
    </div>
  )
}

function AddBays({ projectId, area, level, onChanged }: Props) {
  const toast = useToast()
  const [count, setCount] = useState('1')
  const [vehicle, setVehicle] = useState<'car' | 'bike'>('car')
  const [busy, setBusy] = useState(false)
  const n = /^\d+$/.test(count) ? Number(count) : 0
  const valid = n >= 1 && n <= MAX_ADD

  async function add() {
    setBusy(true)
    try {
      const done = await addLevelBays(projectId, area.id, level, {
        count: n,
        vehicle_type: vehicle,
      })
      toast(`${done.added} ${vehicle} ${done.added === 1 ? 'bay' : 'bays'} added to ${level}.`)
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3">
      <FormField label="Add bays">
        <Input
          inputMode="numeric"
          className="w-[110px]"
          value={count}
          onChange={(e) => setCount(e.target.value.replace(/\D/g, ''))}
        />
      </FormField>
      <Segmented label="New bays are" value={vehicle} onChange={setVehicle} options={VEHICLES} />
      <Button size="sm" disabled={busy || !valid} onClick={() => void add()}>
        {busy ? 'Adding…' : `Add to ${level}`}
      </Button>
      {!valid && count !== '' && (
        <span className="text-desc text-danger">Add 1 to {MAX_ADD} bays at a time.</span>
      )}
    </div>
  )
}

function BayEditor({
  projectId,
  bay,
  label,
  onPick,
  onChanged,
}: Props & { bay: Slot; label: string }) {
  const toast = useToast()
  const [vehicle, setVehicle] = useState(bay.vehicle)
  const [size, setSize] = useState(bay.size ?? '')
  const [sale, setSale] = useState<'free' | 'separate_sale'>(
    bay.status === 'separate_sale' ? 'separate_sale' : 'free',
  )
  const [price, setPrice] = useState(bay.price ?? '')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const held = bay.status === 'allotted'

  const detailsChanged = vehicle !== bay.vehicle || size.trim() !== (bay.size ?? '')
  const saleChanged =
    !held &&
    (sale !== (bay.status === 'separate_sale' ? 'separate_sale' : 'free') ||
      (sale === 'separate_sale' && price !== (bay.price ?? '')))
  const priceBad = !held && sale === 'separate_sale' && !AMOUNT.test(price.trim())

  async function run(work: () => Promise<string>) {
    setBusy(true)
    try {
      toast(await work())
      onChanged()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const save = () =>
    run(async () => {
      let version = bay.version
      if (detailsChanged) {
        const done = await saveBayDetails(projectId, bay.id, {
          version,
          vehicle_type: vehicle,
          size_label: size.trim() || null,
        })
        version = done.version
      }
      if (saleChanged) {
        await setBaySale(
          projectId,
          bay.id,
          sale === 'free'
            ? { version, status: 'free' }
            : { version, status: 'separate_sale', sale_price: price.trim() },
        )
      }
      return `${label} saved.`
    })

  const remove = () =>
    run(async () => {
      await removeBay(projectId, bay.id)
      onPick(null)
      return `${label} removed.`
    })

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="text-label font-semibold">
        {label} <span className="font-normal text-foreground-muted">· bay {bay.bay}</span>
      </div>
      {held ? (
        <p className="text-desc text-foreground-muted">
          Allotted to flat {bay.unitNumber ?? ''}. Free it first to change its type, offer it for
          sale or remove it; its size can still be set.
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <Segmented label="Bay is for" value={vehicle} onChange={setVehicle} options={VEHICLES} />
          <Segmented label="Bay is" value={sale} onChange={setSale} options={SALE} />
          {sale === 'separate_sale' && (
            <FormField label="Sale price (₹)">
              <Input
                inputMode="decimal"
                className="w-[130px]"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </FormField>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <FormField label="Size (for example 9 x 18 ft)">
          <Input
            className="w-[180px]"
            maxLength={30}
            value={size}
            onChange={(e) => setSize(e.target.value)}
          />
        </FormField>
        <Button
          variant="primary"
          size="sm"
          disabled={busy || priceBad || (!detailsChanged && !saleChanged)}
          onClick={() => void save()}
        >
          Save bay
        </Button>
        {bay.status === 'free' && (
          <Button size="sm" disabled={busy} onClick={() => (sure ? void remove() : setSure(true))}>
            {sure ? 'Click again to remove' : 'Remove bay'}
          </Button>
        )}
        <Button size="sm" disabled={busy} onClick={() => onPick(null)}>
          Close
        </Button>
      </div>
      {priceBad && (
        <p className="text-desc text-danger">Enter the sale price, like 150000 or 150000.50.</p>
      )}
    </div>
  )
}
