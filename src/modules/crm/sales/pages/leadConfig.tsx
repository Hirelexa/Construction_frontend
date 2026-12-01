import { Link } from 'react-router-dom'
import { addMembers, addedMessage, type LeadList } from '@shared/api/audiences'
import { errorMessage } from '@shared/api/client'
import { SCORE_BANDS, bandTone } from '@shared/api/scoring'
import { MoreHorizontal } from 'lucide-react'
import { Badge, MenuItem, Popover } from '@shared/components'
import { inrShort } from '@shared/utils/format'
import { statusLabel, statusValue } from '@shared/utils/leadStatus'
import { PROPERTY_TYPES, PURCHASE_TIMELINES, timelineLabel } from '@shared/utils/leadPreferences'
import {
  CURRENT_USER_ID,
  DRIP_CAMPAIGNS,
  LABELS,
  LEAD_STATUSES,
  LOST_REASONS,
  QUALIFICATIONS,
  RATINGS,
  SOURCES,
  SUB_SOURCES,
} from '../constants'
import { fmtDate, fmtDateTime, nowIso, timeLeft } from '../format'
import { Chips, CountLink, NameCell, OppStatusChip, StatusChip } from '../components/cells'
import { orDash } from '../components/orDash'
import UserPicker from '../components/UserPicker'
import type { BulkAction, ColumnDef, FilterDef, TabDef } from '../list/listTypes'
import {
  bulkNote,
  bulkPatchLeads,
  deleteLeads,
  toggleFavourite,
  updateLead,
  type LeadRow,
} from '../services/leadService'
import { isServerId } from '../leadsApi'
import { DEMO_SOURCES, type SourceOptions } from '../useSourceOptions'
import { LEAD_STAGES, STAGE_TONE, leadStage } from '../stage'
import { isLive } from '../liveLeads'
import { getDb } from '../store'
import type { Label, LeadStatus, QualificationStatus } from '../types'

/** Price bands for filtering leads by budget. */
export const BUDGET_BANDS = [
  'Below ₹50 L',
  '₹50 L – ₹1 Cr',
  '₹1 Cr – ₹2 Cr',
  'Above ₹2 Cr',
  'No budget',
] as const

export function budgetBand(budget: number | undefined): string {
  if (!budget) return 'No budget'
  if (budget < 5e6) return 'Below ₹50 L'
  if (budget < 1e7) return '₹50 L – ₹1 Cr'
  if (budget <= 2e7) return '₹1 Cr – ₹2 Cr'
  return 'Above ₹2 Cr'
}

const todayStr = () => nowIso().slice(0, 10)

export const leadTabs: TabDef<LeadRow>[] = [
  { id: 'all', label: 'All Leads', locked: true, predicate: () => true },
  { id: 'favourites', label: '★ Favourites', predicate: (r) => r.isFavourite },
  { id: 'lost', label: 'Lost', predicate: (r) => r.status === 'Lost' },
  { id: 'active', label: 'Active', predicate: (r) => r.status === 'Active' },
  { id: 'interested', label: 'Interested', predicate: (r) => r.status === 'Interested' },
  {
    id: 'callback',
    label: 'Requested Callback',
    predicate: (r) => r.status === 'Requested Callback',
  },
  { id: 'junk', label: 'Junk/Invalid', predicate: (r) => r.status === 'Junk/Invalid' },
  { id: 'notcontacted', label: 'Not Contacted', predicate: (r) => r.status === 'Not Contacted' },
  {
    id: 'converted',
    label: statusLabel('Converted to Opportunity'),
    predicate: (r) => r.status === 'Converted to Opportunity',
  },
  { id: 'qualified', label: 'Qualified', predicate: (r) => r.qualificationStatus === 'Qualified' },
  { id: 'reengaged', label: 'Re-engaged', predicate: (r) => r.reEngagedCount > 0 },
  {
    id: 'followup',
    label: "Today's Follow-Up Task",
    predicate: (r) => r.nextFollowUpAt?.slice(0, 10) === todayStr(),
  },
  { id: 'ivr', label: 'IVR Missed', predicate: (r) => r.ivrMissed },
  { id: 'emailreplied', label: 'Email Replied', predicate: (r) => r.emailReplied },
]

const userNames = () => getDb().users.map((u) => u.name)

const SOURCE_KIND_LABELS: Record<string, string> = {
  digital: 'Digital',
  offline: 'Offline / Physical',
  built_in: 'Built-in',
}

function outreachSummary(r: LeadRow): string {
  const parts: string[] = []
  if (r.latestWhatsappStatus) parts.push(`WA: ${r.latestWhatsappStatus}`)
  if (r.emailReplied) parts.push('Email: replied')
  else if (r.latestEmailStatus) parts.push(`Email: ${r.latestEmailStatus}`)
  if (r.latestCallOutcome) {
    parts.push(
      `AI Call: ${r.latestCallDisposition ? r.latestCallDisposition.replace('_', ' ') : r.latestCallOutcome}`,
    )
  }
  return parts.join(' · ')
}

export function leadFilters(sources: SourceOptions = DEMO_SOURCES): FilterDef<LeadRow>[] {
  const users = userNames()
  return [
    {
      id: 'sourceKind',
      label: 'Channel Type',
      type: 'enum',
      options: ['Digital', 'Offline / Physical', 'Built-in'],
      get: (r) => (r.sourceKind ? (SOURCE_KIND_LABELS[r.sourceKind] ?? r.sourceKind) : undefined),
    },
    { id: 'source', label: 'Source', type: 'enum', options: sources.sources, get: (r) => r.source },
    {
      id: 'subSource',
      label: 'Sub Source',
      type: 'enum',
      options: [...new Set(Object.values(sources.subSources).flat())],
      get: (r) => r.subSource,
    },
    // The partners found in the leads, so only a partner who brought one can be chosen.
    { id: 'partner', label: 'Channel Partner', type: 'enum', get: (r) => r.partnerName ?? '' },
    {
      id: 'assignedTo',
      label: 'Assigned To',
      type: 'enum',
      options: users,
      get: (r) => r.ownerName,
    },
    { id: 'campaign', label: 'Campaign', type: 'text', get: (r) => r.campaign },
    {
      id: 'budget',
      label: 'Budget',
      type: 'enum',
      options: BUDGET_BANDS,
      get: (r) => budgetBand(r.budget),
    },
    {
      id: 'propertyType',
      label: 'Property type',
      type: 'enum',
      options: PROPERTY_TYPES,
      get: (r) => r.propertyTypes,
    },
    {
      id: 'timeline',
      label: 'Timeline',
      type: 'enum',
      options: PURCHASE_TIMELINES.map((t) => t.label),
      get: (r) => timelineLabel(r.purchaseTimeline) || undefined,
    },
    { id: 'city', label: 'City', type: 'enum', get: (r) => r.city },
    {
      id: 'scoreBand',
      label: 'Score band',
      type: 'enum',
      options: SCORE_BANDS,
      // Scores come from the server; the demo data has none.
      get: (r) => r.scoreBand,
    },
    {
      id: 'nri',
      label: 'NRI',
      type: 'enum',
      options: ['Yes', 'No'],
      // Known only on leads from the server; the demo data does not hold it.
      get: (r) => (r.nri === undefined ? undefined : r.nri ? 'Yes' : 'No'),
    },
    {
      id: 'createdBy',
      label: 'Created By',
      type: 'enum',
      options: users,
      get: (r) => r.createdByName,
    },
    { id: 'assignedDate', label: 'Assigned Date', type: 'date', get: (r) => r.assignedAt },
    {
      id: 'siteVisit',
      label: 'Site Visit',
      type: 'enum',
      options: ['Completed', 'Not completed'],
      get: (r) => (r.siteVisitCompletedCount > 0 ? 'Completed' : 'Not completed'),
    },
    {
      id: 'reEngaged',
      label: 'Re-engaged',
      type: 'enum',
      options: ['Yes'],
      get: (r) => (r.reEngagedCount > 0 ? 'Yes' : undefined),
    },
    { id: 'referral', label: 'Referral Name', type: 'text', get: (r) => r.referralName },
    {
      id: 'followUpTask',
      label: 'Follow-Up Task',
      type: 'enum',
      options: ['Yes', 'No'],
      get: (r) => (r.nextFollowUpAt ? 'Yes' : 'No'),
    },
    {
      id: 'followUpDate',
      label: 'Follow-Up Task Date',
      type: 'date',
      get: (r) => r.nextFollowUpAt,
    },
    {
      id: 'countryCode',
      label: 'Country Code',
      type: 'enum',
      options: ['+91'],
      get: (r) => r.countryCode,
    },
    {
      id: 'emailReplied',
      label: 'Email Replied',
      type: 'enum',
      options: ['Yes'],
      get: (r) => (r.emailReplied ? 'Yes' : undefined),
    },
    {
      id: 'cp',
      label: 'CP Accompanied Customer',
      type: 'text',
      get: (r) => r.cpAccompaniedCustomer,
    },
    { id: 'createdDate', label: 'Created Date', type: 'date', get: (r) => r.createdAt },
    { id: 'sourceUpdated', label: 'Source Updated', type: 'date', get: (r) => r.sourceUpdatedAt },
    {
      id: 'favourite',
      label: 'Favourite',
      type: 'enum',
      options: ['Yes', 'No'],
      get: (r) => (r.isFavourite ? 'Yes' : 'No'),
    },
    { id: 'activityDate', label: 'Activity Date', type: 'date', get: (r) => r.activityAt },
    {
      id: 'status',
      label: 'Status',
      type: 'enum',
      options: LEAD_STATUSES.map(statusLabel),
      get: (r) => statusLabel(r.status),
    },
    { id: 'stage', label: 'Stage', type: 'enum', options: LEAD_STAGES, get: (r) => leadStage(r) },
    {
      id: 'qualification',
      label: 'Qualification Status',
      type: 'enum',
      options: QUALIFICATIONS,
      get: (r) => r.qualificationStatus,
    },
    { id: 'labels', label: 'Labels', type: 'enum', options: LABELS, get: (r) => r.labels },
    { id: 'rating', label: 'Rating', type: 'enum', options: RATINGS, get: (r) => r.rating },
    {
      id: 'noActivity',
      label: 'No Activity Since',
      type: 'number',
      get: (r) =>
        String(
          Math.floor((new Date(nowIso()).getTime() - new Date(r.activityAt).getTime()) / 86400000),
        ),
    },
    {
      id: 'lostReason',
      label: 'Lost Reason',
      type: 'enum',
      options: LOST_REASONS,
      get: (r) => r.lostReason,
    },
    {
      id: 'openTasks',
      label: 'Open Tasks',
      type: 'enum',
      options: ['Yes', 'No'],
      // Tasks are only known for the leads that have been opened, so for the server's leads this
      // would answer wrongly: it has no value there, and the filter is not offered.
      get: (r) =>
        isLive()
          ? undefined
          : getDb().tasks.some((t) => t.entityId === r.id && !t.completedAt)
            ? 'Yes'
            : 'No',
    },
  ]
}

export type Ctx = {
  onCall: (id: string) => void
  /** Row menu: open the edit form for the lead. */
  onEdit?: (id: string) => void
  /** Row menu: ask to deactivate the lead. */
  onDeactivate?: (id: string) => void
}

function col(
  id: string,
  header: string,
  text: (r: LeadRow) => string,
  opts: { visible?: boolean; width?: number; render?: ColumnDef<LeadRow>['render'] } = {},
): ColumnDef<LeadRow> {
  return {
    id,
    header,
    text,
    width: opts.width,
    defaultVisible: opts.visible ?? false,
    render: opts.render ?? ((r) => orDash(text(r))),
  }
}

export function leadColumns({ onCall, onEdit, onDeactivate }: Ctx): ColumnDef<LeadRow>[] {
  const ad = (k: keyof LeadRow['ad']) => (r: LeadRow) => r.ad[k] ?? ''
  const columns: ColumnDef<LeadRow>[] = [
    col('name', 'Name', (r) => r.name, {
      visible: true,
      width: 240,
      render: (r) => (
        <NameCell
          name={r.name}
          to={`/sales/leads/${r.id}`}
          favourite={r.isFavourite}
          onCall={() => onCall(r.id)}
          onFavourite={() => toggleFavourite(r.id)}
        />
      ),
    }),
    col('source', 'Source', (r) => r.source, { visible: true }),
    col('subSource', 'Sub Source', (r) => r.subSource, { visible: true }),
    col('partner', 'Channel Partner', (r) => r.partnerName ?? '', {
      visible: true,
      render: (r) =>
        r.partnerId ? (
          <Link to={`/partners/${r.partnerId}`} className="text-info">
            {r.partnerName || 'View partner'}
          </Link>
        ) : (
          orDash('')
        ),
    }),
    col('campaign', 'Campaign', (r) => r.campaign, { visible: true }),
    col('owner', 'Lead Owner', (r) => r.ownerName, {
      visible: true,
      render: (r) => (
        <UserPicker
          value={r.leadOwnerId}
          onChange={(id) => updateLead(CURRENT_USER_ID, r.id, { leadOwnerId: id })}
        />
      ),
    }),
    col('status', 'Status', (r) => statusLabel(r.status), {
      visible: true,
      render: (r) => <StatusChip status={r.status} />,
    }),
    col('stage', 'Stage', (r) => leadStage(r), {
      visible: true,
      render: (r) => <Badge tone={STAGE_TONE[leadStage(r)]}>{leadStage(r)}</Badge>,
    }),
    col('score', 'Score', (r) => (r.score === undefined ? '' : String(r.score)), {
      visible: true,
      width: 90,
      render: (r) =>
        r.score === undefined || !r.scoreBand ? (
          orDash('')
        ) : (
          <Badge tone={bandTone(r.scoreBand)} title={`${r.scoreBand} score`}>
            {r.score}
          </Badge>
        ),
    }),
    col('lostReason', 'Lost Reason', (r) => r.lostReason ?? '', { visible: true }),
    col('notes', 'Notes', (r) => String(r.notesCount), {
      visible: true,
      width: 80,
      render: (r) => <CountLink n={r.notesCount} to={`/sales/leads/${r.id}?tab=notes`} />,
    }),
    col('calls', 'Call Log', (r) => String(r.callCount), {
      visible: true,
      width: 80,
      render: (r) => <CountLink n={r.callCount} to={`/sales/leads/${r.id}?tab=calls`} />,
    }),
    col('createdBy', 'Created By', (r) => r.createdByName, { visible: true }),
    col('createdAt', 'Created Date', (r) => fmtDate(r.createdAt), { visible: true }),
    col('assignedAt', 'Assigned Date', (r) => fmtDate(r.assignedAt), { visible: true }),
    col('opps', 'Opportunities', (r) => String(r.oppCount), { visible: true }),
    col('oppOwner', 'Opp. Owner', (r) => r.oppOwnerName ?? '', { visible: true }),
    col('oppCreated', 'Opp. Created Date', (r) => fmtDate(r.oppCreatedAt), { visible: true }),
    col('oppStatus', 'Opp. Status', (r) => r.oppStatus ?? '', {
      visible: true,
      render: (r) => (r.oppStatus ? <OppStatusChip status={r.oppStatus} /> : orDash('')),
    }),
    col('latestNote', 'Latest Note', (r) => r.latestNote ?? '', { visible: true }),
    col('latestNoteAt', 'Latest Note Date', (r) => fmtDate(r.latestNoteAt), { visible: true }),
    col('engagement', 'Outreach & Notes', outreachSummary, {
      visible: true,
      width: 240,
      render: (r) => {
        const text = outreachSummary(r)
        return text ? (
          <span className="text-caption text-foreground-ink">{text}</span>
        ) : (
          orDash('')
        )
      },
    }),
    col('description', 'Description', (r) => r.description, { visible: true }),
    col('latestCall', 'Latest Call Log Description', (r) => r.latestCall ?? '', {
      visible: true,
      width: 200,
      render: (r) =>
        r.latestCall ? (
          <Link to={`/sales/leads/${r.id}?tab=calls`} className="text-info">
            {r.latestCall}
          </Link>
        ) : (
          orDash('')
        ),
    }),
    col('referral', 'Referral Name', (r) => r.referralName ?? '', { visible: true }),
    col('cp', 'CP Accompanied Customer', (r) => r.cpAccompaniedCustomer ?? ''),
    col('leadId', 'Lead ID', (r) => r.leadId),
    col('qualification', 'Qualification Status', (r) => r.qualificationStatus, {
      render: (r) => (
        <span className="rounded-full bg-neutral-soft px-2 py-[2px] text-tag">
          {r.qualificationStatus}
        </span>
      ),
    }),
    col('adId', 'Ad ID', ad('adId')),
    col('adName', 'Ad Name', ad('adName')),
    col('adSetId', 'Ad Set ID', ad('adSetId')),
    col('adSetName', 'Ad Set Name', ad('adSetName')),
    col('adCampaignId', 'Ad Campaign ID', ad('adCampaignId')),
    col('adCampaignName', 'Ad Campaign Name', ad('adCampaignName')),
    col('adFormId', 'Ad Form ID', ad('adFormId')),
    col('adFormName', 'Ad Form Name', ad('adFormName')),
    col('adClickId', 'Ad Click ID', ad('adClickId')),
    col('adDevice', 'Ad Device', ad('adDevice')),
    col('adMedium', 'Ad Medium', ad('adMedium')),
    col('adKeyword', 'Ad Keyword', ad('adKeyword')),
    col('adPlacement', 'Ad Placement', ad('adPlacement')),
    col('activityAt', 'Activity Date & Time', (r) => fmtDateTime(r.activityAt)),
    col('nextFollowUp', 'Next Follow-up Date', (r) => fmtDateTime(r.nextFollowUpAt)),
    col('timeLeft', 'Time Left', (r) =>
      r.nextFollowUpAt ? timeLeft(r.nextFollowUpAt, nowIso()) : '',
    ),
    col('svCount', 'Site Visit Completed Count', (r) => String(r.siteVisitCompletedCount)),
    col('email', 'Email', (r) => r.email),
    col('mobile', 'Mobile Number', (r) => `${r.countryCode} ${r.mobile}`),
    col('labels', 'Labels', (r) => r.labels.join(', '), {
      render: (r) => <Chips items={r.labels} />,
    }),
    col('rating', 'Rating', (r) => r.rating ?? '', {
      render: (r) => (r.rating ? <Chips items={[r.rating]} /> : orDash('')),
    }),
    col('budget', 'Budget', (r) => (r.budget ? inrShort(r.budget) : ''), { visible: true }),
    col('propertyTypes', 'Property type', (r) => (r.propertyTypes ?? []).join(', '), {
      visible: true,
      render: (r) => <Chips items={r.propertyTypes ?? []} />,
    }),
    col('timeline', 'Timeline', (r) => timelineLabel(r.purchaseTimeline), { visible: true }),
    col('city', 'City', (r) => r.city ?? ''),
    col('nri', 'NRI', (r) => (r.nri ? 'Yes' : '')),
    col('age', 'Age', (r) => (r.age ? String(r.age) : '')),
    col('income', 'Annual Income', (r) => r.annualIncome ?? ''),
    col('company', 'Company', (r) => r.company ?? ''),
    col('designation', 'Designation', (r) => r.designation ?? ''),
  ]
  columns.push(
    col('actions', 'Actions', () => '', {
      visible: true,
      width: 70,
      render: (r) => (
        <Popover
          align="right"
          trigger={({ toggle }) => (
            <button
              type="button"
              aria-label={`Actions for ${r.name}`}
              className="rounded p-1 hover:bg-surface-muted"
              onClick={toggle}
            >
              <MoreHorizontal size={16} />
            </button>
          )}
        >
          {(close) => (
            <>
              {onEdit && <MenuItem onClick={() => (close(), onEdit(r.id))}>Edit lead</MenuItem>}
              {onDeactivate && (
                <MenuItem danger onClick={() => (close(), onDeactivate(r.id))}>
                  Deactivate lead
                </MenuItem>
              )}
            </>
          )}
        </Popover>
      ),
    }),
  )
  return columns
}

const idsOfUser = (name: string) => getDb().users.find((u) => u.name === name)!.id

/**
 * "Add to list": puts the selected server leads in one of the project's lists. The server keeps a
 * lead in a list once and says how many were already there.
 */
export function addToListAction(projectId: string, lists: readonly LeadList[]): BulkAction {
  return {
    id: 'add-to-list',
    label: 'Add to list',
    control: { kind: 'enum', label: 'List', options: lists.map((l) => l.name) },
    apply: async (ids, [name]) => {
      const list = lists.find((l) => l.name === name)
      if (!list) return 'Choose a list'
      const server = ids.filter(isServerId)
      if (server.length === 0) return 'Only leads saved on the server can be added to a list'
      try {
        return addedMessage(await addMembers(projectId, list.id, server), list.name)
      } catch (error) {
        return errorMessage(error)
      }
    },
  }
}

/** Add or change the source of the selected leads, from the sources that exist. */
export const sourceBulkAction = (sources: SourceOptions): BulkAction => ({
  id: 'source',
  label: 'Add/update source',
  control: { kind: 'enum', label: 'Source', options: sources.sources },
  apply: (ids, [source]) => (
    bulkPatchLeads(CURRENT_USER_ID, ids, {
      source: source!,
      subSource: sources.subSources[source!]?.[0] ?? '',
    }),
    `Source updated for ${ids.length} leads`
  ),
})

export const leadBulkActions: BulkAction[] = [
  {
    id: 'assign',
    label: 'Assign lead owner',
    control: { kind: 'user' },
    apply: (ids, [name]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { leadOwnerId: idsOfUser(name) }),
      `Owner assigned to ${ids.length} leads`
    ),
  },
  {
    id: 'unassign',
    label: 'Remove lead owner',
    control: { kind: 'none' },
    apply: (ids) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { leadOwnerId: undefined }),
      `Owner removed from ${ids.length} leads`
    ),
  },
  {
    id: 'source',
    label: 'Add/update source',
    control: { kind: 'enum', label: 'Source', options: SOURCES },
    apply: (ids, [source]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { source, subSource: SUB_SOURCES[source][0] }),
      `Source updated for ${ids.length} leads`
    ),
  },
  {
    id: 'campaign',
    label: 'Add/update campaign',
    control: { kind: 'text', label: 'Campaign' },
    apply: (ids, [campaign]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { campaign }),
      `Campaign updated for ${ids.length} leads`
    ),
  },
  {
    id: 'label',
    label: 'Add/remove label',
    control: { kind: 'enum', label: 'Labels', options: LABELS, multi: true },
    apply: (ids, labels) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { labels: labels as Label[] }),
      `Labels set on ${ids.length} leads`
    ),
  },
  {
    id: 'status',
    label: 'Change status',
    control: { kind: 'enum', label: 'Status', options: LEAD_STATUSES.map(statusLabel) },
    apply: (ids, [s]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { status: statusValue(s!) as LeadStatus }),
      `Status changed for ${ids.length} leads`
    ),
  },
  {
    id: 'transfer',
    label: 'Transfer',
    control: { kind: 'user' },
    apply: (ids, [name]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { leadOwnerId: idsOfUser(name) }),
      `${ids.length} leads transferred to ${name}`
    ),
  },
  {
    id: 'email',
    label: 'Email',
    control: { kind: 'text', label: 'Email subject' },
    apply: (ids, [subject]) => (
      bulkNote(CURRENT_USER_ID, ids, `Email sent: ${subject}`),
      `Email queued for ${ids.length} leads`
    ),
  },
  {
    id: 'drip',
    label: 'Enrol in drip campaign',
    control: { kind: 'enum', label: 'Drip campaign', options: DRIP_CAMPAIGNS },
    apply: (ids, [c]) => (
      bulkNote(CURRENT_USER_ID, ids, `Enrolled in drip campaign ${c}`),
      `${ids.length} leads enrolled`
    ),
  },
  {
    id: 'qualification',
    label: 'Update qualification status',
    control: { kind: 'enum', label: 'Qualification status', options: QUALIFICATIONS },
    apply: (ids, [q]) => (
      bulkPatchLeads(CURRENT_USER_ID, ids, { qualificationStatus: q as QualificationStatus }),
      `Qualification updated for ${ids.length} leads`
    ),
  },
  {
    id: 'delete',
    label: 'Deactivate',
    confirmLabel: 'Deactivate',
    danger: true,
    control: { kind: 'none' },
    apply: (ids) => (deleteLeads(ids), `${ids.length} leads deactivated`),
  },
]
