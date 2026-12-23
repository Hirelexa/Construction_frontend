import { useAsync } from '@shared/api/useAsync'
import { cn } from '@shared/utils/cn'
import { inr } from '@shared/utils/format'
import { loadUnitBays, type UnitBay } from '../inventory/extension'
import { baysTotal } from './bays'

type Props = {
  projectId: string
  unitId: string
  /** The ids of the bays chosen so far. */
  value: readonly string[]
  onChange: (ids: string[], total: string) => void
}

/**
 * "Choose a bay": the buyer picks the exact bays in the flat's own tower. A bay that comes with
 * the flat is charged the project's common price for its level; a bay offered for sale is charged
 * its own price. Hidden when the tower has no bays to choose from.
 */
export default function BayPicker({ projectId, unitId, value, onChange }: Props) {
  const found = useAsync(`unit-bays:${projectId}:${unitId}`, () =>
    projectId && unitId ? loadUnitBays(projectId, unitId) : Promise.resolve([] as UnitBay[]),
  )
  const bays = found.data ?? []
  if (bays.length === 0) return null

  const toggle = (id: string) => {
    const next = value.includes(id) ? value.filter((v) => v !== id) : [...value, id]
    onChange(next, baysTotal(bays, next))
  }
  const groups: { title: string; items: UnitBay[] }[] = [
    { title: 'Comes with the flat', items: bays.filter((b) => !b.for_sale) },
    { title: 'For sale', items: bays.filter((b) => b.for_sale) },
  ]

  return (
    <div role="group" aria-label="Choose a bay" className="flex flex-col gap-2">
      <div className="text-label text-foreground-ink">Or choose a bay</div>
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <div key={g.title} className="flex flex-col gap-1">
            <div className="text-caption text-foreground-muted">{g.title}</div>
            <div className="flex flex-wrap gap-2">
              {g.items.map((b) => {
                const on = value.includes(b.id)
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${b.level_code} bay ${b.bay_number}`}
                    onClick={() => toggle(b.id)}
                    className={cn(
                      'rounded-control border px-3 py-1.5 text-left',
                      on
                        ? 'border-brand bg-brand/5'
                        : 'border-line bg-surface hover:border-brand-light',
                    )}
                  >
                    <span className="block text-body font-medium text-foreground-ink">
                      {b.level_code} · bay {b.bay_number}
                    </span>
                    <span className="block text-caption text-foreground-muted">
                      {Number(b.charge) > 0 ? inr(Number(b.charge)) : 'No price set'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      {found.loading && <p className="text-caption text-foreground-muted">Loading bays…</p>}
    </div>
  )
}
