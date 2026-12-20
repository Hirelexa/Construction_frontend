import { useState } from 'react'
import { Pencil, Plus, X } from 'lucide-react'
import { Badge, Button, Card, PageLink } from '@shared/components'
import type { Row } from '@modules/admin/foundation/foundationApi'
import RecordDrawer from '@modules/admin/foundation/RecordDrawer'
import {
  AREA_STATUS,
  labelOf,
  OPENING_SCHEDULES,
  OPENING_TYPES,
  ROOM_SCHEDULES,
  toneOf,
  UNIT_CONFIGURATIONS,
  type Context,
  type Register,
} from '@modules/admin/foundation/registers'
import type { ScheduleCheck } from './designChecks'
import { sqft, type TypeFacts } from './unitTypeFacts'

type FlatTypePanelProps = {
  projectId: string
  type: TypeFacts
  /** What the server worked out for the type: its rooms against the carpet area, its openings. */
  check: ScheduleCheck['rows'][number] | undefined
  /** Every unit configuration, room and opening of the project; the panel takes those of its type. */
  configurations: readonly Row[]
  rooms: readonly Row[]
  openings: readonly Row[]
  ctx: Context
  onChanged: () => void
  onClose: () => void
}

const text = (row: Row, key: string): string => String(row[key] ?? '')
/** What a unit configuration says, in the words of a short list. */
const planFacts = (plan: Row): string[] =>
  [
    text(plan, 'planned_units')
      ? `${text(plan, 'planned_units')} flats planned`
      : 'No planned flats yet',
    text(plan, 'built_up_sqft')
      ? `built-up ${Math.round(Number(text(plan, 'built_up_sqft'))).toLocaleString('en-IN')} sq ft`
      : '',
    text(plan, 'bathrooms') ? `${text(plan, 'bathrooms')} bathrooms` : '',
    text(plan, 'balconies') ? `${text(plan, 'balconies')} balconies` : '',
    text(plan, 'parking_entitlement'),
    text(plan, 'specification_package') ? `${text(plan, 'specification_package')} package` : '',
  ].filter(Boolean)
const metres = (row: Row, key: string): string =>
  text(row, key) ? `${Number(text(row, key))}` : ''

/**
 * Everything about one flat type in one place: its plan, its rooms and its doors and windows, each
 * to add or change. What the flats already carry (areas, counts) comes from the inventory and is
 * changed there.
 */
export default function FlatTypePanel({
  projectId,
  type,
  check,
  configurations,
  rooms,
  openings,
  ctx,
  onChanged,
  onClose,
}: FlatTypePanelProps) {
  const [editing, setEditing] = useState<{ spec: Register; row: Row | null } | null>(null)
  const plan = configurations.find((r) => text(r, 'unit_type_id') === type.id)
  const mine = rooms.filter((r) => text(r, 'unit_type_id') === type.id)
  // An opening with no flat type is for every type.
  const doors = openings.filter((o) => [type.id, ''].includes(text(o, 'unit_type_id')))

  const forThisType = (spec: Register): Register => ({
    ...spec,
    defaults: { ...spec.defaults, unit_type_id: type.id },
  })
  const open = (spec: Register, row: Row | null) =>
    setEditing({ spec: row ? spec : forThisType(spec), row })

  const roomsSqft = check?.rooms_sqft ? Math.round(Number(check.rooms_sqft)) : null
  const carpet = check?.avg_carpet_sqft ? Math.round(Number(check.avg_carpet_sqft)) : null

  return (
    <Card
      role="region"
      aria-label={`Configure ${type.name}`}
      className="flex flex-col gap-4 border-brand/40"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-subheading">Configure {type.name}</h3>
          <p className="text-caption text-foreground-muted">
            {type.flats} {type.flats === 1 ? 'flat' : 'flats'}
            {type.bedrooms !== null && ` · ${type.bedrooms} bedrooms`} · average carpet{' '}
            {sqft(type.avgCarpet)} sq ft
            {roomsSqft !== null && carpet !== null
              ? ` · rooms add up to ${roomsSqft.toLocaleString('en-IN')} of ${carpet.toLocaleString('en-IN')} sq ft`
              : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {check &&
            (check.ready ? (
              <Badge tone="success">Ready to approve</Badge>
            ) : (
              <Badge tone="warning">{check.rooms === 0 ? 'Needs rooms' : 'Needs openings'}</Badge>
            ))}
          <PageLink to="/crm/inventory">Edit the flats in Inventory</PageLink>
          <Button size="sm" onClick={onClose} aria-label={`Close ${type.name}`}>
            <X size={13} className="mr-1" /> Close
          </Button>
        </div>
      </div>

      <Section
        title="Plan"
        action={
          <Button
            size="sm"
            onClick={() => open(UNIT_CONFIGURATIONS, plan ?? null)}
            aria-label={plan ? `Edit the plan of ${type.name}` : `Set the plan of ${type.name}`}
          >
            {plan ? <Pencil size={13} className="mr-1" /> : <Plus size={13} className="mr-1" />}
            {plan ? 'Edit' : 'Set the plan'}
          </Button>
        }
      >
        {plan ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body">
            <Badge tone={toneOf(text(plan, 'status'))}>
              {labelOf(AREA_STATUS, text(plan, 'status'))}
            </Badge>
            {planFacts(plan).map((fact) => (
              <span key={fact} className="text-caption text-foreground-muted">
                {fact}
              </span>
            ))}
          </p>
        ) : (
          <Empty>No plan yet. Set how many flats of this type are planned, then approve it.</Empty>
        )}
      </Section>

      <Section
        title={`Rooms (${mine.length})`}
        action={
          <Button size="sm" onClick={() => open(ROOM_SCHEDULES, null)} aria-label="Add a room">
            <Plus size={13} className="mr-1" /> Add room
          </Button>
        }
      >
        {mine.length === 0 ? (
          <Empty>No rooms yet. Add each room of the flat with its size.</Empty>
        ) : (
          <List>
            {mine.map((r) => (
              <Line
                key={r.id}
                name={text(r, 'name')}
                detail={[
                  metres(r, 'length_m') && metres(r, 'width_m')
                    ? `${metres(r, 'length_m')} × ${metres(r, 'width_m')} m`
                    : '',
                  text(r, 'floor_area_sqm') ? `${Number(text(r, 'floor_area_sqm'))} sq m` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                status={text(r, 'status')}
                label={`Edit the room ${text(r, 'name')}`}
                onEdit={() => open(ROOM_SCHEDULES, r)}
              />
            ))}
          </List>
        )}
      </Section>

      <Section
        title={`Doors and windows (${doors.length})`}
        action={
          <Button
            size="sm"
            onClick={() => open(OPENING_SCHEDULES, null)}
            aria-label="Add an opening"
          >
            <Plus size={13} className="mr-1" /> Add opening
          </Button>
        }
      >
        {doors.length === 0 ? (
          <Empty>
            No doors or windows yet. Add each kind with its size and how many a flat has.
          </Empty>
        ) : (
          <List>
            {doors.map((o) => (
              <Line
                key={o.id}
                name={text(o, 'name')}
                detail={[
                  labelOf(OPENING_TYPES, text(o, 'opening_type')),
                  `${text(o, 'width_mm')} × ${text(o, 'height_mm')} mm`,
                  `${text(o, 'quantity_per_unit')} per flat`,
                  text(o, 'unit_type_id') === '' ? 'all flat types' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                status={text(o, 'status')}
                label={`Edit the opening ${text(o, 'name')}`}
                onEdit={() => open(OPENING_SCHEDULES, o)}
              />
            ))}
          </List>
        )}
      </Section>

      {editing && (
        <RecordDrawer
          projectId={projectId}
          spec={editing.spec}
          ctx={ctx}
          row={editing.row}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
    </Card>
  )
}

function Section({
  title,
  action,
  children,
}: {
  title: string
  action: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2 border-t border-line pt-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-body font-semibold">{title}</h4>
        {action}
      </div>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="text-caption text-foreground-muted">{children}</p>
)

const List = ({ children }: { children: React.ReactNode }) => (
  <ul className="flex flex-col divide-y divide-line rounded-control border border-line">
    {children}
  </ul>
)

function Line({
  name,
  detail,
  status,
  label,
  onEdit,
}: {
  name: string
  detail: string
  status: string
  label: string
  onEdit: () => void
}) {
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="font-medium text-foreground-ink">{name}</span>
        {detail && <span className="ml-2 text-caption text-foreground-muted">{detail}</span>}
      </span>
      <Badge tone={toneOf(status)}>{labelOf(AREA_STATUS, status)}</Badge>
      <Button size="sm" onClick={onEdit} aria-label={label}>
        <Pencil size={13} className="mr-1" /> Edit
      </Button>
    </li>
  )
}
