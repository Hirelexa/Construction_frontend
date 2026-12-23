import { useEffect, useState } from 'react'
import { Button, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { towerLabel } from '@shared/utils/format'
import type { ApiTower } from './api'
import { setTowerBaysFromFlats, type BaysPlan } from './extension'

const WHOLE = /^\d+$/
const MONEY = /^\d+(\.\d{1,2})?$/

type Props = {
  tower: ApiTower
  projectId: string
  onDone: () => void
  onClose: () => void
}

/**
 * "Create from the flats": one bay for every flat, plus a share more for sale to people with more
 * vehicles. The server counts the flats and works out what is missing, so the preview shown here is
 * exactly what Create adds; asking twice never doubles the bays.
 */
export default function BaysFromFlats({ tower, projectId, onDone, onClose }: Props) {
  const toast = useToast()
  const [perFlat, setPerFlat] = useState('1')
  const [extra, setExtra] = useState('50')
  const [levels, setLevels] = useState(String(Math.max(tower.parking_levels ?? 0, 1)))
  const [price, setPrice] = useState('')
  const [plan, setPlan] = useState<BaysPlan | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const wholeIn = (v: string, lo: number, hi: number) =>
    WHOLE.test(v.trim()) && Number(v) >= lo && Number(v) <= hi
  const priceOk = price.trim() === '' || MONEY.test(price.trim())
  const valid =
    wholeIn(perFlat, 1, 4) && wholeIn(extra, 0, 200) && wholeIn(levels, 1, 10) && priceOk
  const body = (preview: boolean) => ({
    bays_per_flat: Number(perFlat),
    extra_percent: Number(extra),
    levels: Number(levels),
    ...(price.trim() ? { extra_price: price.trim() } : {}),
    preview,
  })

  // The preview follows the inputs, so what the button will do is always on screen.
  useEffect(() => {
    if (!valid) return
    let current = true
    const timer = setTimeout(() => {
      setTowerBaysFromFlats(projectId, tower.id, body(true))
        .then((p) => {
          if (!current) return
          setPlan(p)
          setProblem(null)
        })
        .catch((error: unknown) => {
          if (!current) return
          setPlan(null)
          setProblem(errorMessage(error))
        })
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, tower.id, perFlat, extra, levels, price, valid])

  async function create() {
    setBusy(true)
    try {
      const done = await setTowerBaysFromFlats(projectId, tower.id, body(false))
      toast(
        `${done.included_added + done.extra_added} bays added to ${towerLabel(tower.name)}` +
          ` (${done.included_added} with the flats, ${done.extra_added} for sale).`,
      )
      onDone()
      onClose()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const toAdd = plan ? plan.included_added + plan.extra_added : 0
  return (
    <section
      aria-label="Create bays from the flats"
      className="flex flex-col gap-3 rounded-card border border-line bg-pale p-3"
    >
      <div>
        <p className="text-nav font-semibold text-foreground-ink">Create from the flats</p>
        <p className="text-desc text-foreground-muted">
          One bay for each flat, and some more for sale to people with extra vehicles.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Bays with each flat">
          <Input inputMode="numeric" value={perFlat} onChange={(e) => setPerFlat(e.target.value)} />
        </FormField>
        <FormField label="Extra bays for sale (%)">
          <Input inputMode="numeric" value={extra} onChange={(e) => setExtra(e.target.value)} />
        </FormField>
        <FormField label="Basement levels">
          <Input inputMode="numeric" value={levels} onChange={(e) => setLevels(e.target.value)} />
        </FormField>
        <FormField
          label="Price of each extra bay (₹)"
          error={priceOk ? undefined : 'Enter an amount like 150000 or 150000.50.'}
        >
          <Input
            inputMode="decimal"
            value={price}
            placeholder="Set later"
            onChange={(e) => setPrice(e.target.value)}
          />
        </FormField>
      </div>
      {!valid && (
        <p className="text-desc text-danger">
          Bays per flat 1 to 4, extra 0 to 200 %, levels 1 to 10.
        </p>
      )}
      {valid && problem && <p className="text-desc text-danger">{problem}</p>}
      {valid && plan && (
        <div className="text-desc text-foreground-muted" aria-live="polite">
          <p>
            {tower.name && `${towerLabel(tower.name)} has `}
            {plan.flats.toLocaleString('en-IN')} flats, so it needs{' '}
            {plan.included_wanted.toLocaleString('en-IN')} bays with the flats and{' '}
            {plan.extra_wanted.toLocaleString('en-IN')} for sale.
          </p>
          <p>
            {toAdd > 0
              ? `Will add ${plan.included_added} with the flats and ${plan.extra_added} for sale, over ${plan.levels} ${plan.levels === 1 ? 'level' : 'levels'}.`
              : 'The tower already has this many; nothing to add.'}
          </p>
          {plan.unpriced_levels.length > 0 && (
            <p className="text-warning">
              No price is listed for {plan.unpriced_levels.join(', ')}; the first bay there is
              charged nothing until you set it on the Car parking tab.
            </p>
          )}
        </div>
      )}
      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={busy || !valid || !plan || toAdd === 0}
          onClick={() => void create()}
        >
          {busy ? 'Creating…' : toAdd > 0 ? `Create ${toAdd} bays` : 'Create bays'}
        </Button>
      </div>
    </section>
  )
}
