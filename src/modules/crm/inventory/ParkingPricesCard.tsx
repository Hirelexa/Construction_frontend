import { useState, type FormEvent } from 'react'
import { Button, Card, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { inr } from '@shared/utils/format'
import {
  createParkingPrice,
  deleteParkingPrice,
  loadStructure,
  updateParkingPrice,
  type ParkingPrice,
} from './extension'

const PRICE = /^\d+(\.\d{1,2})?$/
const CODE = /^B\d{1,2}(\+B\d{1,2}){0,3}$/

/** "B1+B2" as "B1 + B2" for people to read. */
const packageLabel = (code: string): string => code.replace(/\+/g, ' + ')

/** What the person typed ("b1 + b2") as the code the server keeps ("B1+B2"). */
const normalizeCode = (text: string): string => text.replace(/\s+/g, '').toUpperCase()

/**
 * The parking packages the project sells, one price each: a car on B1, a car on B2, two cars
 * (B1 + B2, B1 + B1, B2 + B2). The booking form offers these and takes the price from here.
 */
export default function ParkingPricesCard({
  projectId,
  canManage,
}: {
  projectId: string
  canManage: boolean
}) {
  const toast = useToast()
  const [rev, setRev] = useState(0)
  const [code, setCode] = useState('')
  const [price, setPrice] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<{ id: string; price: string } | null>(null)
  const list = useAsync(`parking-prices:${projectId}:${rev}`, async () => {
    const structure = await loadStructure(projectId)
    return structure.parking_prices ?? []
  })
  const options = list.data ?? []
  const refresh = () => setRev((r) => r + 1)

  async function run(action: () => Promise<unknown>, done: string) {
    setSaving(true)
    try {
      await action()
      toast(done)
      refresh()
      return true
    } catch (error) {
      toast(errorMessage(error))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const normalized = normalizeCode(code)
    if (!CODE.test(normalized)) {
      toast('Write the package as the level of each car, for example B1, B2 or B1+B2.')
      return
    }
    if (!PRICE.test(price.replace(/[,\s]/g, ''))) {
      toast('Enter the price as a number, for example 450000.')
      return
    }
    const ok = await run(
      () => createParkingPrice(projectId, normalized, price.replace(/[,\s]/g, '')),
      `${packageLabel(normalized)} added.`,
    )
    if (ok) {
      setCode('')
      setPrice('')
    }
  }

  async function savePrice(option: ParkingPrice) {
    if (!editing) return
    const value = editing.price.replace(/[,\s]/g, '')
    if (!PRICE.test(value)) {
      toast('Enter the price as a number, for example 450000.')
      return
    }
    if (await run(() => updateParkingPrice(projectId, option.id, value), 'Price updated.')) {
      setEditing(null)
    }
  }

  return (
    <Card>
      <h2 className="text-subheading text-foreground-ink">Parking prices</h2>
      <p className="mt-1 text-desc text-foreground-muted">
        One price for each parking package a flat can be sold with. The booking form offers these
        and fills in the price. Write a package as the level of each car: B1, B2, B1+B2, B1+B1 or
        B2+B2.
      </p>
      {!!list.error && <p className="mt-3 text-body text-danger">{errorMessage(list.error)}</p>}
      {list.data && options.length === 0 && (
        <p className="mt-3 text-body text-foreground-muted">
          No parking packages are priced yet. Bookings can still be made with an amount typed in.
        </p>
      )}
      {options.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-card border border-line">
          {options.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="w-28 font-semibold">{packageLabel(o.code)}</span>
              {editing?.id === o.id ? (
                <>
                  <div className="w-40">
                    <Input
                      aria-label={`Price for ${packageLabel(o.code)}`}
                      inputMode="decimal"
                      value={editing.price}
                      onChange={(e) => setEditing({ id: o.id, price: e.target.value })}
                    />
                  </div>
                  <Button variant="primary" disabled={saving} onClick={() => savePrice(o)}>
                    Save
                  </Button>
                  <Button disabled={saving} onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <>
                  <span className="w-40">{inr(Number(o.price))}</span>
                  <Button
                    disabled={!canManage || saving}
                    aria-label={`Edit ${packageLabel(o.code)}`}
                    onClick={() => setEditing({ id: o.id, price: o.price })}
                  >
                    Edit
                  </Button>
                  <Button
                    disabled={!canManage || saving}
                    aria-label={`Remove ${packageLabel(o.code)}`}
                    onClick={() =>
                      run(
                        () => deleteParkingPrice(projectId, o.id),
                        `${packageLabel(o.code)} removed.`,
                      )
                    }
                  >
                    Remove
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form onSubmit={add} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <FormField label="Package">
              <Input
                value={code}
                placeholder="B1+B2"
                maxLength={20}
                onChange={(e) => setCode(e.target.value)}
              />
            </FormField>
          </div>
          <div className="w-44">
            <FormField label="Price (₹)">
              <Input
                value={price}
                inputMode="decimal"
                placeholder="450000"
                onChange={(e) => setPrice(e.target.value)}
              />
            </FormField>
          </div>
          <Button type="submit" variant="primary" disabled={saving}>
            Add package
          </Button>
        </form>
      )}
    </Card>
  )
}
