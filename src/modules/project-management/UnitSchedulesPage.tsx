import { useMemo, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import { loadInventory } from '@modules/crm/inventory/api'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import {
  loadAllRows,
  type FoundationSummary,
  type Row,
} from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import {
  labelOf,
  OPENING_SCHEDULES,
  OPENING_TYPES,
  ROOM_SCHEDULES,
} from '@modules/admin/foundation/registers'
import TypeTable from './TypeTable'
import { areaRange, avgArea, typeFacts, typeRows } from './unitTypeFacts'

type UnitSchedulesPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

const TABS = [
  { id: 'types', label: 'Unit configurations' },
  { id: 'rooms', label: 'Room schedules' },
  { id: 'openings', label: 'Opening schedules' },
  { id: 'quantities', label: 'Opening quantities' },
]

const text = (row: Row, key: string): string => String(row[key] ?? '')

/**
 * Unit & Opening Schedules: the flat types (counted from the inventory), the rooms of each type, the
 * doors, windows and ventilators and how many of each the project needs (the number in a flat times
 * the flats of its type).
 */
export default function UnitSchedulesPage({
  projectId,
  summary,
  onChanged,
}: UnitSchedulesPageProps) {
  const [tab, setTab] = useState('types')
  const [version, setVersion] = useState(0)
  const inventory = useAsync(`mgmt-sched-inv:${projectId}`, () => loadInventory(projectId))
  const rooms = useAsync(`mgmt-sched-rooms:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'room-schedules'),
  )
  const openings = useAsync(`mgmt-sched-open:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'opening-schedules'),
  )
  const facts = useMemo(() => (inventory.data ? typeFacts(inventory.data) : []), [inventory.data])
  const ctx = useMemo(() => ({ parcels: [], approvals: [], unitTypes: typeRows(facts) }), [facts])
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }
  const sched = summary?.schedules
  const loading = !inventory.data || !rooms.data || !openings.data
  const failure = inventory.error ?? rooms.error ?? openings.error

  return (
    <FoundationFrame
      title="Unit & Opening Schedules"
      description="Unit types, room schedules, doors and windows"
      status={sched?.status}
      figures={
        sched && [
          { label: 'Unit types', value: String(sched.unit_types), note: 'In the inventory' },
          {
            label: 'Rooms',
            value: String(sched.rooms),
            note: `${sched.unit_types_with_rooms} of ${sched.unit_types} types have rooms`,
          },
          {
            label: 'Opening types',
            value: String(sched.openings),
            note: `${sched.approved_openings} approved`,
          },
          { label: 'Flats', value: String(sched.flats), note: 'Opening quantities use these' },
        ]
      }
      note="The flat types and their counts come from the inventory. The rooms and openings are recorded here; the quantities are the number in a flat times the flats of that type."
    >
      <Tabs variant="line" label="Schedule sections" items={TABS} active={tab} onChange={setTab} />
      {tab === 'rooms' && (
        <RegisterTable projectId={projectId} spec={ROOM_SCHEDULES} ctx={ctx} onChanged={changed} />
      )}
      {tab === 'openings' && (
        <RegisterTable
          projectId={projectId}
          spec={OPENING_SCHEDULES}
          ctx={ctx}
          onChanged={changed}
        />
      )}
      {(tab === 'types' || tab === 'quantities') &&
        (failure !== undefined && loading ? (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
          >
            Could not load the schedules. {errorMessage(failure)}
          </p>
        ) : loading ? (
          <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
            Loading…
          </p>
        ) : tab === 'types' ? (
          <TypeTable
            head={[
              'Unit type',
              'Bedrooms',
              'Flats',
              'Saleable area (sq ft)',
              'Average (sq ft)',
              'Rooms',
            ]}
            empty="Add the flats of the project under Area & Building Configuration."
            rows={facts.map((t) => [
              t.name,
              t.bedrooms ?? '—',
              t.flats,
              areaRange(t),
              avgArea(t),
              (rooms.data ?? []).filter((r) => text(r, 'unit_type_id') === t.id).length,
            ])}
          />
        ) : (
          <TypeTable
            head={['Opening', 'Type', 'Size (mm)', 'Flat type', 'Per flat', 'Flats', 'Quantity']}
            empty="Add the doors and windows under Opening schedules."
            rows={(openings.data ?? []).map((o) => {
              const type = facts.find((t) => t.id === text(o, 'unit_type_id'))
              const flats = type ? type.flats : facts.reduce((s, t) => s + t.flats, 0)
              const per = Number(text(o, 'quantity_per_unit')) || 0
              return [
                text(o, 'name'),
                labelOf(OPENING_TYPES, text(o, 'opening_type')),
                `${text(o, 'width_mm')} × ${text(o, 'height_mm')}`,
                type ? type.name : 'All flat types',
                per,
                flats,
                (per * flats).toLocaleString('en-IN'),
              ]
            })}
          />
        ))}
    </FoundationFrame>
  )
}
