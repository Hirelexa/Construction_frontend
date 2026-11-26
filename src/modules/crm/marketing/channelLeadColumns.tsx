import { orDash } from '../sales/components/orDash'
import { isServerId } from '../sales/leadsApi'
import type { ColumnDef } from '../sales/list/listTypes'
import { leadColumns, type Ctx } from '../sales/pages/leadConfig'
import type { LeadRow } from '../sales/services/leadService'
import { getDb } from '../sales/store'

/**
 * The columns a channel's lead table offers, in this order, under these names. They are the Sales
 * lead columns (same cells, same links), plus the few Sales does not have.
 */
const ORDER: readonly [id: string, header: string][] = [
  ['name', 'Name'],
  ['leadId', 'Lead ID'],
  ['email', 'Email'],
  ['countryCode', 'Country Code'],
  ['phone', 'Phone Number'],
  ['mobile', 'Phone Number With Country Code'],
  ['source', 'Source'],
  ['subSource', 'Sub Source'],
  ['campaign', 'Campaign'],
  ['owner', 'Lead Owner'],
  ['status', 'Status'],
  ['stage', 'Stage'],
  ['qualification', 'Qualification Status'],
  ['createdBy', 'Created By'],
  ['createdAt', 'Created Date'],
  ['notes', 'Notes Count'],
  ['duplicates', 'Duplicate Count'],
  ['opps', 'Opportunities Count'],
  ['labels', 'Labels'],
  ['rating', 'Rating'],
  ['assignedAt', 'Assigned Date'],
  ['latestNote', 'Latest Note'],
  ['latestNoteAt', 'Latest Note Date'],
  ['oppCreated', 'Latest Opportunity Created Date'],
  ['oppOwner', 'Latest Opportunity Owner'],
  ['oppStatus', 'Latest Opportunity Status'],
  ['tasks', 'Tasks'],
  ['description', 'Description'],
  ['calls', 'Call Log'],
  ['referral', 'Referral Name'],
  ['lostReason', 'Lost Reason'],
  ['latestCall', 'Latest Call Log Description'],
  ['adId', 'Ad ID'],
  ['adName', 'Ad Name'],
  ['adSetId', 'Ad Set ID'],
  ['adSetName', 'Ad Set Name'],
  ['adCampaignId', 'Ad Campaign ID'],
  ['adCampaignName', 'Ad Campaign Name'],
  ['adFormId', 'Ad Form ID'],
  ['adFormName', 'Ad Form Name'],
  ['adClickId', 'Ad Click ID'],
  ['adDevice', 'Ad Device'],
  ['adMedium', 'Ad Medium'],
  ['adKeyword', 'Ad Keyword'],
  ['adPlacement', 'Ad Placement'],
  ['activityAt', 'Activity Date & Time'],
  ['svCount', 'Site Visit Completed Count'],
  ['cp', 'CP Accompanied Customer'],
  ['age', 'Age'],
  ['income', 'Annual Income'],
  ['company', 'Company'],
  ['designation', 'Designation'],
  ['actions', 'Actions'],
]

/**
 * The server's lead list carries no note, call or task counts and no latest note or call, so for a
 * lead the server holds these are unknown, not zero: they show a dash instead of a made-up number.
 */
const NOT_IN_THE_LIST = new Set([
  'notes',
  'calls',
  'latestNote',
  'latestNoteAt',
  'latestCall',
  'tasks',
])

const own = (column: ColumnDef<LeadRow>): ColumnDef<LeadRow> => ({
  ...column,
  text: (r) => (isServerId(r.id) ? '' : column.text(r)),
  render: (r) => (isServerId(r.id) ? orDash('') : column.render(r)),
})

const extra = (id: string, header: string, text: (r: LeadRow) => string): ColumnDef<LeadRow> => ({
  id,
  header,
  text,
  defaultVisible: true,
  render: (r) => orDash(text(r)),
})

export function channelLeadColumns(ctx: Ctx): ColumnDef<LeadRow>[] {
  const sales = new Map(leadColumns(ctx).map((c) => [c.id, c]))
  const added: Record<string, ColumnDef<LeadRow>> = {
    countryCode: extra('countryCode', 'Country Code', (r) => r.countryCode),
    phone: extra('phone', 'Phone Number', (r) => r.mobile),
    duplicates: extra('duplicates', 'Duplicate Count', (r) => String(r.duplicateCount)),
    tasks: extra('tasks', 'Tasks', (r) =>
      String(getDb().tasks.filter((t) => t.entityId === r.id).length),
    ),
  }
  return ORDER.map(([id, header]) => {
    const found = added[id] ?? sales.get(id)
    if (!found) throw new Error(`No lead column called ${id}`)
    // Every column is shown until the person unticks some in Columns.
    const named = { ...found, header, defaultVisible: true }
    return NOT_IN_THE_LIST.has(id) ? own(named) : named
  })
}
