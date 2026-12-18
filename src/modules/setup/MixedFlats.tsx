import { Button, Input } from '@shared/components'
import { LIMITS, type UnitType } from './setupApi'
import {
  newRowKey,
  usedTypeIds,
  wholeNumber,
  type GroupRow,
  type RowErrors,
  type SpecRow,
  type TowerRow,
} from './structureForm'

const selectClass =
  'h-[34px] w-full rounded-control border border-line-input bg-surface px-[10px] text-input text-foreground-ink outline-none focus:border-brand'

type Props = {
  row: TowerRow
  types: readonly UnitType[]
  errors: RowErrors
  onChange: (patch: Partial<TowerRow>) => void
}

const EMPTY_SPEC: SpecRow = { carpet: '', saleable: '', rate: '' }

/**
 * A tower that mixes flat types: the floors are cut into groups, each group says which flat is at
 * position 1, 2, 3 ... on every floor in it, and each flat type used gets its own areas and rate.
 */
export default function MixedFlats({ row, types, errors, onChange }: Props) {
  const typeName = (id: string) => types.find((t) => t.id === id)?.name ?? 'flat'
  const floors = wholeNumber(row.floors)

  const setGroup = (key: string, patch: Partial<GroupRow>) =>
    onChange({ groups: row.groups.map((g) => (g.key === key ? { ...g, ...patch } : g)) })
  const setFlat = (group: GroupRow, index: number, typeId: string) =>
    setGroup(group.key, { flats: group.flats.map((t, i) => (i === index ? typeId : t)) })
  const addGroup = () => {
    const last = row.groups.reduce((top, g) => Math.max(top, wholeNumber(g.to) ?? 0), 0)
    const from = last + 1
    const previous = row.groups[row.groups.length - 1]
    onChange({
      groups: [
        ...row.groups,
        {
          key: newRowKey(),
          from: String(from),
          to: floors !== null && floors >= from ? String(floors) : String(from),
          flats: previous ? [...previous.flats] : ['', ''],
        },
      ],
    })
  }
  const setSpec = (typeId: string, patch: Partial<SpecRow>) =>
    onChange({
      specs: { ...row.specs, [typeId]: { ...EMPTY_SPEC, ...row.specs[typeId], ...patch } },
    })

  const used = usedTypeIds(row)

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div>
        <h5 className="text-label font-medium text-foreground-ink">
          Which flat is on which floors
        </h5>
        <p className="text-desc text-foreground-muted">
          Cut the floors into groups. For each group, choose the flat type at position 1, 2, 3 … on
          every floor of it.
        </p>
      </div>
      {row.groups.map((g, index) => (
        <div
          key={g.key}
          role="group"
          aria-label={`Floor group ${index + 1}`}
          className="rounded-control border border-line bg-canvas p-3"
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-label text-foreground-muted">
              Floors from
              <Input
                aria-label={`Group ${index + 1} first floor`}
                inputMode="numeric"
                className="w-[90px]"
                value={g.from}
                onChange={(e) => setGroup(g.key, { from: e.target.value })}
              />
            </label>
            <label className="flex flex-col gap-1 text-label text-foreground-muted">
              to
              <Input
                aria-label={`Group ${index + 1} last floor`}
                inputMode="numeric"
                className="w-[90px]"
                value={g.to}
                onChange={(e) => setGroup(g.key, { to: e.target.value })}
              />
            </label>
            {row.groups.length > 1 && (
              <Button
                size="sm"
                aria-label={`Remove floor group ${index + 1}`}
                onClick={() => onChange({ groups: row.groups.filter((x) => x.key !== g.key) })}
              >
                Remove floors
              </Button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            {g.flats.map((typeId, i) => (
              <label key={i} className="flex flex-col gap-1 text-label text-foreground-muted">
                {`Group ${index + 1} flat ${i + 1}`}
                <select
                  className={`${selectClass} w-[130px]`}
                  value={typeId}
                  onChange={(e) => setFlat(g, i, e.target.value)}
                >
                  <option value="">Choose…</option>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <Button
              size="sm"
              disabled={g.flats.length >= LIMITS.flatsPerFloor}
              aria-label={`Add a flat to group ${index + 1}`}
              onClick={() => setGroup(g.key, { flats: [...g.flats, g.flats.at(-1) ?? ''] })}
            >
              + Flat
            </Button>
            <Button
              size="sm"
              disabled={g.flats.length <= 1}
              aria-label={`Remove the last flat of group ${index + 1}`}
              onClick={() => setGroup(g.key, { flats: g.flats.slice(0, -1) })}
            >
              − Flat
            </Button>
          </div>
        </div>
      ))}
      <div>
        <Button size="sm" onClick={addGroup}>
          Add more floors
        </Button>
      </div>
      {errors.groups && (
        <p role="alert" className="text-caption text-danger">
          {errors.groups}
        </p>
      )}
      {used.length > 0 && (
        <div className="flex flex-col gap-2">
          <h5 className="text-label font-medium text-foreground-ink">
            Areas and rate of each flat type
          </h5>
          {used.map((id) => {
            const spec = row.specs[id] ?? EMPTY_SPEC
            const field = (name: keyof SpecRow, label: string) => {
              const error = errors[`spec:${id}:${name}`]
              return (
                <label className="flex flex-col gap-1 text-label text-foreground-muted">
                  {`${typeName(id)} ${label}`}
                  <Input
                    inputMode="decimal"
                    className="w-[150px]"
                    aria-invalid={error ? true : undefined}
                    value={spec[name]}
                    onChange={(e) => setSpec(id, { [name]: e.target.value })}
                  />
                  {error && <span className="text-caption text-danger">{error}</span>}
                </label>
              )
            }
            return (
              <div key={id} className="flex flex-wrap items-start gap-3">
                {field('carpet', 'carpet area (sq ft)')}
                {field('saleable', 'saleable area (sq ft)')}
                {field('rate', 'rate per sq ft (₹)')}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
