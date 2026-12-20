import { useMemo, useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Badge, Tabs } from '@shared/components'
import { towerLabel } from '@shared/utils/format'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import NextStep from './NextStep'
import {
  loadAllRows,
  loadGeneral,
  type FoundationSummary,
} from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import {
  AREA_STATUS,
  DESIGN_DELIVERABLES,
  DESIGN_FREEZES,
  labelOf,
  number,
  toneOf,
} from '@modules/admin/foundation/registers'
import { loadTowers } from './managementApi'
import RevisionHistory from './RevisionHistory'
import SalesReadiness from './SalesReadiness'
import { loadProductMix } from './productMix'
import TypeTable from './TypeTable'
import { areaRange, avgArea, sqft, typeFacts } from './unitTypeFacts'

type DesignPlanningPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

const TABS = [
  { id: 'deliverables', label: 'Design deliverables' },
  { id: 'mix', label: 'Product mix' },
  { id: 'freeze', label: 'Design freeze' },
]

const NO_CONTEXT = { parcels: [], approvals: [] }

const day = (iso: string): string =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/**
 * Design & Product Planning: the drawings and documents of each design discipline checked against
 * the project's own dates, the mix of flat types the project is made of (counted from the flats in
 * the inventory) and the design freeze baselines next to each building's design status.
 */
export default function DesignPlanningPage({
  projectId,
  summary,
  onChanged,
}: DesignPlanningPageProps) {
  const [tab, setTab] = useState('deliverables')
  const [version, setVersion] = useState(0)
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }
  const design = summary?.design
  const towers = useAsync(`mgmt-design-towers:${projectId}`, () => loadTowers(projectId))
  const buildings = useMemo(
    () => ({
      parcels: [],
      approvals: [],
      towers: (towers.data ?? []).map((t) => ({
        id: t.id,
        name: t.kind === 'tower' ? towerLabel(t.name) : t.name,
      })),
    }),
    [towers.data],
  )
  return (
    <FoundationFrame
      title="Design & Product Planning"
      description="Design deliverables, product mix and design freeze"
      status={design?.status}
      figures={
        design && [
          { label: 'Design streams', value: String(design.streams), note: 'Discipline registers' },
          {
            label: 'Deliverables',
            value: String(design.deliverables),
            note: 'Across disciplines',
          },
          {
            label: 'Approved',
            value: String(design.approved_deliverables),
            note:
              design.deliverables === 0
                ? 'Nothing added yet'
                : `${Math.round((design.approved_deliverables / design.deliverables) * 100)}% design readiness`,
          },
          {
            label: 'Design freeze',
            value:
              design.freezes === 0
                ? 'Not set'
                : design.approved_freezes === design.freezes
                  ? 'Approved'
                  : 'Pending',
            note: `${design.open_deliverables} ${design.open_deliverables === 1 ? 'deliverable' : 'deliverables'} open`,
          },
        ]
      }
      note="The product mix is counted from the flats set up under Area & Building Configuration, and the project dates come from General Information. The deliverables and freeze baselines are tracked here."
    >
      <NextStep step={2} />
      <SalesReadiness
        projectId={projectId}
        version={String(version)}
        onTab={(next) => setTab(next)}
      />
      <Tabs variant="line" label="Design sections" items={TABS} active={tab} onChange={setTab} />
      {tab === 'deliverables' && (
        <>
          <Timeline projectId={projectId} summary={summary} />
          <RegisterTable
            projectId={projectId}
            spec={DESIGN_DELIVERABLES}
            ctx={buildings}
            onChanged={changed}
          />
          <RevisionHistory projectId={projectId} version={String(version)} />
        </>
      )}
      {tab === 'mix' && <ProductMix projectId={projectId} />}
      {tab === 'freeze' && (
        <>
          <BuildingDesigns projectId={projectId} />
          <RegisterTable
            projectId={projectId}
            spec={DESIGN_FREEZES}
            ctx={NO_CONTEXT}
            onChanged={changed}
          />
        </>
      )}
    </FoundationFrame>
  )
}

/**
 * Where the deliverables stand against the project's dates, read from General Information:
 * deliverables due after the planned completion, and those past their target with no issue date.
 */
function Timeline({
  projectId,
  summary,
}: {
  projectId: string
  summary: FoundationSummary | undefined
}) {
  const general = useAsync(`mgmt-design-general:${projectId}`, () => loadGeneral(projectId))
  const rows = useAsync(
    `mgmt-design-rows:${projectId}:${summary?.design.deliverables ?? 0}:${summary?.design.approved_deliverables ?? 0}`,
    () => loadAllRows(projectId, 'design-deliverables'),
  )
  if (!general.data || !rows.data) return null
  const start = general.data.planned_start_date
  const end = general.data.planned_completion_date
  const today = new Date().toISOString().slice(0, 10)
  const text = (row: Record<string, unknown>, key: string): string => String(row[key] ?? '')
  const late = rows.data.filter((r) => end && text(r, 'target_date') > end)
  const overdue = rows.data.filter(
    (r) =>
      text(r, 'target_date') !== '' &&
      text(r, 'target_date') < today &&
      text(r, 'actual_date') === '' &&
      text(r, 'status') !== 'approved',
  )
  const notes: string[] = []
  if (late.length > 0)
    notes.push(
      `${late.length} ${late.length === 1 ? 'deliverable is' : 'deliverables are'} due after the planned completion (${day(end ?? '')}).`,
    )
  if (overdue.length > 0)
    notes.push(
      `${overdue.length} ${overdue.length === 1 ? 'deliverable is' : 'deliverables are'} past the target date with no issue date.`,
    )
  const planned =
    start && end
      ? `The project is planned from ${day(start)} to ${day(end)} (General Information).`
      : start
        ? `The project is planned from ${day(start)} (General Information).`
        : end
          ? `The project is planned to complete on ${day(end)} (General Information).`
          : 'No planned dates are set under General Information, so the target dates cannot be compared.'
  return (
    <div className="flex flex-col gap-2">
      <p className="text-caption text-foreground-muted">{planned}</p>
      {notes.length > 0 && (
        <ul
          aria-label="Deliverables to look at"
          className="list-disc rounded-control bg-peach/40 py-2 pr-3 pl-7 text-caption text-foreground-ink"
        >
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Each building's own design status, kept under Tower configuration; shown here, not entered twice. */
function BuildingDesigns({ projectId }: { projectId: string }) {
  const towers = useAsync(`mgmt-design-towers:${projectId}`, () => loadTowers(projectId))
  if (!towers.data || towers.data.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <div>
        <h3 className="text-subheading">Building designs</h3>
        <p className="text-caption text-foreground-muted">
          The design status of each building, as set under Tower configuration.
        </p>
      </div>
      <TypeTable
        head={['Building', 'Floors', 'Structure', 'Height', 'Design']}
        empty=""
        rows={towers.data.map((t) => [
          t.kind === 'tower' ? towerLabel(t.name) : t.name,
          t.floors,
          t.structural_system ? t.structural_system.toUpperCase() : '—',
          t.building_height_m ? `${number(t.building_height_m)} m` : '—',
          <Badge key="s" tone={t.design_status === 'approved' ? 'success' : 'warning'}>
            {t.design_status === 'approved' ? 'Approved' : 'Draft'}
          </Badge>,
        ])}
      />
    </div>
  )
}

function ProductMix({ projectId }: { projectId: string }) {
  const mix = useAsync(`mgmt-mix:${projectId}`, () => loadProductMix(projectId))
  if (mix.error !== undefined && !mix.data) {
    return (
      <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
        Could not load the product mix. {errorMessage(mix.error)}
      </p>
    )
  }
  if (!mix.data) {
    return (
      <p role="status" className="px-1 py-6 text-center text-body text-foreground-muted">
        Loading…
      </p>
    )
  }
  const facts = typeFacts(mix.data)
  const total = mix.data.total_flats
  const planned = mix.data.total_planned_units
  const gap = (v: number | null): string => (v === null ? '—' : v > 0 ? `+${v}` : String(v))
  return (
    <div className="flex flex-col gap-3">
      <div>
        <h3 className="text-subheading">Product mix</h3>
        <p className="text-caption text-foreground-muted">
          The flats set up for each flat type against the flats its configuration plans. Set the
          plan under Unit &amp; Opening Schedules; the flats are counted from the inventory.
        </p>
      </div>
      <TypeTable
        head={[
          'Configuration',
          'Planned flats',
          'Flats set up',
          'Difference',
          'Share',
          'Saleable area (sq ft)',
          'Average (sq ft)',
          'Total saleable (sq ft)',
          'Open',
          'Target segment',
          'Package',
          'Status',
        ]}
        empty="Add the flats of the project under Area & Building Configuration."
        rows={[
          ...facts.map((t) => [
            t.name,
            t.plannedUnits ?? '—',
            t.flats,
            gap(t.variance),
            total > 0 ? `${Math.round((t.flats / total) * 100)}%` : '—',
            areaRange(t),
            avgArea(t),
            sqft(t.totalSqft),
            t.open,
            t.targetSegment ?? '—',
            t.specificationPackage ?? '—',
            t.configurationStatus ? (
              <Badge key="s" tone={toneOf(t.configurationStatus)}>
                {labelOf(AREA_STATUS, t.configurationStatus)}
              </Badge>
            ) : (
              <span key="s" className="text-caption text-foreground-muted">
                No configuration
              </span>
            ),
          ]),
          ...(facts.length > 1
            ? [
                [
                  'All flats',
                  planned ?? '—',
                  total,
                  planned === null ? '—' : gap(total - planned),
                  '100%',
                  '',
                  '',
                  sqft(mix.data ? Number(mix.data.total_saleable_sqft) : null),
                  mix.data.total_open_flats,
                  '',
                  '',
                  '',
                ],
              ]
            : []),
        ]}
      />
    </div>
  )
}
