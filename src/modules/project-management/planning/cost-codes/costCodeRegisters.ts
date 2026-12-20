/**
 * The two registers of Cost Codes & Finance, described in the shared register kit's terms. The
 * cost code register is built at run time: its parent and expense head drop-downs list the rows the
 * page loaded, and its first column indents a code under its parent.
 */
import type { Row } from '@modules/admin/foundation/foundationApi'
import { labelOf, type Option, type Register } from '@modules/admin/foundation/registers'
import type { ExpenseHead } from './costCodesApi'

const str = (row: Row, key: string): string => {
  const value = row[key]
  return value === null || value === undefined ? '' : String(value)
}
const orDash = (text: string): string => text || '—'

// --- The fixed choices (the values are the server's) ------------------------------------------

export const COST_TYPE: readonly Option[] = [
  ['direct', 'Direct'],
  ['indirect', 'Indirect'],
]
export const YES_NO: readonly Option[] = [
  ['true', 'Yes'],
  ['false', 'No'],
]
export const MAPPING: readonly Option[] = [
  ['mapped', 'Mapped'],
  ['pending', 'Pending'],
]
export const FINANCE_KEY: readonly Option[] = [
  ['currency', 'Currency'],
  ['financial_year', 'Financial year'],
  ['project_cost_center', 'Project cost center'],
  ['accounting_integration', 'Accounting integration'],
  ['other', 'Other'],
]
export const SCOPE: readonly Option[] = [
  ['project', 'Project'],
  ['company', 'Company'],
]
export const CONFIG_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
]

/** Mapped when the server says so, or (for an older server) when a GL account is set. */
export const mappingOf = (row: Row): 'mapped' | 'pending' => {
  const status = str(row, 'mapping_status')
  if (status === 'mapped' || status === 'pending') return status
  return str(row, 'gl_account_code') ? 'mapped' : 'pending'
}

/** How deep a cost code sits under its roots (0 for a root), guarding against a loop. */
export function depthOf(row: Row, byId: ReadonlyMap<string, Row>): number {
  let depth = 0
  let parent = str(row, 'parent_id')
  const seen = new Set<string>([row.id])
  while (parent && !seen.has(parent) && depth < 10) {
    seen.add(parent)
    depth += 1
    const next = byId.get(parent)
    parent = next ? str(next, 'parent_id') : ''
  }
  return depth
}

const INDENT = '\u00A0\u00A0\u00A0'

export type CostCodeContext = {
  /** Every cost code of the project, for the parent drop-down and the indentation. */
  codes: readonly Row[]
  /** The organization's expense heads; empty when they could not be loaded. */
  heads: readonly ExpenseHead[]
  /** The project's code, offered as the cost center of a new cost code. */
  projectCode?: string
}

export function costCodeRegister({ codes, heads, projectCode }: CostCodeContext): Register {
  const byId = new Map(codes.map((r) => [r.id, r]))
  const parents: Option[] = codes
    .slice()
    .sort((a, b) => str(a, 'code').localeCompare(str(b, 'code'), 'en', { numeric: true }))
    .map((r) => [r.id, `${str(r, 'code')} • ${str(r, 'name')}`])
  const headOptions: Option[] = heads.filter((h) => h.is_active).map((h) => [h.id, h.name])
  const parentCode = (row: Row): string => {
    const code = str(row, 'parent_code')
    if (code) return code
    const parent = byId.get(str(row, 'parent_id'))
    return parent ? str(parent, 'code') : ''
  }

  return {
    path: 'cost-codes',
    title: 'Cost code hierarchy',
    add: 'Add cost code',
    noun: 'cost code',
    columns: [
      {
        label: 'Cost code / description',
        text: (r) => {
          const depth = depthOf(r, byId)
          return depth === 0 ? str(r, 'code') : `${INDENT.repeat(depth - 1)}↳ ${str(r, 'code')}`
        },
        sub: (r) => {
          const depth = depthOf(r, byId)
          return depth === 0 ? str(r, 'name') : `${INDENT.repeat(depth)}${str(r, 'name')}`
        },
      },
      { label: 'Parent code', text: (r) => orDash(parentCode(r)) },
      { label: 'Cost type', text: (r) => labelOf(COST_TYPE, str(r, 'cost_type')) },
      { label: 'Account mapping', text: (r) => str(r, 'gl_account_code') || 'Not mapped' },
      {
        label: 'Status',
        text: (r) => labelOf(MAPPING, mappingOf(r)),
        status: (r) => (mappingOf(r) === 'mapped' ? 'approved' : 'pending'),
      },
    ],
    fields: [
      { key: 'code', label: 'Cost code', type: 'text', required: true, max: 20 },
      { key: 'name', label: 'Name', type: 'text', required: true, max: 120 },
      {
        key: 'parent_id',
        label: 'Parent code',
        type: 'select',
        options: parents,
        help: 'Leave as None for a root category.',
      },
      { key: 'cost_type', label: 'Cost type', type: 'select', options: COST_TYPE, required: true },
      {
        key: 'gl_account_code',
        label: 'Account mapping (GL code)',
        type: 'text',
        max: 30,
        help: 'A code without a GL account stays pending.',
      },
      ...(headOptions.length > 0
        ? [
            {
              key: 'expense_head_id',
              label: 'Expense head',
              type: 'select' as const,
              options: headOptions,
            },
          ]
        : []),
      { key: 'budget_category', label: 'Budget category', type: 'text', max: 80 },
      {
        key: 'cost_center',
        label: 'Cost center',
        type: 'text',
        max: 40,
        help: 'Left empty, the project code is used.',
      },
      {
        key: 'eligible_for_boq',
        label: 'Eligible for BOQ',
        type: 'select',
        options: YES_NO,
        required: true,
      },
      {
        key: 'eligible_for_procurement',
        label: 'Eligible for procurement',
        type: 'select',
        options: YES_NO,
        required: true,
      },
      { key: 'is_active', label: 'Active', type: 'select', options: YES_NO, required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
    ],
    defaults: {
      cost_type: 'direct',
      eligible_for_boq: 'true',
      eligible_for_procurement: 'true',
      is_active: 'true',
      ...(projectCode ? { cost_center: projectCode } : {}),
    },
  }
}

export const FINANCE_CONFIGURATIONS: Register = {
  path: 'finance-configurations',
  title: 'Finance configuration',
  add: 'Add configuration',
  noun: 'configuration',
  columns: [
    { label: 'Configuration', text: (r) => str(r, 'label'), sub: (r) => str(r, 'code') },
    { label: 'Value', text: (r) => orDash(str(r, 'value')) },
    { label: 'Scope', text: (r) => labelOf(SCOPE, str(r, 'scope')) },
    { label: 'Owner', text: (r) => orDash(str(r, 'owner')) },
    {
      label: 'Status',
      text: (r) => labelOf(CONFIG_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'key', label: 'Configuration', type: 'select', options: FINANCE_KEY, required: true },
    {
      key: 'label',
      label: 'Label',
      type: 'text',
      required: true,
      max: 120,
      help: 'As shown in the register, e.g. "Currency".',
    },
    {
      key: 'value',
      label: 'Value',
      type: 'text',
      required: true,
      max: 120,
      help: 'Currency is a three-letter code (INR); a financial year fits 7 characters (2026-27).',
    },
    { key: 'scope', label: 'Scope', type: 'select', options: SCOPE, required: true },
    { key: 'owner', label: 'Owner', type: 'text', max: 120 },
    { key: 'effective_date', label: 'Effective date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: CONFIG_STATUS, required: true },
    { key: 'remarks', label: 'Remarks', type: 'textarea' },
  ],
  statuses: CONFIG_STATUS,
  defaults: { scope: 'project', status: 'draft' },
}
