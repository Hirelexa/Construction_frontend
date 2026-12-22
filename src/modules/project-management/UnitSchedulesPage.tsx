import { useMemo, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Button, Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import FlatTypePanel from './FlatTypePanel'
import NextStep from './NextStep'
import {
  loadAllRows,
  type FoundationSummary,
  type Row,
} from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import {
  AREA_STATUS,
  labelOf,
  OPENING_SCHEDULES,
  OPENING_TYPES,
  ROOM_SCHEDULES,
  toneOf,
} from '@modules/admin/foundation/registers'
import { loadScheduleCheck, type ScheduleCheck } from './designChecks'
import { loadProductMix } from './productMix'
import TypeTable from './TypeTable'
import { areaRange, sqft, typeFacts, typeRows } from './unitTypeFacts'
import { TableShimmer } from '@shared/components/LoadingShimmer'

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
  const [configuring, setConfiguring] = useState<string | null>(null)
  const inventory = useAsync(`mgmt-sched-inv:${projectId}`, () => loadProductMix(projectId))
  const rooms = useAsync(`mgmt-sched-rooms:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'room-schedules'),
  )
  const openings = useAsync(`mgmt-sched-open:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'opening-schedules'),
  )
  const configurations = useAsync(`mgmt-sched-config:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'unit-configurations'),
  )
  const check = useAsync(`mgmt-sched-check:${projectId}:${version}`, () =>
    loadScheduleCheck(projectId),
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
          {
            label: 'Unit types',
            value: String(sched.unit_types),
            note: `${sched.approved_configurations} of ${sched.configurations} configured and approved`,
          },
          {
            label: 'Rooms configured',
            value: String(sched.rooms),
            note: `Across ${sched.unit_types_with_rooms} ${sched.unit_types_with_rooms === 1 ? 'layout' : 'layouts'}`,
          },
          {
            label: 'Opening types',
            value: String(sched.openings),
            note: 'Door & window schedule',
          },
          {
            label: 'Mapped flats',
            value: String(sched.mapped_flats),
            note: `of ${sched.flats} flats, by an approved configuration`,
          },
        ]
      }
      note="The flat types and their counts come from the inventory. The rooms and openings are recorded here; the quantities are the number in a flat times the flats of that type."
    >
      <NextStep step={4} />
      <Tabs variant="line" label="Schedule sections" items={TABS} active={tab} onChange={setTab} />
      {tab === 'rooms' && (
        <>
          <RoomNotes check={check.data} />
          <RegisterTable
            projectId={projectId}
            spec={ROOM_SCHEDULES}
            ctx={ctx}
            onChanged={changed}
          />
        </>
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
          <TableShimmer label="Loading unit schedules" columns={6} />
        ) : tab === 'types' ? (
          <>
            <div>
              <h3 className="text-subheading">Flat types</h3>
              <p className="text-caption text-foreground-muted">
                Each flat type with what its flats carry (from Inventory) and its design
                configuration. Configure opens its plan, rooms and doors and windows.
              </p>
            </div>
            <TypeTable
              head={[
                'Flat type',
                'Flats',
                'Saleable (sq ft)',
                'Average carpet',
                'Planned flats',
                'Rooms',
                'Openings',
                'Configuration',
                'Ready to approve',
                'Action',
              ]}
              empty="Add the flats of the project under Area & Building Configuration."
              rows={facts.map((t) => {
                const plan = (configurations.data ?? []).find(
                  (r) => text(r, 'unit_type_id') === t.id,
                )
                const row = checkOf(check.data, t.id)
                return [
                  <span key="n">
                    {t.name}
                    <span className="block text-caption font-normal text-foreground-muted">
                      {plan ? text(plan, 'code') : 'No configuration yet'}
                    </span>
                  </span>,
                  t.flats,
                  areaRange(t),
                  sqft(t.avgCarpet),
                  plan ? text(plan, 'planned_units') || '—' : '—',
                  row?.rooms ?? '—',
                  row?.openings ?? '—',
                  plan ? (
                    <Badge key="s" tone={toneOf(text(plan, 'status'))}>
                      {labelOf(AREA_STATUS, text(plan, 'status'))}
                    </Badge>
                  ) : (
                    <span key="s" className="text-caption text-foreground-muted">
                      Not set
                    </span>
                  ),
                  <ReadyBadge key="r" row={row} />,
                  <Button
                    key="c"
                    size="sm"
                    onClick={() => setConfiguring(t.id)}
                    aria-label={`Configure ${t.name}`}
                  >
                    Configure
                  </Button>,
                ]
              })}
            />
            {configuring && facts.some((t) => t.id === configuring) && (
              <FlatTypePanel
                key={configuring}
                projectId={projectId}
                type={facts.find((t) => t.id === configuring)!}
                check={checkOf(check.data, configuring)}
                configurations={configurations.data ?? []}
                rooms={rooms.data ?? []}
                openings={openings.data ?? []}
                ctx={ctx}
                onChanged={changed}
                onClose={() => setConfiguring(null)}
              />
            )}
          </>
        ) : (
          <>
            <OpeningTotals check={check.data} />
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
          </>
        ))}
    </FoundationFrame>
  )
}

const checkOf = (check: ScheduleCheck | undefined, id: string) =>
  check?.rows.find((r) => r.unit_type_id === id)

const sqftText = (value: string | null): string =>
  value === null ? '—' : Math.round(Number(value)).toLocaleString('en-IN')

/** Whether a flat type has the rooms and openings its configuration needs before it is approved. */
function ReadyBadge({ row }: { row: ReturnType<typeof checkOf> }) {
  if (!row) return <>—</>
  return row.ready ? (
    <Badge tone="success">Ready</Badge>
  ) : (
    <span className="text-caption text-foreground-muted">
      {row.rooms === 0 ? 'Needs rooms' : 'Needs openings'}
    </span>
  )
}

/** Rooms that cannot be right against the carpet area of the flats of their type, as the server
 * works them out. */
function RoomNotes({ check }: { check: ScheduleCheck | undefined }) {
  const notes = (check?.rows ?? []).flatMap((r) =>
    r.room_check === 'over'
      ? [
          `${r.name}: the rooms add up to ${sqftText(r.rooms_sqft)} sq ft, more than the ${sqftText(r.avg_carpet_sqft)} sq ft carpet area of its flats.`,
        ]
      : r.room_check === 'short'
        ? [
            `${r.name}: the rooms add up to ${sqftText(r.rooms_sqft)} sq ft of the ${sqftText(r.avg_carpet_sqft)} sq ft carpet area of its flats, so rooms may be missing.`,
          ]
        : [],
  )
  if (notes.length === 0) return null
  return (
    <ul
      aria-label="Rooms against the carpet area"
      className="list-disc rounded-control bg-peach/40 py-2 pr-3 pl-7 text-caption text-foreground-ink"
    >
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  )
}

/** The doors, windows and ventilators the whole project needs: the number in a flat times the
 * flats of its type, added up by the server. */
function OpeningTotals({ check }: { check: ScheduleCheck | undefined }) {
  if (!check || check.openings.length === 0) return null
  return (
    <p aria-label="Openings the project needs" className="text-body text-foreground-ink">
      The project needs{' '}
      {check.openings.map((o, i) => (
        <span key={o.opening_type}>
          {i > 0 && ', '}
          <strong>{o.quantity.toLocaleString('en-IN')}</strong>{' '}
          {labelOf(OPENING_TYPES, o.opening_type).toLowerCase()}s
        </span>
      ))}{' '}
      ({check.total_openings.toLocaleString('en-IN')} in all).
    </p>
  )
}
