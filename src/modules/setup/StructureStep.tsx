import { useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { Button, Card, Input } from '@shared/components'
import { cn } from '@shared/utils/cn'
import {
  LIMITS,
  createUnitType,
  generateStructure,
  getStructure,
  type SetupTower,
  type UnitType,
} from './setupApi'
import {
  emptyRow,
  explainGenerateError,
  formProblem,
  plural,
  previewRow,
  suggestName,
  totalFlats,
  validateRows,
  toPayload,
  wholeNumber,
  type RowErrors,
  type RowField,
  type TowerRow,
} from './structureForm'
import { towerLabel } from '@shared/utils/format'

type StructureStepProps = {
  projectId: string
  /** Called once after the towers and flats were created. */
  onDone?: () => void
}

const selectClass =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink outline-none focus:border-brand disabled:opacity-50'

/** Words for what the server said when adding a flat type failed. */
function explainTypeError(error: unknown): string {
  if (error instanceof ApiError && error.status === 403)
    return 'You do not have permission to add flat types.'
  if (error instanceof ApiError && error.status === 409)
    return 'A flat type with this name already exists.'
  return errorMessage(error)
}

/**
 * The "Towers and flats" setup step: pick or add the flat types, say how many towers, floors and
 * flats per floor there are, and create every flat in one go. Needs `inventory:manage` to create;
 * without it the screen only shows what exists.
 */
export default function StructureStep({ projectId, onDone }: StructureStepProps) {
  const canManage = useCan('inventory:manage')
  const [rev, setRev] = useState(0)
  const [added, setAdded] = useState<UnitType[]>([])
  const structure = useAsync(`structure:${projectId}:${rev}`, () => getStructure(projectId))

  if (!structure.data) {
    return structure.error ? (
      <div role="alert" className="flex flex-col items-start gap-3">
        <p className="text-body text-danger">{errorMessage(structure.error)}</p>
        <Button onClick={() => setRev((r) => r + 1)}>Try again</Button>
      </div>
    ) : (
      <p role="status" className="text-body text-foreground-muted">
        Loading towers and flat types…
      </p>
    )
  }

  const { towers } = structure.data
  const known = new Set(structure.data.unitTypes.map((t) => t.id))
  const types = [...structure.data.unitTypes, ...added.filter((t) => !known.has(t.id))]

  return (
    <div className="flex flex-col gap-5">
      <ExistingTowers towers={towers} />
      <FlatTypes
        projectId={projectId}
        types={types}
        canManage={canManage}
        onAdded={(type) => setAdded((list) => [...list, type])}
      />
      {canManage ? (
        <TowerForm
          projectId={projectId}
          existing={towers}
          types={types}
          onCreated={() => {
            setRev((r) => r + 1)
            onDone?.()
          }}
        />
      ) : (
        <p role="note" className="rounded-card border border-line bg-surface p-card text-body">
          You can see the towers and flat types here, but only people who manage inventory can
          create them. Ask your Administrator to add them, or to give you access.
        </p>
      )}
    </div>
  )
}

function ExistingTowers({ towers }: { towers: readonly SetupTower[] }) {
  if (towers.length === 0) return null
  return (
    <Card>
      <h3 className="text-subheading text-foreground-ink">
        This project already has {plural(towers.length, 'tower')}
      </h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {towers.map((t) => (
          <li
            key={t.id}
            className="rounded-full border border-line bg-surface px-[10px] py-[2px] text-caption text-foreground-body"
          >
            {towerLabel(t.name)} · {plural(t.floors, 'floor')}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-desc text-foreground-muted">
        You can add more towers below. Their names must be different from the ones above. To change
        a flat that already exists, open it in{' '}
        <Link to="/crm/inventory" className="text-brand underline">
          Inventory
        </Link>
        .
      </p>
    </Card>
  )
}

type FlatTypesProps = {
  projectId: string
  types: readonly UnitType[]
  canManage: boolean
  onAdded: (type: UnitType) => void
}

function FlatTypes({ projectId, types, canManage, onAdded }: FlatTypesProps) {
  const [name, setName] = useState('')
  const [bedrooms, setBedrooms] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const add = async (event: FormEvent) => {
    event.preventDefault()
    const clean = name.trim()
    const beds = bedrooms.trim() === '' ? null : wholeNumber(bedrooms)
    if (!clean)
      return setMessage({ ok: false, text: 'Give the flat type a name, for example 2 BHK.' })
    if (clean.length > 60) return setMessage({ ok: false, text: 'Use at most 60 characters.' })
    if (beds !== null && beds > 20) return setMessage({ ok: false, text: 'Bedrooms: use 0 to 20.' })
    if (bedrooms.trim() !== '' && beds === null)
      return setMessage({ ok: false, text: 'Bedrooms: enter a whole number, or leave it empty.' })
    setBusy(true)
    setMessage(null)
    try {
      const created = await createUnitType(projectId, { name: clean, bedrooms: beds })
      onAdded(created)
      setName('')
      setBedrooms('')
      setMessage({ ok: true, text: `Added flat type ${created.name}.` })
    } catch (error) {
      setMessage({ ok: false, text: explainTypeError(error) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h3 className="text-subheading text-foreground-ink">Flat types</h3>
      <p className="mt-1 text-desc text-foreground-muted">
        A flat type is a kind of flat you sell, such as 2 BHK. Every tower says which type its flats
        are.
      </p>
      {types.length > 0 ? (
        <ul aria-label="Flat types" className="mt-3 flex flex-wrap gap-2">
          {types.map((t) => (
            <li
              key={t.id}
              className="rounded-full border border-line bg-surface px-[10px] py-[2px] text-caption text-foreground-body"
            >
              {t.name}
              {t.bedrooms !== null && ` · ${plural(t.bedrooms, 'bedroom')}`}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-body text-foreground-muted">No flat types yet.</p>
      )}
      {canManage && (
        <form onSubmit={(e) => void add(e)} className="mt-3 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="new-type-name" className="text-label text-foreground-muted">
              Flat type name
            </label>
            <Input
              id="new-type-name"
              value={name}
              placeholder="2 BHK"
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="new-type-beds" className="text-label text-foreground-muted">
              Bedrooms (optional)
            </label>
            <Input
              id="new-type-beds"
              inputMode="numeric"
              value={bedrooms}
              className="w-[140px]"
              onChange={(e) => setBedrooms(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? 'Adding…' : 'Add flat type'}
          </Button>
        </form>
      )}
      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={cn('mt-2 text-caption', message.ok ? 'text-success' : 'text-danger')}
        >
          {message.text}
        </p>
      )}
    </Card>
  )
}

type TowerFormProps = {
  projectId: string
  existing: readonly SetupTower[]
  types: readonly UnitType[]
  onCreated: () => void
}

function TowerForm({ projectId, existing, types, onCreated }: TowerFormProps) {
  const existingNames = existing.map((t) => t.name)
  const [rows, setRows] = useState<TowerRow[]>(() => [emptyRow(suggestName(existingNames))])
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // With a single flat type there is nothing to choose, so a row that has none yet uses it.
  const view = rows.map((r) =>
    r.unitTypeId === '' && types.length === 1 ? { ...r, unitTypeId: types[0].id } : r,
  )
  const errors = validateRows(
    view,
    existingNames,
    types.map((t) => t.id),
  )
  const problem = formProblem(view)
  const total = totalFlats(view)

  const edit = (key: string, patch: Partial<TowerRow>) => {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))
    setSuccess(null)
  }
  const addRow = () => {
    setRows((list) => [
      ...list,
      emptyRow(suggestName([...existingNames, ...list.map((r) => r.name)])),
    ])
    setSuccess(null)
  }
  const removeRow = (key: string) => {
    setRows((list) => list.filter((r) => r.key !== key))
    setSuccess(null)
  }

  const submit = async () => {
    setShowErrors(true)
    setServerError(null)
    if (problem || Object.keys(errors).length > 0) return
    setBusy(true)
    try {
      const result = await generateStructure(projectId, toPayload(view))
      setSuccess(`Created ${plural(result.towers, 'tower')} and ${plural(result.flats, 'flat')}`)
      setShowErrors(false)
      setRows([emptyRow(suggestName([...existingNames, ...view.map((r) => r.name)]))])
      onCreated()
    } catch (error) {
      setServerError(explainGenerateError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <h3 className="text-subheading text-foreground-ink">Towers</h3>
      <p className="mt-1 text-desc text-foreground-muted">
        Tell us about each tower and we create every flat for you. Flat numbers look like A-0101:
        the tower, the floor, then the flat on that floor. All new flats start as not released, so
        nobody can book them until you open them for sale.
      </p>
      {types.length === 0 && (
        <p role="note" className="mt-3 text-body text-warning">
          Add at least one flat type above before creating towers.
        </p>
      )}
      <div className="mt-3 flex flex-col gap-3">
        {view.map((row, index) => (
          <TowerRowEditor
            key={row.key}
            row={row}
            index={index}
            types={types}
            errors={showErrors ? (errors[row.key] ?? {}) : {}}
            canRemove={view.length > 1}
            onChange={(patch) => edit(row.key, patch)}
            onRemove={() => removeRow(row.key)}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button onClick={addRow} disabled={view.length >= LIMITS.towers}>
          Add another tower
        </Button>
        <p className="text-body font-medium text-foreground-ink">
          {total > 0
            ? `${plural(total, 'flat')} in ${plural(view.length, 'tower')}`
            : `${plural(view.length, 'tower')}, fill in the floors to see the flat count`}
        </p>
      </div>
      {problem && (showErrors || total > LIMITS.flats) && (
        <p role="alert" className="mt-2 text-caption text-danger">
          {problem}
        </p>
      )}
      {serverError && (
        <p role="alert" className="mt-2 text-body text-danger">
          {serverError}
        </p>
      )}
      {success && (
        <p role="status" className="mt-2 text-body font-medium text-success">
          {success}
        </p>
      )}
      <div className="mt-3">
        <Button variant="primary" disabled={busy} onClick={() => void submit()}>
          {busy ? 'Creating…' : 'Create towers and flats'}
        </Button>
      </div>
    </Card>
  )
}

type RowEditorProps = {
  row: TowerRow
  index: number
  types: readonly UnitType[]
  errors: RowErrors
  canRemove: boolean
  onChange: (patch: Partial<TowerRow>) => void
  onRemove: () => void
}

function TowerRowEditor({
  row,
  index,
  types,
  errors,
  canRemove,
  onChange,
  onRemove,
}: RowEditorProps) {
  const preview = previewRow(row)
  const floors = wholeNumber(row.floors)
  const per = wholeNumber(row.flatsPerFloor)

  const field = (
    id: RowField,
    label: string,
    control: (props: Record<string, unknown>) => ReactNode,
  ) => {
    const fieldId = `${row.key}-${id}`
    const error = errors[id]
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="text-label text-foreground-muted">
          {label}
        </label>
        {control({
          id: fieldId,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? `${fieldId}-error` : undefined,
        })}
        {error && (
          <span id={`${fieldId}-error`} className="text-caption text-danger">
            {error}
          </span>
        )}
      </div>
    )
  }

  const text = (id: RowField, label: string, value: string, extra: Record<string, unknown> = {}) =>
    field(id, label, (props) => (
      <Input
        {...props}
        value={value}
        onChange={(e) => onChange({ [id]: e.target.value })}
        {...extra}
      />
    ))

  return (
    <div
      role="group"
      aria-label={`Tower ${index + 1}`}
      className="rounded-card border border-line p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-body font-medium text-foreground-ink">Tower {index + 1}</h4>
        {canRemove && (
          <Button size="md" onClick={onRemove} aria-label={`Remove tower ${index + 1}`}>
            Remove
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {text('name', 'Tower name', row.name, { maxLength: LIMITS.nameLength, placeholder: 'A' })}
        {text('floors', 'Floors', row.floors, { inputMode: 'numeric' })}
        {text('flatsPerFloor', 'Flats per floor', row.flatsPerFloor, { inputMode: 'numeric' })}
        {field('unitTypeId', 'Flat type', (props) => (
          <select
            {...props}
            className={selectClass}
            value={row.unitTypeId}
            disabled={types.length === 0}
            onChange={(e) => onChange({ unitTypeId: e.target.value })}
          >
            <option value="">{types.length === 0 ? 'Add a flat type first' : 'Choose…'}</option>
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        ))}
        {text('carpet', 'Carpet area (sq ft)', row.carpet, { inputMode: 'decimal' })}
        {text('saleable', 'Saleable area (sq ft)', row.saleable, { inputMode: 'decimal' })}
        {text('rate', 'Rate per sq ft (₹)', row.rate, { inputMode: 'decimal' })}
      </div>
      <p className="mt-2 text-desc text-foreground-muted">
        {preview && floors !== null && per !== null
          ? `${towerLabel(row.name)}: ${plural(floors, 'floor')} × ${plural(per, 'flat')} = ${plural(preview.flats, 'flat')}, first flat ${preview.first}, last ${preview.last}`
          : 'Fill in the name, floors and flats per floor to see the flats.'}
      </p>
    </div>
  )
}
