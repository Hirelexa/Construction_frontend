import { Link } from 'react-router-dom'
import { Badge } from '@shared/components'
import {
  BUDGETS,
  CONFIGURATIONS,
  CURRENT_USER_ID,
  DRIP_CAMPAIGNS,
  LABELS,
  LOST_REASONS,
  OPP_STATUSES,
  RATINGS,
  SOURCES,
  STAGES,
  SUB_SOURCES,
} from '../constants'
import { fmtDate, fmtDateTime, nowIso, timeLeft } from '../format'
import { Chips, CountLink, NameCell } from '../components/cells'
import { orDash } from '../components/orDash'
import RemarksCell from '../components/RemarksCell'
import UserPicker from '../components/UserPicker'
import type { BulkAction, ColumnDef, FilterDef, TabDef } from '../list/listTypes'
import { bulkNote } from '../services/leadService'
import {
  bulkPatchOppLeads,
  bulkPatchOpportunities,
  updateOpportunity,
  type OppRow,
} from '../services/opportunityService'
import { INTERESTS, INTEREST_TONE, interestIsSet, opportunityInterest } from '../interest'
import { getDb } from '../store'
import { DEMO_SOURCES, type SourceOptions } from '../useSourceOptions'
import type { Label, OpportunityStage, OpportunityStatus } from '../types'

export const oppTabs: TabDef<OppRow>[] = [
  { id: 'all', label: 'All Opportunities', locked: true, predicate: () => true },
  { id: 'favourites', label: '★ Favourites', predicate: (r) => r.isFavourite },
  { id: 'open', label: 'Open', predicate: (r) => r.status === 'Open' },
  { id: 'won', label: 'Booked', predicate: (r) => r.status === 'Booked' },
  { id: 'hot', label: 'Hot', predicate: (r) => opportunityInterest(r) === 'Hot' },
  { id: 'warm', label: 'Warm', predicate: (r) => opportunityInterest(r) === 'Warm' },
  { id: 'cold', label: 'Cold', predicate: (r) => opportunityInterest(r) === 'Cold' },
  { id: 'lost', label: 'Lost', predicate: (r) => r.status === 'Lost' },
  { id: 'reengaged', label: 'Re-engaged', predicate: (r) => r.reEngaged },
  {
    id: 'followup',
    label: "Today's Follow-up",
    predicate: (r) => r.nextFollowUpAt?.slice(0, 10) === nowIso().slice(0, 10),
  },
  { id: 'emailreplied', label: 'Email Replied', predicate: () => false },
]

export function oppFilters(sources: SourceOptions = DEMO_SOURCES): FilterDef<OppRow>[] {
  const users = getDb().users.map((u) => u.name)
  return [
    { id: 'stage', label: 'Stage', type: 'enum', options: STAGES, get: (r) => r.stage },
    { id: 'status', label: 'Status', type: 'enum', options: OPP_STATUSES, get: (r) => r.status },
    {
      id: 'budget',
      label: 'Budget',
      type: 'enum',
      options: BUDGETS,
      get: (r) => r.preferredBudget,
    },
    {
      id: 'configuration',
      label: 'Configuration',
      type: 'enum',
      options: CONFIGURATIONS,
      get: (r) => r.configuration,
    },
    {
      id: 'interest',
      label: 'Interest',
      type: 'enum',
      options: INTERESTS,
      get: (r) => opportunityInterest(r),
    },
    { id: 'rating', label: 'Rating', type: 'enum', options: RATINGS, get: (r) => r.rating },
    { id: 'source', label: 'Source', type: 'enum', options: sources.sources, get: (r) => r.source },
    {
      id: 'subSource',
      label: 'Sub Source',
      type: 'enum',
      options: [...new Set(Object.values(sources.subSources).flat())],
      get: (r) => r.subSource,
    },
    { id: 'owner', label: 'Assigned To', type: 'enum', options: users, get: (r) => r.ownerName },
    {
      id: 'createdBy',
      label: 'Created By',
      type: 'enum',
      options: users,
      get: (r) => r.createdByName,
    },
    { id: 'campaign', label: 'Campaign', type: 'text', get: (r) => r.campaign },
    { id: 'referral', label: 'Referral Name', type: 'text', get: (r) => r.referralName },
    { id: 'createdDate', label: 'Created Date', type: 'date', get: (r) => r.createdAt },
    { id: 'assignedDate', label: 'Assigned Date', type: 'date', get: (r) => r.assignedAt },
    { id: 'labels', label: 'Labels', type: 'enum', options: LABELS, get: (r) => r.labels },
    {
      id: 'lostReason',
      label: 'Lost Reason',
      type: 'enum',
      options: LOST_REASONS,
      get: (r) => r.lostReason,
    },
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
      id: 'openTasks',
      label: 'Open Tasks',
      type: 'enum',
      options: ['Yes', 'No'],
      get: (r) =>
        getDb().tasks.some((t) => t.entityId === r.leadId && !t.completedAt) ? 'Yes' : 'No',
    },
  ]
}

const oppStatusTone = (s: string) => (s === 'Open' ? 'success' : s === 'Booked' ? 'info' : 'danger')

function col(
  id: string,
  header: string,
  text: (r: OppRow) => string,
  opts: { visible?: boolean; width?: number; render?: ColumnDef<OppRow>['render'] } = {},
): ColumnDef<OppRow> {
  return {
    id,
    header,
    text,
    width: opts.width,
    defaultVisible: opts.visible ?? true,
    render: opts.render ?? ((r) => orDash(text(r))),
  }
}

export function oppColumns({ onCall }: { onCall: (leadId: string) => void }): ColumnDef<OppRow>[] {
  return [
    col('name', 'Name', (r) => r.name, {
      width: 240,
      render: (r) => (
        <NameCell
          name={r.name}
          to={`/crm/sales/opportunities/${r.id}`}
          favourite={r.isFavourite}
          onCall={() => onCall(r.leadId)}
          onFavourite={() =>
            updateOpportunity(CURRENT_USER_ID, r.id, { isFavourite: !r.isFavourite })
          }
        />
      ),
    }),
    col('oppId', 'Opportunity ID', (r) => r.opportunityId),
    col('stage', 'Stage', (r) => r.stage, { render: (r) => <Badge tone="info">{r.stage}</Badge> }),
    col('status', 'Status', (r) => r.status, {
      render: (r) => <Badge tone={oppStatusTone(r.status)}>{r.status}</Badge>,
    }),
    col('interest', 'Interest', (r) => opportunityInterest(r), {
      width: 110,
      render: (r) => (
        <Badge
          tone={INTEREST_TONE[opportunityInterest(r)]}
          title={
            interestIsSet(r)
              ? 'Set on the opportunity'
              : 'Worked out from its stage, site visits and recent activity'
          }
        >
          {opportunityInterest(r)}
        </Badge>
      ),
    }),
    col('svCount', 'Site Visits', (r) => String(r.siteVisitCompletedCount), {
      visible: true,
      width: 100,
    }),
    col('lostReason', 'Lost Reason', (r) => r.lostReason ?? ''),
    col('owner', 'Opportunity Owner', (r) => r.ownerName, {
      render: (r) => (
        <UserPicker
          value={r.ownerId}
          onChange={(id) => updateOpportunity(CURRENT_USER_ID, r.id, { ownerId: id })}
        />
      ),
    }),
    col('tasks', 'Tasks', (r) => String(r.tasksCount), {
      width: 80,
      render: (r) => (
        <CountLink n={r.tasksCount} to={`/crm/sales/opportunities/${r.id}?tab=tasks`} />
      ),
    }),
    col('notes', 'Notes', (r) => String(r.notesCount), {
      width: 80,
      render: (r) => (
        <CountLink n={r.notesCount} to={`/crm/sales/opportunities/${r.id}?tab=notes`} />
      ),
    }),
    col('createdBy', 'Created By', (r) => r.createdByName),
    col('createdAt', 'Created Date', (r) => fmtDate(r.createdAt)),
    col('assignedAt', 'Assigned Date', (r) => fmtDate(r.assignedAt)),
    col('latestNote', 'Latest Note', (r) => r.latestNote ?? ''),
    col('latestNoteAt', 'Latest Note Date', (r) => fmtDate(r.latestNoteAt)),
    col('description', 'Description', (r) => r.description),
    col('latestCall', 'Latest Call Log Description', (r) => r.latestCall ?? '', {
      width: 200,
      render: (r) =>
        r.latestCall ? (
          <Link to={`/crm/sales/opportunities/${r.id}?tab=calls`} className="text-info">
            {r.latestCall}
          </Link>
        ) : (
          orDash('')
        ),
    }),
    col('activityAt', 'Activity Date & Time', (r) => fmtDateTime(r.activityAt)),
    col('nextFollowUp', 'Next Follow-up', (r) => fmtDateTime(r.nextFollowUpAt)),
    col('timeLeft', 'Time Left', (r) =>
      r.nextFollowUpAt ? timeLeft(r.nextFollowUpAt, nowIso()) : '',
    ),
    col('referral', 'Referral Name', (r) => r.referralName ?? ''),
    col('cp', 'CP Accompanied Customer', (r) => r.cpAccompaniedCustomer ?? ''),
    col('mobile', 'Mobile Number', (r) => r.mobile),
    col('source', 'Source', (r) => r.source),
    col('subSource', 'Sub Source', (r) => r.subSource),
    col('campaign', 'Campaign', (r) => r.campaign),
    col('labels', 'Labels', (r) => r.labels.join(', '), {
      render: (r) => <Chips items={r.labels} />,
    }),
    col('budget', 'Preferred Budget', (r) => r.preferredBudget),
    col('configuration', 'Configuration', (r) => r.configuration),
    col('rating', 'Rating', (r) => r.rating ?? '', {
      render: (r) => (r.rating ? <Chips items={[r.rating]} /> : orDash('')),
    }),
    col('remarks', 'Enter Remarks', (r) => r.remarks, {
      width: 200,
      render: (r) => <RemarksCell row={r} />,
    }),
  ]
}

const owner = (name: string) => getDb().users.find((u) => u.name === name)!.id

/** Add or change the source of the leads behind the selected opportunities. */
export const oppSourceBulkAction = (sources: SourceOptions): BulkAction => ({
  id: 'source',
  label: 'Add/update source',
  control: { kind: 'enum', label: 'Source', options: sources.sources },
  apply: (ids, [source]) => (
    bulkPatchOppLeads(ids, {
      source: source!,
      subSource: sources.subSources[source!]?.[0] ?? '',
    }),
    `Source updated for ${ids.length} opportunities`
  ),
})

export const oppBulkActions: BulkAction[] = [
  {
    id: 'owner',
    label: 'Assign opportunity owner',
    control: { kind: 'user' },
    apply: (ids, [n]) => (
      bulkPatchOpportunities(CURRENT_USER_ID, ids, { ownerId: owner(n) }),
      `Owner assigned to ${ids.length} opportunities`
    ),
  },
  {
    id: 'source',
    label: 'Add/update source',
    control: { kind: 'enum', label: 'Source', options: SOURCES },
    apply: (ids, [source]) => (
      bulkPatchOppLeads(ids, { source, subSource: SUB_SOURCES[source]?.[0] ?? '' }),
      `Source updated for ${ids.length} opportunities`
    ),
  },
  {
    id: 'campaign',
    label: 'Add/update campaign',
    control: { kind: 'text', label: 'Campaign' },
    apply: (ids, [campaign]) => (
      bulkPatchOppLeads(ids, { campaign }),
      `Campaign updated for ${ids.length} opportunities`
    ),
  },
  {
    id: 'stage',
    label: 'Change stage',
    control: { kind: 'enum', label: 'Stage', options: STAGES },
    apply: (ids, [s]) => (
      bulkPatchOpportunities(CURRENT_USER_ID, ids, { stage: s as OpportunityStage }),
      `Stage changed for ${ids.length} opportunities`
    ),
  },
  {
    id: 'status',
    label: 'Change status',
    control: { kind: 'enum', label: 'Status', options: OPP_STATUSES },
    apply: (ids, [s]) => (
      bulkPatchOpportunities(CURRENT_USER_ID, ids, { status: s as OpportunityStatus }),
      `Status changed for ${ids.length} opportunities`
    ),
  },
  {
    id: 'label',
    label: 'Add/remove label',
    control: { kind: 'enum', label: 'Labels', options: LABELS, multi: true },
    apply: (ids, labels) => (
      bulkPatchOpportunities(CURRENT_USER_ID, ids, { labels: labels as Label[] }),
      `Labels set on ${ids.length} opportunities`
    ),
  },
  {
    id: 'email',
    label: 'Email',
    control: { kind: 'text', label: 'Email subject' },
    apply: (ids, [subject]) => {
      const leadIds = getDb()
        .opportunities.filter((o) => ids.includes(o.id))
        .map((o) => o.leadId)
      bulkNote(CURRENT_USER_ID, leadIds, `Email sent: ${subject}`)
      return `Email queued for ${ids.length} opportunities`
    },
  },
  {
    id: 'drip',
    label: 'Enrol in drip campaign',
    control: { kind: 'enum', label: 'Drip campaign', options: DRIP_CAMPAIGNS },
    apply: (ids, [c]) => {
      const leadIds = getDb()
        .opportunities.filter((o) => ids.includes(o.id))
        .map((o) => o.leadId)
      bulkNote(CURRENT_USER_ID, leadIds, `Enrolled in drip campaign ${c}`)
      return `${ids.length} opportunities enrolled`
    },
  },
]
