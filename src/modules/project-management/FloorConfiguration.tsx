import { useMemo, useState } from 'react'
import { Plus, Wand2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Card, EmptyState, useToast } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import { generateFloors, loadAllRows, type Row } from '@modules/admin/foundation/foundationApi'
import RecordDrawer from '@modules/admin/foundation/RecordDrawer'
import {
  AREA_STATUS,
  FLOOR_CONFIGURATION,
  FLOOR_TYPES,
  labelOf,
  toneOf,
} from '@modules/admin/foundation/registers'
import { loadInventory } from '@modules/crm/inventory/api'
import { loadTowers } from './managementApi'
import { floorKinds, flatsByFloor, FLOOR_LABEL } from './towerModel'
import { TableShimmer } from '@shared/components/LoadingShimmer'

type FloorConfigurationProps = {
  projectId: string
  onChanged: () => void
}

const text = (row: Row | undefined, key: string): string => {
  const value = row?.[key]
  return value === null || value === undefined ? '' : String(value)
}
const sqm = (value: string): string =>
  value === '' ? '—' : `${Number(value).toLocaleString('en-IN')} sq m`

/**
 * The floors of each building as the project stands: one row for every floor of the design, with
 * what each is used for, its area and height, the flats on it and where its record stands. "Make
 * the floors" creates the missing records from the design; a floor that already has one is left as
 * it is. What does not add up (flats, heights, missing floors) is said under the figures.
 */
export default function FloorConfiguration({ projectId, onChanged }: FloorConfigurationProps) {
  const toast = useToast()
  const [version, setVersion] = useState(0)
  const [chosen, setChosen] = useState('')
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const towers = useAsync(`mgmt-floor-towers:${projectId}:${version}`, () => loadTowers(projectId))
  const rows = useAsync(`mgmt-floor-rows:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'floor-configuration'),
  )
  const inventory = useAsync(`mgmt-floor-flats:${projectId}:${version}`, () =>
    loadInventory(projectId),
  )
  const flats = useMemo(
    () => (inventory.data ? flatsByFloor(inventory.data.units) : undefined),
    [inventory.data],
  )
  const ctx = useMemo(
    () => ({
      parcels: [],
      approvals: [],
      towers: (towers.data ?? []).map((t) => ({ id: t.id, name: t.name })),
    }),
    [towers.data],
  )
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  if (towers.error !== undefined && !towers.data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the floors. {errorMessage(towers.error)}
      </p>
    )
  }
  if (rows.error !== undefined && !rows.data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the floor configuration. {errorMessage(rows.error)}
      </p>
    )
  }
  if (!towers.data || !rows.data) {
    return <TableShimmer label="Loading floor configuration" columns={5} />
  }
  if (towers.data.length === 0) {
    return (
      <EmptyState
        title="No buildings yet"
        description="Add a tower under Tower configuration. Its floors are set up here."
      />
    )
  }

  const tower = towers.data.find((t) => t.id === chosen) ?? towers.data[0]
  const records = rows.data.filter((r) => text(r, 'tower_id') === tower.id)
  const byName = new Map(records.map((r) => [text(r, 'name').toLowerCase(), r]))
  const kinds = floorKinds(tower)
  const floors = kinds.map((kind, i) => {
    const name = `Floor ${i + 1}`
    const record = byName.get(name.toLowerCase())
    const there = flats?.get(`${tower.id}:${i + 1}`)?.length
    return { n: i + 1, name, kind, record, there }
  })
  const others = records.filter((r) => !floors.some((f) => f.record === r))
  const entered = floors.filter((f) => f.record).length
  const approved = records.filter((r) => text(r, 'status') === 'approved').length
  const built = records.reduce((sum, r) => sum + (Number(text(r, 'area_sqm')) || 0), 0)
  const totalFlats = records.reduce((sum, r) => sum + (Number(text(r, 'unit_count')) || 0), 0)

  const notes: string[] = []
  const wrongFlats = floors.filter(
    (f) =>
      f.record &&
      text(f.record, 'unit_count') !== '' &&
      f.there !== undefined &&
      Number(text(f.record, 'unit_count')) !== f.there,
  )
  if (wrongFlats.length > 0)
    notes.push(
      `${wrongFlats.map((f) => f.name).join(', ')}: the flats recorded differ from the flats in the inventory.`,
    )
  const noHeight = records.filter((r) => text(r, 'area_sqm') !== '' && text(r, 'height_m') === '')
  if (noHeight.length > 0)
    notes.push(
      `${noHeight.length} ${noHeight.length === 1 ? 'floor has' : 'floors have'} an area but no height.`,
    )
  if (others.length > 0)
    notes.push(
      `${others.length} ${others.length === 1 ? 'record is' : 'records are'} not one of the ${tower.floors} floors of the design (${others.map((r) => text(r, 'name')).join(', ')}).`,
    )

  const make = async () => {
    setBusy(true)
    try {
      const made = await generateFloors(projectId, tower.id)
      toast(
        made.created === 0
          ? 'Every floor already has a record.'
          : `${made.created} ${made.created === 1 ? 'floor' : 'floors'} made from the design of ${towerLabel(tower.name)}.`,
      )
      changed()
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-subheading">Floor configuration</h3>
          <p className="text-caption text-foreground-muted">
            What each floor of a building is used for, its area and height and the flats on it. The
            floors come from the building&apos;s design; you add the areas and drawings.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void make()} disabled={busy || entered === tower.floors}>
            <Wand2 size={14} className="mr-1" />{' '}
            {busy ? 'Making…' : entered === 0 ? 'Make the floors' : 'Make the missing floors'}
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} className="mr-1" /> Add floor
          </Button>
        </div>
      </div>

      <div role="group" aria-label="Building" className="flex flex-wrap gap-1.5">
        {towers.data.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={t.id === tower.id}
            onClick={() => setChosen(t.id)}
            className={
              'cursor-pointer rounded-full px-3 py-1 text-caption font-medium ' +
              (t.id === tower.id
                ? 'bg-brand text-white'
                : 'bg-neutral-soft text-foreground-muted hover:text-foreground-ink')
            }
          >
            {t.kind === 'tower' ? towerLabel(t.name) : t.name}
          </button>
        ))}
      </div>

      <p className="text-body text-foreground-body" data-testid="floor-summary">
        {entered} of {tower.floors} {tower.floors === 1 ? 'floor' : 'floors'} set up · {approved}{' '}
        approved · built-up {built > 0 ? sqm(String(built)) : '—'}
        {tower.kind === 'tower' ? ` · ${totalFlats} flats recorded` : ''}
      </p>
      {notes.length > 0 && (
        <ul
          aria-label="What does not add up"
          className="list-disc rounded-control bg-peach/40 py-2 pr-3 pl-7 text-caption text-foreground-ink"
        >
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}

      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-body">
          <thead className="text-caption text-foreground-muted">
            <tr>
              <th className="px-4 py-2 font-medium">Floor</th>
              <th className="px-4 py-2 font-medium">Used for</th>
              <th className="px-4 py-2 font-medium">Area</th>
              <th className="px-4 py-2 font-medium">Height</th>
              <th className="px-4 py-2 font-medium">Flats</th>
              <th className="px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            {[...floors].reverse().map((f) => (
              <tr key={f.n} className="border-t border-line">
                <td className="px-4 py-2 font-medium">{f.name}</td>
                <td className="px-4 py-2">
                  {f.record ? (
                    labelOf(FLOOR_TYPES, text(f.record, 'floor_type'))
                  ) : (
                    <span className="text-foreground-muted">
                      {FLOOR_LABEL[f.kind]} (from the design)
                    </span>
                  )}
                </td>
                <td className="px-4 py-2">{sqm(text(f.record, 'area_sqm'))}</td>
                <td className="px-4 py-2">
                  {text(f.record, 'height_m') ? `${text(f.record, 'height_m')} m` : '—'}
                </td>
                <td className="px-4 py-2">
                  {text(f.record, 'unit_count') || '—'}
                  {f.there !== undefined && f.there > 0 && (
                    <span className="text-caption text-foreground-muted">
                      {' '}
                      · {f.there} in inventory
                    </span>
                  )}
                </td>
                <td className="px-4 py-2">
                  {f.record ? (
                    <Badge tone={toneOf(text(f.record, 'status'))}>
                      {labelOf(AREA_STATUS, text(f.record, 'status'))}
                    </Badge>
                  ) : (
                    <span className="text-caption text-foreground-muted">Not set up</span>
                  )}
                </td>
                <td className="px-4 py-2 text-right">
                  {f.record && (
                    <Button
                      size="sm"
                      aria-label={`Edit ${f.name}`}
                      onClick={() => setEditing(f.record as Row)}
                    >
                      Edit
                    </Button>
                  )}
                </td>
              </tr>
            ))}
            {others.map((r) => (
              <tr key={r.id} className="border-t border-line">
                <td className="px-4 py-2 font-medium">{text(r, 'name')}</td>
                <td className="px-4 py-2">{labelOf(FLOOR_TYPES, text(r, 'floor_type'))}</td>
                <td className="px-4 py-2">{sqm(text(r, 'area_sqm'))}</td>
                <td className="px-4 py-2">
                  {text(r, 'height_m') ? `${text(r, 'height_m')} m` : '—'}
                </td>
                <td className="px-4 py-2">{text(r, 'unit_count') || '—'}</td>
                <td className="px-4 py-2">
                  <Badge tone={toneOf(text(r, 'status'))}>
                    {labelOf(AREA_STATUS, text(r, 'status'))}
                  </Badge>
                </td>
                <td className="px-4 py-2 text-right">
                  <Button
                    size="sm"
                    aria-label={`Edit ${text(r, 'name')}`}
                    onClick={() => setEditing(r)}
                  >
                    Edit
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {editing !== null && (
        <RecordDrawer
          projectId={projectId}
          spec={FLOOR_CONFIGURATION}
          ctx={ctx}
          row={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={changed}
        />
      )}
    </div>
  )
}
