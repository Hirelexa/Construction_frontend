/**
 * The registers of the Project foundation (land, legal, approvals), described once. A register is
 * a table with a search, a status filter and a drawer to add or change a record; the table, the
 * drawer and the export are all built from these descriptions.
 */
import type { BadgeTone } from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import type { Row } from './foundationApi'

export type Option = readonly [value: string, label: string]

export type FieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'textarea'
  | 'parcel'
  | 'approval'
  | 'tower'
  | 'role'
  | 'member'
  | 'employee'
  | 'workflow'

export type Field = {
  key: string
  label: string
  type: FieldType
  options?: readonly Option[]
  required?: boolean
  max?: number
  /** Shown under the box. */
  help?: string
  /** For `number`: the box is an amount or a percentage, shown with this prefix or suffix. */
  unit?: string
}

/**
 * The parcels, approvals and (for the floors of a building) towers a record may point at, for their
 * drop-downs and their labels.
 */
export type Context = {
  parcels: Row[]
  approvals: Row[]
  towers?: Row[]
  /** For the project team: the roles, the people on the team and the employees to choose from. */
  roles?: Row[]
  members?: Row[]
  employees?: Row[]
  /** For the approval levels: the workflows a level may belong to. */
  workflows?: Row[]
}

export type Column = {
  label: string
  text: (row: Row, ctx: Context) => string
  /** A second, smaller line under the first. */
  sub?: (row: Row, ctx: Context) => string
  /** Drawn as a status pill; its tone follows the value. */
  status?: (row: Row) => string
}

export type Register = {
  path: string
  title: string
  /** "Add parcel" */
  add: string
  /** What one record is called in messages: "parcel". */
  noun: string
  columns: readonly Column[]
  fields: readonly Field[]
  /** The statuses the filter offers. */
  statuses?: readonly Option[]
  /** The status column of the table is filtered by this value. */
  defaults?: Record<string, string>
  /** Read-only lines the drawer shows above the form for a saved record (what the server derived). */
  info?: (row: Row) => readonly (readonly [label: string, value: string])[]
}

const str = (row: Row, key: string): string => {
  const value = row[key]
  return value === null || value === undefined ? '' : String(value)
}

export const labelOf = (options: readonly Option[] | undefined, value: string): string =>
  options?.find(([v]) => v === value)?.[1] ?? value

const day = (row: Row, key: string): string => (str(row, key) ? fmtDayYear(str(row, key)) : '—')
const orDash = (text: string): string => text || '—'

/** `48` hours as `2 days`, `36` as `36 hours`: the wait a workflow allows a level. */
export function slaText(hours: number): string {
  if (hours >= 24 && hours % 24 === 0) {
    const days = hours / 24
    return `${days} ${days === 1 ? 'day' : 'days'}`
  }
  return `${hours} ${hours === 1 ? 'hour' : 'hours'}`
}

/** `8500.00` as `8,500` and `7350.5` as `7,350.5`, the way areas and amounts are read in India. */
export function number(text: string): string {
  const value = Number(text)
  if (!Number.isFinite(value)) return text
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

// --- The fixed choices (the values are the server's) ------------------------------------------

export const REVIEW_STATUS: readonly Option[] = [
  ['verified', 'Verified'],
  ['approved', 'Approved'],
  ['under_review', 'Under review'],
  ['pending', 'Pending'],
  ['correction_required', 'Correction required'],
]
const ACQUISITION: readonly Option[] = [
  ['purchase', 'Purchase'],
  ['joint_development', 'Joint development'],
  ['lease', 'Lease'],
  ['inheritance', 'Inheritance'],
  ['other', 'Other'],
]
const ENCUMBRANCE: readonly Option[] = [
  ['clear', 'Clear'],
  ['restricted', 'Restricted'],
  ['under_review', 'Under review'],
]
const CONVERSION: readonly Option[] = [
  ['approved', 'Approved'],
  ['pending', 'Pending'],
  ['not_applicable', 'Not applicable'],
]
const OWNERSHIP: readonly Option[] = [
  ['individual', 'Individual'],
  ['joint', 'Joint'],
  ['corporate', 'Corporate'],
]
const SETTLEMENT: readonly Option[] = [
  ['pending', 'Pending'],
  ['settled', 'Settled'],
]
const CONSIDERATION: readonly Option[] = [
  ['cash', 'Cash'],
  ['area_share', 'Area share'],
  ['revenue_share', 'Revenue share'],
  ['hybrid', 'Hybrid'],
]
const LAND_DOCUMENTS: readonly Option[] = [
  ['title_deed', 'Title deed'],
  ['sale_deed', 'Sale deed'],
  ['encumbrance_certificate', 'Encumbrance certificate'],
  ['survey_plan', 'Survey plan'],
  ['mutation_record', 'Mutation record'],
  ['development_agreement', 'Development agreement'],
  ['power_of_attorney', 'Power of attorney'],
  ['land_conversion_approval', 'Land conversion approval'],
  ['property_tax', 'Property tax'],
  ['legal_opinion', 'Legal opinion'],
]
const CONFIDENTIALITY: readonly Option[] = [
  ['internal', 'Internal'],
  ['restricted', 'Restricted'],
  ['confidential', 'Confidential'],
]
const RISK_TYPE: readonly Option[] = [
  ['encumbrance', 'Encumbrance'],
  ['mortgage', 'Mortgage'],
  ['litigation', 'Litigation'],
  ['boundary_query', 'Boundary query'],
  ['other', 'Other'],
]
const LEVEL: readonly Option[] = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
]
const RISK_STATUS: readonly Option[] = [
  ['open', 'Open'],
  ['under_review', 'Under review'],
  ['resolved', 'Resolved'],
  ['closed', 'Closed'],
]
const OBLIGATION_STATUS: readonly Option[] = [
  ['open', 'Open'],
  ['pending', 'Pending'],
  ['under_review', 'Under review'],
  ['completed', 'Completed'],
]
const APPROVAL_CATEGORY: readonly Option[] = [
  ['land', 'Land'],
  ['building', 'Building'],
  ['environment', 'Environment'],
  ['fire_safety', 'Fire safety'],
  ['aviation', 'Aviation'],
  ['rera', 'RERA'],
  ['utilities', 'Utilities'],
  ['occupancy', 'Occupancy'],
]
const APPLICABILITY: readonly Option[] = [
  ['required', 'Required'],
  ['not_required', 'Not required'],
  ['under_assessment', 'Under assessment'],
]
const APPROVAL_STATUS: readonly Option[] = [
  ['not_started', 'Not started'],
  ['pending', 'Pending'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
  ['correction_required', 'Correction required'],
]
const AREA_STATUS: readonly Option[] = [
  ['draft', 'Draft'],
  ['under_review', 'Under review'],
  ['approved', 'Approved'],
]
const FOLLOW_UP_STATUS: readonly Option[] = [
  ['open', 'Open'],
  ['pending', 'Pending'],
  ['done', 'Done'],
]

/** The colour of a status pill. */
export function toneOf(value: string): BadgeTone {
  if (
    [
      'verified',
      'approved',
      'completed',
      'done',
      'resolved',
      'closed',
      'settled',
      'clear',
      'low',
      'active',
      'assigned',
    ].includes(value)
  )
    return 'success'
  if (
    ['pending', 'under_review', 'open', 'under_assessment', 'medium', 'restricted'].includes(value)
  )
    return 'warning'
  if (['correction_required', 'high'].includes(value)) return 'danger'
  return 'neutral'
}

// --- Labels of the records a row points at ----------------------------------------------------

export const parcelLabel = (row: Row | undefined): string =>
  row ? `${str(row, 'code')} • ${str(row, 'survey_number')}` : '—'

const parcelOf = (row: Row, ctx: Context): string =>
  str(row, 'parcel_id') ? parcelLabel(ctx.parcels.find((p) => p.id === row.parcel_id)) : '—'

const approvalOf = (row: Row, ctx: Context): string => {
  const found = ctx.approvals.find((a) => a.id === row.approval_id)
  return found ? `${str(found, 'code')} • ${str(found, 'name')}` : '—'
}

// --- The registers ----------------------------------------------------------------------------

export const PARCELS: Register = {
  path: 'land-parcels',
  title: 'Land parcels',
  add: 'Add parcel',
  noun: 'parcel',
  statuses: REVIEW_STATUS,
  defaults: {
    acquisition_type: 'purchase',
    title_status: 'pending',
    encumbrance_status: 'clear',
    conversion_status: 'pending',
  },
  columns: [
    {
      label: 'Parcel / survey no.',
      text: (r) => str(r, 'code'),
      sub: (r) => [str(r, 'survey_number'), str(r, 'village')].filter(Boolean).join(' • '),
    },
    { label: 'Area (sq m)', text: (r) => number(str(r, 'area_sqm')) },
    { label: 'Acquisition', text: (r) => labelOf(ACQUISITION, str(r, 'acquisition_type')) },
    { label: 'Registration', text: (r) => orDash(str(r, 'registration_number')) },
    {
      label: 'Title status',
      text: (r) => labelOf(REVIEW_STATUS, str(r, 'title_status')),
      status: (r) => str(r, 'title_status'),
    },
  ],
  fields: [
    { key: 'survey_number', label: 'Survey number', type: 'text', required: true, max: 60 },
    { key: 'village', label: 'Village / Mandal', type: 'text', max: 120 },
    { key: 'area_sqm', label: 'Area (sq m)', type: 'number', required: true },
    { key: 'net_developable_sqm', label: 'Net developable area (sq m)', type: 'number' },
    {
      key: 'acquisition_type',
      label: 'Acquisition',
      type: 'select',
      options: ACQUISITION,
      required: true,
    },
    { key: 'acquisition_date', label: 'Acquisition date', type: 'date' },
    { key: 'acquisition_cost', label: 'Acquisition cost (₹)', type: 'number' },
    { key: 'registration_number', label: 'Registration number', type: 'text', max: 60 },
    { key: 'title_status', label: 'Title status', type: 'select', options: REVIEW_STATUS },
    {
      key: 'encumbrance_status',
      label: 'Encumbrance status',
      type: 'select',
      options: ENCUMBRANCE,
    },
    {
      key: 'conversion_status',
      label: 'Land conversion status',
      type: 'select',
      options: CONVERSION,
    },
    { key: 'boundary_north', label: 'North boundary', type: 'text', max: 200 },
    { key: 'boundary_south', label: 'South boundary', type: 'text', max: 200 },
    { key: 'boundary_east', label: 'East boundary', type: 'text', max: 200 },
    { key: 'boundary_west', label: 'West boundary', type: 'text', max: 200 },
  ],
}

export const OWNERS: Register = {
  path: 'land-owners',
  title: 'Ownership',
  add: 'Add owner',
  noun: 'owner',
  statuses: SETTLEMENT,
  defaults: { ownership_type: 'individual', settlement_status: 'pending' },
  columns: [
    { label: 'Owner / entity', text: (r) => str(r, 'name'), sub: (r) => str(r, 'code') },
    { label: 'Parcel', text: parcelOf },
    { label: 'Ownership type', text: (r) => labelOf(OWNERSHIP, str(r, 'ownership_type')) },
    { label: 'Share', text: (r) => `${number(str(r, 'share_percent'))}%` },
    {
      label: 'Settlement',
      text: (r) => labelOf(SETTLEMENT, str(r, 'settlement_status')),
      status: (r) => str(r, 'settlement_status'),
    },
  ],
  fields: [
    { key: 'name', label: 'Owner / entity', type: 'text', required: true, max: 120 },
    { key: 'parcel_id', label: 'Parcel', type: 'parcel', required: true },
    {
      key: 'ownership_type',
      label: 'Ownership type',
      type: 'select',
      options: OWNERSHIP,
      required: true,
    },
    {
      key: 'share_percent',
      label: 'Share (%)',
      type: 'number',
      required: true,
      help: 'The owners of a parcel hold 100% between them.',
    },
    { key: 'settlement_status', label: 'Settlement', type: 'select', options: SETTLEMENT },
    { key: 'contact', label: 'Authorized contact', type: 'text', max: 120 },
    { key: 'ownership_document', label: 'Ownership document', type: 'text', max: 200 },
    { key: 'development_agreement', label: 'Development agreement', type: 'text', max: 120 },
    {
      key: 'consideration_type',
      label: 'Consideration type',
      type: 'select',
      options: CONSIDERATION,
    },
    { key: 'allocation_note', label: 'Landowner area / units', type: 'text', max: 60 },
  ],
}

export const LAND_DOCS: Register = {
  path: 'land-documents',
  title: 'Land documents',
  add: 'Add document',
  noun: 'document',
  statuses: REVIEW_STATUS,
  defaults: { category: 'title_deed', version: 'v1', status: 'pending' },
  columns: [
    {
      label: 'Document / category',
      text: (r) => str(r, 'title'),
      sub: (r) => labelOf(LAND_DOCUMENTS, str(r, 'category')),
    },
    { label: 'Parcel', text: parcelOf },
    { label: 'Version', text: (r) => str(r, 'version') },
    { label: 'Effective date', text: (r) => day(r, 'effective_date') },
    {
      label: 'Status',
      text: (r) => labelOf(REVIEW_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'title', label: 'Document', type: 'text', required: true, max: 160 },
    {
      key: 'category',
      label: 'Document category',
      type: 'select',
      options: LAND_DOCUMENTS,
      required: true,
    },
    { key: 'parcel_id', label: 'Parcel', type: 'parcel' },
    { key: 'version', label: 'Version', type: 'text', required: true, max: 40 },
    { key: 'effective_date', label: 'Effective date', type: 'date' },
    { key: 'expiry_date', label: 'Expiry date', type: 'date' },
    { key: 'file_reference', label: 'File reference', type: 'text', max: 200 },
    { key: 'responsible_person', label: 'Responsible person', type: 'text', max: 120 },
    { key: 'status', label: 'Status', type: 'select', options: REVIEW_STATUS },
  ],
}

export const LEGAL_RECORDS: Register = {
  path: 'legal-records',
  title: 'Legal register',
  add: 'Add legal record',
  noun: 'legal record',
  statuses: REVIEW_STATUS,
  defaults: { version: 'v1', status: 'pending', confidentiality: 'internal' },
  columns: [
    { label: 'Document / record', text: (r) => str(r, 'title'), sub: (r) => str(r, 'code') },
    { label: 'Category', text: (r) => str(r, 'category') },
    { label: 'Version', text: (r) => str(r, 'version') },
    { label: 'Owner', text: (r) => orDash(str(r, 'owner')) },
    {
      label: 'Status',
      text: (r) => labelOf(REVIEW_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'title', label: 'Document / record', type: 'text', required: true, max: 160 },
    { key: 'category', label: 'Category', type: 'text', required: true, max: 60 },
    { key: 'version', label: 'Version', type: 'text', required: true, max: 40 },
    { key: 'owner', label: 'Owner', type: 'text', max: 120 },
    { key: 'status', label: 'Status', type: 'select', options: REVIEW_STATUS },
    { key: 'confidentiality', label: 'Confidentiality', type: 'select', options: CONFIDENTIALITY },
    { key: 'effective_date', label: 'Effective date', type: 'date' },
    { key: 'expiry_date', label: 'Expiry date', type: 'date' },
    { key: 'file_reference', label: 'File reference', type: 'text', max: 200 },
    { key: 'observations', label: 'Observations', type: 'textarea', max: 4000 },
    { key: 'approval_history', label: 'Approval history', type: 'textarea', max: 500 },
  ],
}

export const LEGAL_RISKS: Register = {
  path: 'legal-risks',
  title: 'Litigation & encumbrances',
  add: 'Add risk',
  noun: 'risk',
  statuses: RISK_STATUS,
  defaults: { risk_type: 'encumbrance', risk_level: 'medium', status: 'open' },
  columns: [
    {
      label: 'Case / reference',
      text: (r) => str(r, 'title'),
      sub: (r) => str(r, 'reference') || str(r, 'code'),
    },
    { label: 'Type', text: (r) => labelOf(RISK_TYPE, str(r, 'risk_type')) },
    { label: 'Parcel', text: parcelOf },
    {
      label: 'Risk',
      text: (r) => labelOf(LEVEL, str(r, 'risk_level')),
      status: (r) => str(r, 'risk_level'),
    },
    {
      label: 'Status',
      text: (r) => labelOf(RISK_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'title', label: 'Case / description', type: 'text', required: true, max: 160 },
    { key: 'reference', label: 'Reference', type: 'text', max: 60 },
    { key: 'risk_type', label: 'Type', type: 'select', options: RISK_TYPE, required: true },
    { key: 'parcel_id', label: 'Parcel', type: 'parcel' },
    { key: 'risk_level', label: 'Risk', type: 'select', options: LEVEL },
    { key: 'status', label: 'Status', type: 'select', options: RISK_STATUS },
    { key: 'case_authority', label: 'Case authority', type: 'text', max: 120 },
    { key: 'next_review_date', label: 'Next hearing / review date', type: 'date' },
    { key: 'responsible_person', label: 'Responsible person', type: 'text', max: 120 },
    { key: 'notes', label: 'Notes', type: 'textarea', max: 4000 },
  ],
}

export const OBLIGATIONS: Register = {
  path: 'legal-obligations',
  title: 'Contract obligations',
  add: 'Add obligation',
  noun: 'obligation',
  statuses: OBLIGATION_STATUS,
  defaults: { priority: 'medium', status: 'open' },
  columns: [
    {
      label: 'Obligation / agreement',
      text: (r) => str(r, 'title'),
      sub: (r) => str(r, 'related_agreement') || str(r, 'code'),
    },
    { label: 'Responsible', text: (r) => orDash(str(r, 'responsible_person')) },
    { label: 'Due date', text: (r) => day(r, 'due_date') },
    {
      label: 'Priority',
      text: (r) => labelOf(LEVEL, str(r, 'priority')),
      status: (r) => str(r, 'priority'),
    },
    {
      label: 'Status',
      text: (r) => labelOf(OBLIGATION_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'title', label: 'Obligation', type: 'text', required: true, max: 160 },
    { key: 'related_agreement', label: 'Related agreement', type: 'text', max: 120 },
    { key: 'responsible_person', label: 'Responsible person', type: 'text', max: 120 },
    { key: 'due_date', label: 'Due date', type: 'date' },
    { key: 'priority', label: 'Priority', type: 'select', options: LEVEL },
    { key: 'status', label: 'Status', type: 'select', options: OBLIGATION_STATUS },
    { key: 'effective_date', label: 'Effective date', type: 'date' },
    { key: 'deliverable_details', label: 'Deliverable details', type: 'textarea', max: 4000 },
  ],
}

export const APPROVALS: Register = {
  path: 'approvals',
  title: 'Approval tracker',
  add: 'Add approval',
  noun: 'approval',
  statuses: APPROVAL_STATUS,
  defaults: { category: 'land', applicability: 'required', status: 'not_started' },
  columns: [
    { label: 'Approval / reference', text: (r) => str(r, 'name'), sub: (r) => str(r, 'code') },
    { label: 'Authority', text: (r) => str(r, 'authority') },
    { label: 'Applicability', text: (r) => labelOf(APPLICABILITY, str(r, 'applicability')) },
    { label: 'Target date', text: (r) => day(r, 'target_date') },
    {
      label: 'Status',
      text: (r) => labelOf(APPROVAL_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'name', label: 'Approval', type: 'text', required: true, max: 160 },
    { key: 'authority', label: 'Authority', type: 'text', required: true, max: 120 },
    {
      key: 'category',
      label: 'Category',
      type: 'select',
      options: APPROVAL_CATEGORY,
      required: true,
    },
    { key: 'applicability', label: 'Applicability', type: 'select', options: APPLICABILITY },
    { key: 'target_date', label: 'Target date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: APPROVAL_STATUS },
    { key: 'application_number', label: 'Application number', type: 'text', max: 60 },
    { key: 'application_date', label: 'Application date', type: 'date' },
    { key: 'government_fee', label: 'Government fee (₹)', type: 'number' },
    { key: 'approval_date', label: 'Approval date', type: 'date' },
    { key: 'expiry_date', label: 'Expiry date', type: 'date' },
    { key: 'liaison_officer', label: 'Assigned liaison officer', type: 'text', max: 120 },
    { key: 'supporting_documents', label: 'Supporting documents', type: 'text', max: 300 },
    { key: 'remarks', label: 'Remarks', type: 'textarea', max: 4000 },
  ],
}

export const FOLLOW_UPS: Register = {
  path: 'approval-follow-ups',
  title: 'Follow-ups',
  add: 'Add follow-up',
  noun: 'follow-up',
  statuses: FOLLOW_UP_STATUS,
  defaults: { status: 'open' },
  columns: [
    { label: 'Follow-up / reference', text: (r) => str(r, 'title'), sub: (r) => str(r, 'code') },
    { label: 'Approval', text: approvalOf },
    { label: 'Owner', text: (r) => orDash(str(r, 'owner')) },
    { label: 'Due date', text: (r) => day(r, 'due_date') },
    {
      label: 'Status',
      text: (r) => labelOf(FOLLOW_UP_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'title', label: 'Follow-up', type: 'text', required: true, max: 160 },
    { key: 'approval_id', label: 'Approval', type: 'approval', required: true },
    { key: 'owner', label: 'Owner', type: 'text', max: 120 },
    { key: 'due_date', label: 'Due date', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: FOLLOW_UP_STATUS },
    { key: 'communication_date', label: 'Communication date', type: 'date' },
    { key: 'remarks', label: 'Remarks', type: 'textarea', max: 4000 },
  ],
}

/** A signed amount of area: `250` as `+250`, `-12.5` as `-12.5`, nothing as a dash. */
const variance = (text: string): string => {
  if (text === '') return '—'
  const value = Number(text)
  return value > 0 ? `+${number(text)}` : number(text)
}

const FLOOR_TYPES: readonly Option[] = [
  ['residential', 'Residential'],
  ['parking', 'Parking'],
  ['podium', 'Podium'],
  ['commercial', 'Commercial'],
  ['service', 'Service'],
  ['refuge', 'Refuge'],
  ['amenity', 'Amenity'],
  ['terrace', 'Terrace'],
]

const towerOf = (row: Row, ctx: Context): string =>
  (ctx.towers ?? []).find((t) => t.id === row.tower_id)?.name?.toString() ?? '—'

/** The floors of each building: what each floor is, its area, height and flats. */
export const FLOOR_CONFIGURATION: Register = {
  path: 'floor-configuration',
  title: 'Floor configuration',
  add: 'Add floor',
  noun: 'floor',
  statuses: AREA_STATUS,
  defaults: { status: 'draft' },
  columns: [
    { label: 'Floor / code', text: (r) => str(r, 'name'), sub: (r) => str(r, 'code') },
    { label: 'Tower', text: towerOf },
    { label: 'Floor type', text: (r) => labelOf(FLOOR_TYPES, str(r, 'floor_type')) },
    {
      label: 'Floor area',
      text: (r) => (str(r, 'area_sqm') ? `${number(str(r, 'area_sqm'))} sq m` : '—'),
    },
    { label: 'Flats', text: (r) => str(r, 'unit_count') || '—' },
    {
      label: 'Status',
      text: (r) => labelOf(AREA_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'tower_id', label: 'Tower', type: 'tower', required: true },
    {
      key: 'name',
      label: 'Floor',
      type: 'text',
      required: true,
      max: 80,
      help: 'For example: Ground floor',
    },
    {
      key: 'floor_type',
      label: 'Floor type',
      type: 'select',
      required: true,
      options: FLOOR_TYPES,
    },
    { key: 'area_sqm', label: 'Floor area (sq m)', type: 'number' },
    { key: 'height_m', label: 'Floor height (m)', type: 'number' },
    {
      key: 'unit_count',
      label: 'Flats on this floor',
      type: 'number',
      help: 'A whole number; leave empty for none',
    },
    { key: 'drawing_reference', label: 'Floor drawing reference', type: 'text', max: 120 },
    { key: 'status', label: 'Status', type: 'select', options: AREA_STATUS },
    { key: 'remarks', label: 'Remarks', type: 'textarea', max: 4000 },
  ],
}

export const AREA_STATEMENT: Register = {
  path: 'area-statement',
  title: 'Area statement',
  add: 'Add area line',
  noun: 'area line',
  statuses: AREA_STATUS,
  defaults: { status: 'draft' },
  columns: [
    { label: 'Area classification', text: (r) => str(r, 'name'), sub: (r) => str(r, 'basis') },
    {
      label: 'Approved (sq m)',
      text: (r) => (str(r, 'approved_sqm') ? number(str(r, 'approved_sqm')) : '—'),
    },
    { label: 'Proposed (sq m)', text: (r) => number(str(r, 'proposed_sqm')) },
    { label: 'Variance', text: (r) => variance(str(r, 'variance_sqm')) },
    {
      label: 'Status',
      text: (r) => labelOf(AREA_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'name', label: 'Area classification', type: 'text', required: true, max: 120 },
    { key: 'basis', label: 'Basis', type: 'text', max: 160, help: 'For example: Land baseline' },
    { key: 'approved_sqm', label: 'Approved area (sq m)', type: 'number' },
    { key: 'proposed_sqm', label: 'Proposed area (sq m)', type: 'number', required: true },
    { key: 'status', label: 'Status', type: 'select', options: AREA_STATUS },
    { key: 'remarks', label: 'Remarks', type: 'textarea', max: 4000 },
  ],
}

// --- Project Team -----------------------------------------------------------------------------

const MEMBER_STATUS: readonly Option[] = [
  ['active', 'Active'],
  ['inactive', 'Inactive'],
]
const YES_NO: readonly Option[] = [
  ['true', 'Yes'],
  ['false', 'No'],
]

/** The roles the project needs filled; each one is vacant while nobody active holds it. */
export const TEAM_ROLES: Register = {
  path: 'team-roles',
  title: 'Project roles',
  add: 'Add role',
  noun: 'role',
  defaults: { required: 'true' },
  columns: [
    { label: 'Role', text: (r) => str(r, 'name'), sub: (r) => orDash(str(r, 'department')) },
    {
      label: 'Required',
      text: (r) => (str(r, 'required') === 'true' ? 'Yes' : 'No'),
    },
    {
      label: 'Held by',
      text: (r) => {
        const n = Number(str(r, 'active_members'))
        return n === 0 ? 'Vacant' : `${n} ${n === 1 ? 'person' : 'people'}`
      },
    },
    { label: 'About', text: (r) => orDash(str(r, 'description')) },
  ],
  fields: [
    { key: 'name', label: 'Role', type: 'text', required: true, max: 60 },
    { key: 'department', label: 'Department', type: 'text', max: 60 },
    {
      key: 'required',
      label: 'Must be filled',
      type: 'select',
      options: YES_NO,
      required: true,
      help: 'A required role counts as vacant until someone active holds it.',
    },
    { key: 'description', label: 'What the role does', type: 'textarea', max: 300 },
  ],
}

const memberName = (row: Row): string => str(row, 'employee_name') || '—'

/** The people on the project: an employee (the HRMS keeps the record) holding a role. */
export const TEAM_MEMBERS: Register = {
  path: 'team-members',
  title: 'Team roster',
  add: 'Assign member',
  noun: 'member',
  statuses: MEMBER_STATUS,
  defaults: { status: 'active', allocation_percent: '100' },
  info: (r) => [
    ['Reference / detail', orDash(str(r, 'employee_code'))],
    ['Department', orDash(str(r, 'department'))],
    ['Across all projects', `${number(str(r, 'total_allocation_percent') || '0')}%`],
  ],
  columns: [
    { label: 'Member / employee', text: memberName, sub: (r) => str(r, 'employee_code') },
    { label: 'Role', text: (r) => orDash(str(r, 'role_name')) },
    { label: 'Department', text: (r) => orDash(str(r, 'department')) },
    {
      label: 'Allocation',
      text: (r) => `${number(str(r, 'allocation_percent'))}%`,
      sub: (r) => {
        const total = Number(str(r, 'total_allocation_percent'))
        return total > 100 ? `${number(String(total))}% across projects — over 100%` : ''
      },
    },
    {
      label: 'Status',
      text: (r) => labelOf(MEMBER_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'employee_id', label: 'Member / employee', type: 'employee', required: true },
    { key: 'role_id', label: 'Role', type: 'role', required: true },
    {
      key: 'allocation_percent',
      label: 'Allocation (%)',
      type: 'number',
      required: true,
      unit: '%',
      help: 'Their share of the working time on this project.',
    },
    { key: 'status', label: 'Status', type: 'select', options: MEMBER_STATUS, required: true },
    { key: 'start_date', label: 'Start date', type: 'date' },
    { key: 'end_date', label: 'End date', type: 'date' },
    { key: 'reports_to_id', label: 'Reporting manager', type: 'member' },
    { key: 'access_scope', label: 'Access scope', type: 'text', max: 120 },
    { key: 'responsibilities', label: 'Responsibilities', type: 'textarea', max: 4000 },
  ],
}

const roleCell = (row: Row, key: string): string => orDash(str(row, key))

/** Who is Responsible, Accountable, Consulted and Informed for each process, as roles. */
const COVERAGE: readonly Option[] = [
  ['assigned', 'Assigned'],
  ['pending', 'Pending'],
]

export const TEAM_RESPONSIBILITIES: Register = {
  path: 'team-responsibilities',
  title: 'Responsibility matrix',
  add: 'Add responsibility',
  noun: 'responsibility',
  statuses: COVERAGE,
  columns: [
    {
      label: 'Process / responsibility',
      text: (r) => str(r, 'process'),
      sub: (r) => str(r, 'area'),
    },
    { label: 'Responsible', text: (r) => roleCell(r, 'responsible_name') },
    { label: 'Accountable', text: (r) => roleCell(r, 'accountable_name') },
    { label: 'Consulted', text: (r) => roleCell(r, 'consulted_name') },
    { label: 'Informed', text: (r) => roleCell(r, 'informed_name') },
    {
      label: 'Status',
      text: (r) => (str(r, 'status') === 'assigned' ? 'Assigned' : 'Pending'),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'process', label: 'Process / responsibility', type: 'text', required: true, max: 160 },
    { key: 'area', label: 'Area', type: 'text', max: 120 },
    { key: 'responsible_id', label: 'Responsible', type: 'role', required: true },
    { key: 'accountable_id', label: 'Accountable', type: 'role', required: true },
    { key: 'consulted_id', label: 'Consulted', type: 'role' },
    { key: 'informed_id', label: 'Informed', type: 'role' },
    { key: 'delegation_rules', label: 'Delegation rules', type: 'textarea', max: 4000 },
  ],
}

// --- Workflow & Approvals ---------------------------------------------------------------------

export const SUBJECT_TYPES: readonly Option[] = [
  ['project_activation', 'Project activation'],
  ['legal_clearance', 'Legal clearance'],
  ['area_baseline', 'Area baseline'],
  ['design_freeze', 'Design freeze'],
  ['budget_approval', 'Budget approval'],
]
const WORKFLOW_STATUS: readonly Option[] = [
  ['active', 'Active'],
  ['draft', 'Draft'],
]
const ENABLED: readonly Option[] = [
  ['true', 'Enabled'],
  ['false', 'Disabled'],
]

/** How each kind of request is approved: the route through the project's roles, and the time. */
export const WORKFLOWS: Register = {
  path: 'approval-workflows',
  title: 'Workflow register',
  add: 'Add workflow',
  noun: 'workflow',
  statuses: WORKFLOW_STATUS,
  defaults: { status: 'draft', sla_hours: '48', return_for_correction: 'true' },
  info: (r) => [
    ['Approval route', orDash(str(r, 'route'))],
    ['Approval levels', str(r, 'levels') || '0'],
    ['Escalation role', orDash(str(r, 'escalation_role_name'))],
  ],
  columns: [
    { label: 'Workflow / code', text: (r) => str(r, 'name'), sub: (r) => str(r, 'code') },
    {
      label: 'Source module',
      text: (r) =>
        orDash(str(r, 'source_module') || labelOf(SUBJECT_TYPES, str(r, 'subject_type'))),
    },
    {
      label: 'Approval route',
      text: (r) => orDash(str(r, 'route')),
      sub: (r) => (Number(str(r, 'levels')) === 0 ? 'No levels yet' : ''),
    },
    { label: 'SLA', text: (r) => slaText(Number(str(r, 'sla_hours'))) },
    {
      label: 'Status',
      text: (r) => labelOf(WORKFLOW_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'name', label: 'Workflow', type: 'text', required: true, max: 120 },
    {
      key: 'subject_type',
      label: 'Approves',
      type: 'select',
      options: SUBJECT_TYPES,
      required: true,
    },
    { key: 'source_module', label: 'Source module', type: 'text', max: 60 },
    { key: 'trigger_event', label: 'Trigger event', type: 'text', max: 160 },
    {
      key: 'sla_hours',
      label: 'SLA (hours)',
      type: 'number',
      required: true,
      help: 'Whole hours a level may wait before the request is escalated.',
    },
    { key: 'escalation_role_id', label: 'Escalation role', type: 'role' },
    {
      key: 'return_for_correction',
      label: 'Return for correction',
      type: 'select',
      options: ENABLED,
      required: true,
    },
    { key: 'status', label: 'Status', type: 'select', options: WORKFLOW_STATUS, required: true },
    { key: 'required_attachments', label: 'Required attachments', type: 'text', max: 300 },
    { key: 'conditions', label: 'Conditions', type: 'textarea', max: 4000 },
  ],
}

/** The steps of a workflow: which role approves each one, and who steps in when it is late. */
export const LEVELS: Register = {
  path: 'approval-levels',
  title: 'Approval levels',
  add: 'Add approval level',
  noun: 'level',
  defaults: { comment_required: 'false', level_order: '1' },
  columns: [
    { label: 'Level / rule', text: (r) => str(r, 'label'), sub: (r) => str(r, 'workflow_code') },
    { label: 'Workflow', text: (r) => orDash(str(r, 'workflow_name')) },
    {
      label: 'Approver',
      text: (r) => orDash(str(r, 'approver_name')),
      sub: (r) => (str(r, 'alternate_name') ? `Alternate: ${str(r, 'alternate_name')}` : ''),
    },
    { label: 'Condition', text: (r) => orDash(str(r, 'condition')) },
    {
      label: 'Status',
      text: (r) => labelOf(WORKFLOW_STATUS, str(r, 'status')),
      status: (r) => str(r, 'status'),
    },
  ],
  fields: [
    { key: 'workflow_id', label: 'Workflow', type: 'workflow', required: true },
    {
      key: 'level_order',
      label: 'Level',
      type: 'number',
      required: true,
      help: 'The order of the step: 1 decides first.',
    },
    { key: 'name', label: 'Level name', type: 'text', required: true, max: 80 },
    { key: 'approver_role_id', label: 'Approver role', type: 'role', required: true },
    {
      key: 'alternate_role_id',
      label: 'Alternate approver (role)',
      type: 'role',
      help: 'Choose a role or a person as the alternate, not both.',
    },
    { key: 'alternate_employee_id', label: 'Alternate approver (person)', type: 'employee' },
    { key: 'condition', label: 'Condition', type: 'text', max: 200 },
    {
      key: 'escalation_hours',
      label: 'Escalation time (hours)',
      type: 'number',
      help: 'Leave empty to use the workflow’s SLA.',
    },
    {
      key: 'comment_required',
      label: 'Comment required',
      type: 'select',
      options: YES_NO,
      required: true,
    },
  ],
}
