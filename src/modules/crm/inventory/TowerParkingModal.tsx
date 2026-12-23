import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, FormField, Input, Modal, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { towerLabel } from '@shared/utils/format'
import type { ApiParkingLevel, ApiTower } from './api'
import BaysFromFlats from './BaysFromFlats'
import { setTowerParking } from './extension'

const MAX_LEVELS = 10
const MAX_BAYS = 500
const MAX_TOWER_BAYS = 2000
const WHOLE = /^\d+$/

/** The bays each level of this tower has now, B1 first (a level with none counts as 0). */
function currentBays(tower: ApiTower, summary: readonly ApiParkingLevel[]): number[] {
  const levels = tower.parking_levels ?? 0
  return Array.from({ length: levels }, (_, i) =>
    summary
      .filter((s) => s.tower_id === tower.id && s.level_code === `B${i + 1}`)
      .reduce((sum, s) => sum + s.total, 0),
  )
}

type Props = {
  /** The tower being set up, or null while the dialog is closed. */
  tower: ApiTower | null
  projectId: string
  summary: readonly ApiParkingLevel[]
  /** Whether the project already prices its parking packages. */
  hasPrices: boolean
  onClose: () => void
  onDone: () => void
}

/**
 * "Parking for Tower A": one row per basement level (B1, B2 ...) with its number of car bays. It
 * only ever adds, so a level that already has bays cannot be set below them.
 */
export default function TowerParkingModal(props: Props) {
  // Keyed on the tower so each opening starts from what that tower has now.
  return props.tower ? <Form key={props.tower.id} {...props} tower={props.tower} /> : null
}

function Form({
  tower,
  projectId,
  summary,
  hasPrices,
  onClose,
  onDone,
}: Props & { tower: ApiTower }) {
  const toast = useToast()
  const current = currentBays(tower, summary)
  const [rows, setRows] = useState<string[]>(() =>
    current.length > 0 ? current.map(String) : [''],
  )
  const [busy, setBusy] = useState(false)

  const parsed = rows.map((r) =>
    r.trim() === '' ? 0 : WHOLE.test(r.trim()) ? Number(r.trim()) : NaN,
  )
  const total = parsed.reduce((sum, n) => sum + (Number.isNaN(n) ? 0 : n), 0)
  const problem = (index: number): string | null => {
    const n = parsed[index]
    if (Number.isNaN(n) || n > MAX_BAYS) return `Enter a whole number from 0 to ${MAX_BAYS}.`
    if (n < (current[index] ?? 0))
      return `B${index + 1} already has ${current[index]} bays; bays are not removed here.`
    return null
  }
  const invalid = rows.some((_, i) => problem(i) !== null) || total > MAX_TOWER_BAYS
  const added = parsed.reduce(
    (sum, n, i) => sum + (Number.isNaN(n) ? 0 : Math.max(0, n - (current[i] ?? 0))),
    0,
  )
  const nothingToDo = added === 0 && rows.length <= current.length

  const setRow = (index: number, value: string) =>
    setRows((r) => r.map((v, i) => (i === index ? value.replace(/\D/g, '') : v)))

  async function save() {
    setBusy(true)
    try {
      const done = await setTowerParking(projectId, tower.id, parsed)
      toast(
        done.bays_added > 0
          ? `${done.bays_added} parking bays added to ${towerLabel(tower.name)}.` +
              (hasPrices ? '' : ' Next, set the parking prices on the Car parking tab.')
          : 'Parking is already set up that way.',
      )
      onDone()
      onClose()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Parking for ${towerLabel(tower.name)}`}
      subtitle="How many car bays each basement level has. Bays can be added later, not removed here."
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={busy || invalid || nothingToDo}
            onClick={() => void save()}
          >
            {busy ? 'Saving…' : 'Save parking'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <BaysFromFlats tower={tower} projectId={projectId} onDone={onDone} onClose={onClose} />
        <p className="text-eyebrow tracking-[0.09em] text-foreground-off uppercase">
          Or set each level by hand
        </p>
        {rows.map((value, index) => (
          <FormField
            key={index}
            label={`B${index + 1} car bays`}
            error={problem(index) ?? undefined}
          >
            <Input
              inputMode="numeric"
              value={value}
              placeholder="0"
              onChange={(e) => setRow(index, e.target.value)}
            />
          </FormField>
        ))}
        <div>
          <Button
            size="sm"
            disabled={rows.length >= MAX_LEVELS}
            onClick={() => setRows((r) => [...r, ''])}
          >
            <Plus size={13} className="mr-1" /> Add another level
          </Button>
        </div>
        <p className="text-desc text-foreground-muted">
          {total > MAX_TOWER_BAYS
            ? `A tower can have at most ${MAX_TOWER_BAYS.toLocaleString('en-IN')} bays.`
            : `${rows.length} ${rows.length === 1 ? 'level' : 'levels'} · ${total.toLocaleString('en-IN')} bays in all` +
              (added > 0 ? ` · ${added.toLocaleString('en-IN')} to add` : '')}
        </p>
      </div>
    </Modal>
  )
}
