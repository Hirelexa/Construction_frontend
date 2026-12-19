import type { FoundationSummary, PageStatus } from '@modules/admin/foundation/foundationApi'
import { number } from '@modules/admin/foundation/registers'

export type StepGroup = 'Foundation' | 'Design & engineering'

export type SetupStep = {
  id: string
  group: StepGroup
  title: string
  description: string
  /** `coming` is a step that is not built yet; it is not counted in the progress. */
  status: PageStatus | 'coming'
  /** What is done, or what is still to do, worked out from the project's real figures. */
  detail: string
  /** Where the step is done; missing for a step that is not built yet. */
  to?: string
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** The first few names of what is missing, so the line stays short. */
const some = (names: readonly string[]): string =>
  names.length <= 3
    ? names.join(', ')
    : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`

function areaDetail(a: FoundationSummary['area']): string {
  if (a.towers === 0) return 'Add the towers of the project.'
  const todo: string[] = []
  if (a.approved_towers < a.towers) {
    todo.push(`${plural(a.towers - a.approved_towers, 'tower', 'towers')} still in draft`)
  }
  if (a.flats === 0) todo.push('no flats set up yet')
  if (a.statement_rows === 0) todo.push('the area statement is empty')
  else if (a.approved_rows < a.statement_rows) todo.push('area lines to approve')
  if (a.building_approvals_approved < a.building_approvals) {
    todo.push('building approvals still to come')
  }
  if (a.floor_rows === 0) todo.push('the floors are not set up')
  else if (a.approved_floor_rows < a.floor_rows) todo.push('floors to approve')
  if (todo.length > 0) {
    const text = todo.join(' · ')
    return text.charAt(0).toUpperCase() + text.slice(1) + '.'
  }
  return `${plural(a.towers, 'tower', 'towers')} · ${plural(a.flats, 'flat', 'flats')} · all approved.`
}

/**
 * The steps of setting up a project, in the order to take them, each with where it stands. The
 * wording comes from the figures the server counts; nothing here is a guess.
 */
export function setupSteps(summary: FoundationSummary, projectId: string): SetupStep[] {
  const { general, land, legal, approvals, area, design, specifications, schedules } = summary
  const foundation = `/admin/projects/${projectId}`
  return [
    {
      id: 'general',
      group: 'Foundation',
      title: 'General Information',
      description: 'Project identity, location, timelines and registration',
      status: general.status,
      detail:
        general.missing.length === 0
          ? 'All the required details are filled in.'
          : `Still to fill in: ${some(general.missing)}.`,
      to: `${foundation}/general`,
    },
    {
      id: 'land',
      group: 'Foundation',
      title: 'Land & Ownership',
      description: 'Land parcels, ownership and the developer and landowner allocation',
      status: land.status,
      detail:
        land.parcels === 0
          ? 'Add the land parcels.'
          : land.unreconciled_parcels > 0
            ? `${plural(land.unreconciled_parcels, 'parcel', 'parcels')} whose owners' shares do not add up to 100%.`
            : `${plural(land.parcels, 'parcel', 'parcels')} · ${number(land.total_area_sqm)} sq m.`,
      to: `${foundation}/land`,
    },
    {
      id: 'legal',
      group: 'Foundation',
      title: 'Legal Documentation',
      description: 'Title verification, agreements and legal risks',
      status: legal.status,
      detail:
        legal.records === 0
          ? 'Add the legal records.'
          : `${legal.verified} of ${legal.records} verified` +
            (legal.open_risks > 0
              ? ` · ${plural(legal.open_risks, 'open risk', 'open risks')}`
              : '') +
            '.',
      to: `${foundation}/legal`,
    },
    {
      id: 'approvals',
      group: 'Foundation',
      title: 'Liaisoning & Approvals',
      description: 'Statutory permits, applications and clearance tracking',
      status: approvals.status,
      detail:
        approvals.applicable === 0
          ? 'Add the approvals this project needs.'
          : `${approvals.approved} of ${approvals.applicable} approved · ${approvals.percent_complete}% complete.`,
      to: `${foundation}/approvals`,
    },
    {
      id: 'area',
      group: 'Design & engineering',
      title: 'Area & Building Configuration',
      description: 'Phases, towers, floors, flats and area baselines',
      status: area.status,
      detail: areaDetail(area),
      to: '/project-management/area',
    },
    {
      id: 'design',
      group: 'Design & engineering',
      title: 'Design & Product Planning',
      description: 'Design deliverables, product mix and design freeze',
      status: design.status,
      detail:
        design.deliverables + design.freezes === 0
          ? 'Add the design deliverables and the design freeze baselines.'
          : `${design.approved_deliverables} of ${plural(design.deliverables, 'deliverable', 'deliverables')} approved · ${design.approved_freezes} of ${plural(design.freezes, 'freeze', 'freezes')} approved.`,
      to: '/project-management/design-planning',
    },
    {
      id: 'tech',
      group: 'Design & engineering',
      title: 'Technical Specifications',
      description: 'Specification groups, standards and BOQ links',
      status: specifications.status,
      detail:
        specifications.items === 0
          ? 'Add the specifications of the project.'
          : `${specifications.approved_items} of ${plural(specifications.items, 'specification', 'specifications')} approved · ${specifications.linked_mappings} of ${plural(specifications.mappings, 'BOQ link', 'BOQ links')} linked.`,
      to: '/project-management/technical-specifications',
    },
    {
      id: 'units',
      group: 'Design & engineering',
      title: 'Unit & Opening Schedules',
      description: 'Unit types, room schedules, doors and windows',
      status: schedules.status,
      detail:
        schedules.configurations + schedules.rooms + schedules.openings === 0
          ? 'Configure the flat types, then add their rooms and the doors and windows.'
          : `${schedules.approved_configurations} of ${plural(schedules.unit_types, 'flat type', 'flat types')} configured · ${plural(schedules.rooms, 'room', 'rooms')} · ${plural(schedules.openings, 'opening', 'openings')}.`,
      to: '/project-management/unit-schedules',
    },
  ]
}

/** How far along the steps that are built are, and which one to open next. */
export function setupProgress(steps: readonly SetupStep[]): {
  built: number
  complete: number
  percent: number
  next: SetupStep | undefined
  coming: number
} {
  const built = steps.filter((s) => s.status !== 'coming')
  const complete = built.filter((s) => s.status === 'complete').length
  return {
    built: built.length,
    complete,
    percent: built.length === 0 ? 0 : Math.round((complete / built.length) * 100),
    next: built.find((s) => s.status !== 'complete'),
    coming: steps.length - built.length,
  }
}
