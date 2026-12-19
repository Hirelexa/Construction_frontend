import { useState, type FormEvent } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, Drawer, FormField, Input, Select, useToast } from '@shared/components'
import { addTower, changeTower, type Tower } from './managementApi'

const SYSTEMS = [
  ['rcc', 'RCC'],
  ['steel', 'Steel'],
  ['other', 'Other'],
] as const
const STATUSES = [
  ['draft', 'Draft'],
  ['approved', 'Approved'],
] as const

type Values = Record<string, string>

type Field = {
  key: string
  label: string
  kind: 'text' | 'whole' | 'decimal' | 'system' | 'status'
  max?: number
  /** Only when adding: the name and the number of floors belong to the structure. */
  addOnly?: boolean
  required?: boolean
}

const FIELDS: readonly Field[] = [
  { key: 'name', label: 'Tower name', kind: 'text', max: 40, addOnly: true, required: true },
  { key: 'floors', label: 'Floors', kind: 'whole', max: 200, addOnly: true, required: true },
  { key: 'phase', label: 'Phase', kind: 'text', max: 40 },
  { key: 'podium_levels', label: 'Podium levels', kind: 'whole', max: 20 },
  { key: 'commercial_floors', label: 'Commercial floors', kind: 'whole', max: 200 },
  { key: 'service_floors', label: 'Service floors', kind: 'whole', max: 50 },
  { key: 'refuge_floors', label: 'Refuge floors', kind: 'whole', max: 50 },
  { key: 'floor_height_m', label: 'Floor-to-floor height (m)', kind: 'decimal' },
  { key: 'building_height_m', label: 'Building height (m)', kind: 'decimal' },
  { key: 'structural_system', label: 'Structural system', kind: 'system' },
  { key: 'lift_configuration', label: 'Lift configuration', kind: 'text', max: 80 },
  { key: 'construction_sequence', label: 'Construction sequence', kind: 'whole', max: 100 },
  { key: 'design_status', label: 'Design status', kind: 'status' },
]

const COUNTS = ['podium_levels', 'commercial_floors', 'service_floors', 'refuge_floors']

const valuesOf = (tower: Tower | null): Values => {
  const values: Values = {}
  for (const f of FIELDS) {
    const saved = tower?.[f.key as keyof Tower]
    values[f.key] =
      saved === null || saved === undefined
        ? f.kind === 'status'
          ? 'draft'
          : COUNTS.includes(f.key)
            ? '0'
            : ''
        : String(saved)
  }
  return values
}

const label = (pairs: readonly (readonly [string, string])[], value: string) =>
  pairs.find(([v]) => v === value)?.[1] ?? ''

function problems(values: Values, adding: boolean): Values {
  const errors: Values = {}
  for (const f of FIELDS) {
    if (f.addOnly && !adding) continue
    const text = values[f.key].trim()
    if (!text) {
      if (f.required || COUNTS.includes(f.key)) {
        errors[f.key] = f.kind === 'text' ? `Enter ${f.label.toLowerCase()}.` : 'Enter a number.'
      }
      continue
    }
    if (f.kind === 'whole') {
      const n = Number(text)
      const low = f.key === 'floors' || f.key === 'construction_sequence' ? 1 : 0
      if (!/^\d+$/.test(text) || n < low || n > (f.max ?? 200)) {
        errors[f.key] = `Enter a whole number from ${low} to ${f.max}.`
      }
    } else if (f.kind === 'decimal') {
      if (!/^\d+(\.\d{1,2})?$/.test(text) || Number(text) <= 0) {
        errors[f.key] = 'Enter a number above 0, with up to two decimals.'
      }
    }
  }
  return errors
}

/** The special floors are among the floors of the building. */
function specialFloors(values: Values, floors: number): string {
  const sum = ['commercial_floors', 'service_floors', 'refuge_floors'].reduce(
    (total, key) => total + (Number(values[key]) || 0),
    0,
  )
  return sum > floors
    ? `The commercial, service and refuge floors (${sum}) cannot be more than the ${floors} floors.`
    : ''
}

/** What is sent: a new tower in full, a changed tower only what was changed. */
function bodyOf(values: Values, tower: Tower | null): Record<string, unknown> {
  const body: Record<string, unknown> = {}
  const before = valuesOf(tower)
  for (const f of FIELDS) {
    if (f.addOnly && tower) continue
    const text = values[f.key].trim()
    if (tower && text === before[f.key]) continue
    if (f.kind === 'whole') body[f.key] = text === '' ? null : Number(text)
    else body[f.key] = text === '' ? null : text
  }
  if (!tower) {
    // A new tower: nothing is "null" for the counts and the status.
    for (const key of [...COUNTS, 'design_status']) if (body[key] === null) delete body[key]
  }
  return body
}

type TowerDrawerProps = {
  projectId: string
  /** The tower being changed; null adds a new one. */
  tower: Tower | null
  onClose: () => void
  onSaved: () => void
}

/** The design of one building: phase, special floors, heights, structure, lifts and status. */
export default function TowerDrawer({ projectId, tower, onClose, onSaved }: TowerDrawerProps) {
  const toast = useToast()
  const adding = tower === null
  const [values, setValues] = useState<Values>(() => valuesOf(tower))
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const errors = submitted ? problems(values, adding) : {}
  const floors = adding ? Number(values.floors) : (tower?.floors ?? 0)
  const set = (key: string, value: string) => setValues((v) => ({ ...v, [key]: value }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    setProblem('')
    if (Object.keys(problems(values, adding)).length > 0) return
    const tooMany = Number.isFinite(floors) ? specialFloors(values, floors) : ''
    if (tooMany) {
      setProblem(tooMany)
      return
    }
    const body = bodyOf(values, tower)
    if (!adding && Object.keys(body).length === 0) {
      setProblem('You have not changed anything.')
      return
    }
    setBusy(true)
    try {
      if (tower) await changeTower(projectId, tower.id, body)
      else await addTower(projectId, body)
      toast(adding ? 'Tower added' : 'Tower saved')
      onSaved()
      onClose()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const control = (f: Field) => {
    const value = values[f.key]
    if (f.kind === 'system' || f.kind === 'status') {
      const pairs = f.kind === 'system' ? SYSTEMS : STATUSES
      return (
        <Select
          options={pairs.map(([, l]) => l)}
          placeholder={f.kind === 'system' ? 'None' : undefined}
          value={label(pairs, value)}
          onChange={(e) => set(f.key, pairs.find(([, l]) => l === e.target.value)?.[0] ?? '')}
        />
      )
    }
    return (
      <Input
        inputMode={f.kind === 'text' ? undefined : 'decimal'}
        maxLength={f.kind === 'text' ? f.max : undefined}
        value={value}
        onChange={(e) => set(f.key, e.target.value)}
      />
    )
  }

  return (
    <Drawer
      open
      title={adding ? 'Add tower' : `Edit ${tower.name}`}
      subtitle={adding ? undefined : `${tower.floors} floors · ${tower.parking_levels} basements`}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full items-center gap-2">
          <span className="flex-1" />
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="tower-form" variant="primary" disabled={busy}>
            {busy ? 'Saving…' : adding ? 'Save tower' : 'Save changes'}
          </Button>
        </div>
      }
    >
      <form id="tower-form" noValidate onSubmit={save} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {FIELDS.filter((f) => adding || !f.addOnly).map((f) => (
            <FormField key={f.key} label={f.label} required={f.required} error={errors[f.key]}>
              {control(f)}
            </FormField>
          ))}
        </div>
        {!adding && (
          <p className="text-caption text-foreground-muted">
            The name, the floors and the basements belong to the structure: change the floors in
            Structure &amp; flats and the basements in Parking.
          </p>
        )}
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </form>
    </Drawer>
  )
}
