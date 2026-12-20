/**
 * The work-package and milestone registers of Construction Planning & WBS. Their drop-downs (parent
 * package, cost code, linked activity) list records the page has loaded, so the specs are built at
 * run time from those rows.
 */
import type { Row } from '@modules/admin/foundation/foundationApi'
import { labelOf, type Option, type Register } from '@modules/admin/foundation/registers'
import { fmtDayYear } from '@shared/utils/format'
import {
  MILESTONE_PATH,
  MILESTONE_STATUS,
  WBS_PATH,
  WBS_STATUS,
  activityLabel,
  costCodeLabel,
  milestoneRef,
  text,
  wbsLabel,
  wbsRef,
} from './constructionApi'

const orDash = (value: string): string => value || '—'
const day = (row: Row, key: string): string => (text(row, key) ? fmtDayYear(text(row, key)) : '—')

const optionsOf = (rows: readonly Row[], label: (row: Row) => string): Option[] =>
  rows.map((row) => [row.id, label(row)] as const)

export function wbsRegister(packages: readonly Row[], costCodes: readonly Row[]): Register {
  const parentOf = (row: Row): string => {
    if (!text(row, 'parent_id')) return 'Project'
    return (
      text(row, 'parent_code') ||
      text(
        packages.find((p) => p.id === row.parent_id),
        'wbs_code',
      ) ||
      '—'
    )
  }
  const costCodeOf = (row: Row): string =>
    text(row, 'cost_code') ||
    text(
      costCodes.find((c) => c.id === row.cost_code_id),
      'code',
    ) ||
    '—'
  return {
    path: WBS_PATH,
    title: 'Work breakdown structure',
    add: 'Add work package',
    noun: 'work package',
    statuses: WBS_STATUS,
    defaults: { status: 'draft', sort_order: '0' },
    columns: [
      { label: 'WBS / work package', text: wbsLabel, sub: (r) => wbsRef(text(r, 'wbs_code')) },
      { label: 'Parent', text: parentOf },
      { label: 'Cost code', text: costCodeOf },
      { label: 'Owner', text: (r) => orDash(text(r, 'owner')) },
      {
        label: 'Status',
        text: (r) => labelOf(WBS_STATUS, text(r, 'status')),
        status: (r) => text(r, 'status'),
      },
    ],
    fields: [
      {
        key: 'wbs_code',
        label: 'WBS code',
        type: 'text',
        required: true,
        max: 20,
        help: 'Numbers and dots, like 2.1',
      },
      { key: 'name', label: 'Work package', type: 'text', required: true, max: 120 },
      {
        key: 'parent_id',
        label: 'Parent',
        type: 'select',
        options: optionsOf(packages, wbsLabel),
        help: 'Leave empty for a top-level package under the project',
      },
      {
        key: 'cost_code_id',
        label: 'Cost code',
        type: 'select',
        options: optionsOf(costCodes, costCodeLabel),
      },
      { key: 'owner', label: 'Owner', type: 'text', max: 120 },
      { key: 'phase', label: 'Phase', type: 'text', max: 40 },
      { key: 'planned_start', label: 'Planned start', type: 'date' },
      { key: 'planned_finish', label: 'Planned finish', type: 'date' },
      { key: 'status', label: 'Status', type: 'select', options: WBS_STATUS, required: true },
      { key: 'sort_order', label: 'Sort order', type: 'number', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
    ],
  }
}

export function milestoneRegister(activities: readonly Row[]): Register {
  const linkedOf = (row: Row): string =>
    text(row, 'linked_activity') ||
    text(
      activities.find((a) => a.id === row.linked_activity_id),
      'name',
    )
  return {
    path: MILESTONE_PATH,
    title: 'Milestones',
    add: 'Add milestone',
    noun: 'milestone',
    statuses: MILESTONE_STATUS,
    defaults: { status: 'planned', sort_order: '0' },
    columns: [
      { label: 'Milestone / code', text: (r) => text(r, 'name'), sub: milestoneRef },
      { label: 'Phase', text: (r) => orDash(text(r, 'phase')) },
      { label: 'Target', text: (r) => day(r, 'target_date'), sub: linkedOf },
      { label: 'Owner', text: (r) => orDash(text(r, 'owner')) },
      {
        label: 'Status',
        text: (r) => labelOf(MILESTONE_STATUS, text(r, 'status')),
        status: (r) => text(r, 'status'),
      },
    ],
    fields: [
      { key: 'name', label: 'Milestone', type: 'text', required: true, max: 120 },
      { key: 'phase', label: 'Phase', type: 'text', max: 40 },
      { key: 'target_date', label: 'Target date', type: 'date', required: true },
      { key: 'owner', label: 'Owner', type: 'text', max: 120 },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: MILESTONE_STATUS,
        required: true,
      },
      {
        key: 'achieved_on',
        label: 'Achieved on',
        type: 'date',
        help: 'Needed when the status is Achieved, and only then',
      },
      {
        key: 'linked_activity_id',
        label: 'Linked activity',
        type: 'select',
        options: optionsOf(activities, activityLabel),
      },
      {
        key: 'sort_order',
        label: 'Sequence',
        type: 'number',
        required: true,
        help: 'The order of the step in the baseline activity sequence',
      },
      { key: 'acceptance_criteria', label: 'Acceptance criteria', type: 'textarea' },
    ],
  }
}
