import { useAsync } from '@shared/api/useAsync'
import { cn } from '@shared/utils/cn'
import { inr } from '@shared/utils/format'
import { loadParkingOptions, type ParkingOption } from '../inventory/extension'

const label = (code: string) => code.replace(/\+/g, ' + ')

type Props = {
  projectId: string
  unitId: string
  /** The chosen package's id, or '' for no parking. */
  value: string
  onPick: (option: ParkingOption | null) => void
  error?: string
}

/**
 * "Car parking" on the cost sheet: one card for each package the project sells (B1, B1 + B2 ...),
 * with its price and the bays free now in the flat's own tower. A package without enough free
 * bays is shown but cannot be chosen, and says what is short.
 */
export default function ParkingPicker({ projectId, unitId, value, onPick, error }: Props) {
  const found = useAsync(`parking-options:${projectId}:${unitId}`, () =>
    projectId && unitId ? loadParkingOptions(projectId, unitId) : Promise.resolve([]),
  )
  const options = found.data ?? []
  const chosen = options.find((o) => o.id === value)

  return (
    <div role="radiogroup" aria-label="Car parking" className="flex flex-col gap-2">
      <div className="text-label text-foreground-ink">Car parking</div>
      <Card selected={value === ''} onClick={() => onPick(null)} title="No parking" />
      {options.map((o) => (
        <Card
          key={o.id}
          selected={o.id === value}
          disabled={!o.available}
          onClick={() => onPick(o)}
          title={label(o.code)}
          price={inr(Number(o.price))}
          note={
            o.available
              ? o.needs.map((n) => `${n.level}: ${n.free} free`).join(' · ')
              : `Not available · ${o.reason ?? ''}`
          }
        />
      ))}
      {found.loading && <p className="text-caption text-foreground-muted">Checking parking…</p>}
      {Boolean(found.error) && (
        <p role="alert" className="text-caption text-danger">
          Parking availability could not be loaded. Try again in a moment.
        </p>
      )}
      {!found.loading && !found.error && options.length === 0 && (
        <p className="text-caption text-foreground-muted">
          No parking packages are priced for this project yet. Set the prices on the Car parking tab
          of Inventory.
        </p>
      )}
      {chosen && !chosen.available && (
        <p role="alert" className="text-caption text-danger">
          {label(chosen.code)} is no longer available. Choose another package.
        </p>
      )}
      {error && (
        <p role="alert" className="text-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function Card({
  selected,
  disabled,
  onClick,
  title,
  price,
  note,
}: {
  selected: boolean
  disabled?: boolean
  onClick: () => void
  title: string
  price?: string
  note?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between gap-3 rounded-control border px-3 py-2 text-left',
        selected ? 'border-brand bg-brand/5' : 'border-line bg-surface hover:border-brand-light',
        disabled && 'cursor-not-allowed opacity-55 hover:border-line',
      )}
    >
      <span className="flex flex-col">
        <span className="text-body font-medium text-foreground-ink">{title}</span>
        {note && (
          <span className={cn('text-caption', disabled ? 'text-danger' : 'text-foreground-muted')}>
            {note}
          </span>
        )}
      </span>
      {price && <span className="text-body font-semibold text-foreground-ink">{price}</span>}
    </button>
  )
}
