/**
 * The two budget registers, built at run time: their version and cost-code drop-downs list the
 * project's own records.
 */
import type { Row } from '@modules/admin/foundation/foundationApi'
import { labelOf, type Option, type Register } from '@modules/admin/foundation/registers'
import { fmtRupeesAsCr } from './calculator'
import { LINES, VERSIONS } from './feasibilityApi'

const str = (row: Row | undefined, key: string): string => {
  const value = row?.[key]
  return value === null || value === undefined ? '' : String(value)
}
const orDash = (text: string): string => text || '—'

export const BUDGET_STATUS: readonly Option[] = [
  ['not_started', 'Not started'],
  ['draft', 'Draft'],
  ['pending', 'Pending'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
  ['superseded', 'Superseded'],
]

export const VERSION_KIND: readonly Option[] = [
  ['concept', 'Concept estimate'],
  ['preliminary', 'Preliminary estimate'],
  ['detailed', 'Detailed estimate'],
  ['approved_baseline', 'Approved baseline'],
  ['revised', 'Revised budget'],
  ['forecast_at_completion', 'Forecast at completion'],
]

export const versionLabel = (row: Row): string =>
  [str(row, 'code'), str(row, 'name')].filter(Boolean).join(' • ')

export const costCodeLabel = (row: Row): string =>
  [str(row, 'code'), str(row, 'name')].filter(Boolean).join(' • ')

/** Budget estimates: one cost category of one budget version. */
export function budgetLinesRegister(versions: readonly Row[], costCodes: readonly Row[]): Register {
  const versionOf = (row: Row) => versions.find((v) => v.id === row.budget_version_id)
  return {
    path: LINES,
    title: 'Budget estimates',
    add: 'Add cost category',
    noun: 'cost category',
    statuses: BUDGET_STATUS,
    defaults: { status: 'draft' },
    columns: [
      {
        label: 'Cost category',
        text: (r) => str(r, 'category'),
        sub: (r) => str(versionOf(r), 'name'),
      },
      {
        label: 'Cost code',
        text: (r) =>
          orDash(
            str(r, 'cost_code') ||
              str(
                costCodes.find((c) => c.id === r.cost_code_id),
                'code',
              ),
          ),
      },
      { label: 'Estimate (₹ Cr)', text: (r) => fmtRupeesAsCr(r.amount) },
      {
        label: 'Version',
        text: (r) => orDash(str(r, 'version_code') || str(versionOf(r), 'code')),
      },
      {
        label: 'Status',
        text: (r) => labelOf(BUDGET_STATUS, str(r, 'status')),
        status: (r) => str(r, 'status'),
      },
    ],
    fields: [
      { key: 'category', label: 'Cost category', type: 'text', required: true, max: 120 },
      {
        key: 'budget_version_id',
        label: 'Budget version',
        type: 'select',
        required: true,
        options: versions.map((v) => [v.id, versionLabel(v)] as const),
        help: versions.length ? undefined : 'Add a budget version first.',
      },
      {
        key: 'cost_code_id',
        label: 'Cost code',
        type: 'select',
        required: true,
        options: costCodes.map((c) => [c.id, costCodeLabel(c)] as const),
        help: costCodes.length ? undefined : 'Set up cost codes on the Cost Codes & Finance page.',
      },
      {
        key: 'amount',
        label: 'Estimate (₹)',
        type: 'number',
        required: true,
        help: 'In rupees: ₹45 Cr is 450000000.',
      },
      { key: 'status', label: 'Status', type: 'select', required: true, options: BUDGET_STATUS },
      { key: 'basis_of_estimate', label: 'Basis of estimate', type: 'text', max: 160 },
      { key: 'responsible_person', label: 'Responsible person', type: 'text', max: 120 },
      {
        key: 'assumptions',
        label: 'Quantity / rate assumptions',
        type: 'textarea',
        max: 4000,
      },
      { key: 'remarks', label: 'Remarks', type: 'textarea', max: 4000 },
    ],
  }
}

/** Budget versions and baselines: concept estimate to forecast at completion. */
export const BUDGET_VERSIONS: Register = {
  path: VERSIONS,
  title: 'Budget versions',
  add: 'Add version',
  noun: 'budget version',
  statuses: BUDGET_STATUS,
  defaults: { kind: 'concept', status: 'draft' },
  columns: [
    { label: 'Version / baseline', text: (r) => str(r, 'code'), sub: (r) => str(r, 'name') },
    { label: 'Purpose', text: (r) => orDash(str(r, 'purpose')) },
    { label: 'Amount (₹ Cr)', text: (r) => fmtRupeesAsCr(r.amount ?? r.declared_amount) },
    { label: 'Owner', text: (r) => orDash(str(r, 'owner')) },
    {
      label: 'Status',
      text: (r) => labelOf(BUDGET_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    {
      key: 'code',
      label: 'Version code',
      type: 'text',
      required: true,
      max: 20,
      help: 'For example: V1.0',
    },
    { key: 'name', label: 'Version name', type: 'text', required: true, max: 80 },
    { key: 'kind', label: 'Kind', type: 'select', required: true, options: VERSION_KIND },
    { key: 'status', label: 'Status', type: 'select', required: true, options: BUDGET_STATUS },
    { key: 'purpose', label: 'Purpose', type: 'text', max: 160 },
    {
      key: 'declared_amount',
      label: 'Declared amount (₹)',
      type: 'number',
      help: 'In rupees; used while the version has no estimate lines.',
    },
    { key: 'owner', label: 'Owner', type: 'text', max: 120 },
    { key: 'approver', label: 'Approver', type: 'text', max: 120 },
    { key: 'effective_date', label: 'Effective date', type: 'date' },
    { key: 'revision_reason', label: 'Revision reason', type: 'textarea', max: 4000 },
  ],
}
