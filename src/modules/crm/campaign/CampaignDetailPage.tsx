import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, CalendarClock, CircleCheck, Pencil, Play, Trash2 } from 'lucide-react'
import { ApiError, errorMessage } from '@shared/api/client'
import {
  campaignAction,
  channelLabel,
  deleteCampaign,
  getCampaign,
  kindLabel,
  statusLabel,
  type CampaignAction,
  type CampaignDetail,
  type CampaignSource,
} from '@shared/api/campaigns'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  PageHeader,
  StatTile,
  useToast,
} from '@shared/components'
import { cn } from '@shared/utils/cn'
import { fmtDayYear, inrShort, pct } from '@shared/utils/format'
import CampaignFormDrawer from './CampaignFormDrawer'
import CampaignMessages from './CampaignMessages'
import MembersTable from './MembersTable'
import RecordedResults from './RecordedResults'
import SendPanel from './SendPanel'
import { STATUS_TONE, datesText, peopleText, startBlocker } from './campaignText'
import { count } from './rules'

const Back = () => (
  <Link
    to="/campaign/campaigns"
    className="inline-flex w-fit items-center gap-1 text-caption text-foreground-muted hover:text-brand"
  >
    <ArrowLeft size={14} aria-hidden="true" /> All campaigns
  </Link>
)

export default function CampaignDetailPage({ projectId }: { projectId: string }) {
  const { campaignId = '' } = useParams()
  const [rev, setRev] = useState(0)
  const loaded = useAsync(`campaign:${projectId}:${campaignId}:${rev}`, () =>
    getCampaign(projectId, campaignId),
  )
  const campaign = loaded.data?.id === campaignId ? loaded.data : undefined

  if (loaded.error && !campaign) {
    const gone = loaded.error instanceof ApiError && loaded.error.status === 404
    return (
      <div className="flex flex-col gap-4">
        <Back />
        <EmptyState
          title={gone ? 'This campaign does not exist' : 'Could not load the campaign'}
          description={gone ? 'It may have been deleted.' : errorMessage(loaded.error)}
        />
      </div>
    )
  }
  if (!campaign) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading campaign…
        </p>
      </Card>
    )
  }
  return (
    <CampaignView
      projectId={projectId}
      campaign={campaign}
      rev={rev}
      refresh={() => setRev((r) => r + 1)}
    />
  )
}

const DONE: Record<CampaignAction, (c: CampaignDetail) => string> = {
  schedule: () => 'Campaign scheduled',
  start: (c) =>
    c.kind === 'engagement'
      ? `Campaign started. The audience is fixed at ${peopleText(c.audienceSize)}.`
      : 'Campaign started',
  complete: () => 'Campaign marked complete',
  cancel: () => 'Campaign cancelled',
}

type ViewProps = { projectId: string; campaign: CampaignDetail; rev: number; refresh: () => void }

function CampaignView({ projectId, campaign: c, rev, refresh }: ViewProps) {
  const canEdit = useCan('marketing:campaign')
  const toast = useToast()
  const navigate = useNavigate()
  const [open, setOpen] = useState<'edit' | 'start' | 'cancel' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [sends, setSends] = useState(0)
  const status = c.status
  const engagement = c.kind === 'engagement'
  const notStarted = status === 'draft' || status === 'scheduled'
  const blocked = startBlocker(c)

  const act = async (action: CampaignAction) => {
    setBusy(true)
    try {
      toast(DONE[action](await campaignAction(projectId, c.id, action, c.version)))
    } catch (error) {
      // A 409 means the campaign changed meanwhile or cannot make this move now: the reload shows
      // where it stands.
      toast(errorMessage(error))
    } finally {
      setBusy(false)
      setOpen(null)
      refresh()
    }
  }

  const destroy = async () => {
    setBusy(true)
    try {
      await deleteCampaign(projectId, c.id)
      toast(`Campaign "${c.name}" deleted`)
      navigate('/campaign/campaigns')
    } catch (error) {
      toast(errorMessage(error))
      setBusy(false)
      setOpen(null)
      refresh()
    }
  }

  const actions = canEdit ? (
    <>
      {status === 'draft' && (
        <Button disabled={busy || !c.startDate} onClick={() => void act('schedule')}>
          <CalendarClock size={14} className="mr-2" /> Schedule
        </Button>
      )}
      {notStarted && (
        <Button variant="primary" disabled={busy || !!blocked} onClick={() => setOpen('start')}>
          <Play size={14} className="mr-2" /> Start
        </Button>
      )}
      {status === 'running' && (
        <Button variant="primary" disabled={busy} onClick={() => void act('complete')}>
          <CircleCheck size={14} className="mr-2" /> Mark complete
        </Button>
      )}
      <Button onClick={() => setOpen('edit')}>
        <Pencil size={14} className="mr-2" /> Edit
      </Button>
      {(notStarted || status === 'running') && (
        <Button variant="ghost" onClick={() => setOpen('cancel')}>
          <Ban size={14} className="mr-2" /> Cancel campaign
        </Button>
      )}
      {(status === 'draft' || status === 'cancelled') && (
        <Button variant="ghost" onClick={() => setOpen('delete')}>
          <Trash2 size={14} className="mr-2" /> Delete
        </Button>
      )}
    </>
  ) : undefined

  const hints = canEdit
    ? [
        status === 'draft' && !c.startDate ? 'To schedule it, set a start date.' : null,
        notStarted ? blocked : null,
      ].filter((h): h is string => !!h)
    : []

  return (
    <div className="flex flex-col gap-4">
      <Back />
      <PageHeader
        eyebrow={`${kindLabel(c.kind)} campaign`}
        title={c.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[status]}>{statusLabel(status)}</Badge>
            <span>
              {[c.channels.map(channelLabel).join(', '), datesText(c.startDate, c.endDate)].join(
                ' · ',
              )}
            </span>
          </span>
        }
        actions={actions}
      />
      {hints.length > 0 && <p className="text-caption text-foreground-muted">{hints.join(' ')}</p>}

      <PlanCard campaign={c} />
      <Results campaign={c} />
      <RecordedResults
        projectId={projectId}
        campaign={c}
        canEdit={canEdit}
        onSaved={refresh}
        onConflict={refresh}
      />
      {engagement && status === 'running' && canEdit && (
        <SendPanel projectId={projectId} campaign={c} onSent={() => setSends((n) => n + 1)} />
      )}
      {engagement && c.startedAt && (
        <CampaignMessages projectId={projectId} campaignId={c.id} rev={`${rev}:${sends}`} />
      )}
      {engagement && <AudienceCard campaign={c} />}
      <People projectId={projectId} campaign={c} rev={rev} />

      {open === 'edit' && (
        <CampaignFormDrawer
          projectId={projectId}
          campaign={c}
          onClose={() => setOpen(null)}
          onConflict={refresh}
          onSaved={() => {
            toast('Campaign saved')
            setOpen(null)
            refresh()
          }}
        />
      )}
      <Modal
        open={open === 'start'}
        title="Start campaign"
        subtitle={c.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Not yet</Button>
            <Button variant="primary" disabled={busy} onClick={() => void act('start')}>
              Start now
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-2 text-body">
          <p>
            {c.kind === 'engagement'
              ? `Start now? The audience is fixed at ${peopleText(c.audienceSize)}. Leads who match later are not added.`
              : `Start now? Leads and Marketing spend with the campaign name “${c.trackingName ?? ''}” count towards it.`}
          </p>
          <p className="text-foreground-muted">
            {c.kind === 'engagement'
              ? 'Starting sends nothing. Once it runs, you can send WhatsApp, SMS, email or AI calls from this page, or use your own tools.'
              : 'Ads and events run in their own tools; this page tracks the leads and spend they bring.'}
          </p>
        </div>
      </Modal>
      <Modal
        open={open === 'cancel'}
        title="Cancel campaign"
        subtitle={c.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Keep it</Button>
            <Button variant="danger" disabled={busy} onClick={() => void act('cancel')}>
              Cancel campaign
            </Button>
          </>
        }
      >
        <p className="text-body">
          Cancel “{c.name}”? It cannot be started again. Its message and recorded results can still
          be changed.
        </p>
      </Modal>
      <Modal
        open={open === 'delete'}
        title="Delete campaign"
        subtitle={c.name}
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={() => void destroy()}>
              Delete campaign
            </Button>
          </>
        }
      >
        <p className="text-body">
          Delete the campaign “{c.name}”? No lead is changed; only the campaign goes.
        </p>
      </Modal>
    </div>
  )
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-[2px]', wide && 'sm:col-span-2 xl:col-span-4')}>
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="text-body text-foreground-ink">{children}</dd>
    </div>
  )
}

function PlanCard({ campaign: c }: { campaign: CampaignDetail }) {
  return (
    <Card role="region" aria-label="Plan" className="flex flex-col gap-3">
      <h2 className="text-subheading text-foreground-ink">Plan</h2>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-4">
        <Item label="Status">{statusLabel(c.status)}</Item>
        <Item label="Type">
          {c.kind === 'engagement'
            ? 'Engagement: reaches leads we already have'
            : 'Acquisition: brings in new leads'}
        </Item>
        <Item label="Channels">{c.channels.map(channelLabel).join(', ')}</Item>
        <Item label="Dates">{datesText(c.startDate, c.endDate, fmtDayYear)}</Item>
        <Item label="Owner">{c.ownerName ?? 'No owner'}</Item>
        <Item label="Planned budget">{c.budget ? inrShort(c.budget) : '—'}</Item>
        {c.kind === 'acquisition' && (
          <Item label="Campaign name on incoming leads">{c.trackingName ?? 'Not set yet'}</Item>
        )}
        {c.startedAt && <Item label="Started">{fmtDayYear(c.startedAt)}</Item>}
        {c.completedAt && <Item label="Completed">{fmtDayYear(c.completedAt)}</Item>}
        {c.createdByName && <Item label="Created by">{c.createdByName}</Item>}
        <Item label="Objective" wide>
          {c.objective || '—'}
        </Item>
        <Item label="Message, script or notes" wide>
          <span className="whitespace-pre-wrap">{c.message || '—'}</span>
        </Item>
      </dl>
    </Card>
  )
}

/** The automatic figures: worked out by the server from the leads, never typed in. */
function Results({ campaign: c }: { campaign: CampaignDetail }) {
  const p = c.performance
  const engagement = c.kind === 'engagement'
  const since = (n: number | null) => (n === null ? undefined : `+${count(n)} since start`)
  const share = (n: number) =>
    p.people ? `${pct(n, p.people)}% of ${engagement ? 'people' : 'leads'}` : undefined
  const tiles: { label: string; value: string; note?: string }[] = [
    {
      label: engagement ? 'People' : 'Leads',
      value: count(p.people),
      note: !engagement
        ? 'Carrying the campaign name'
        : c.startedAt
          ? 'Fixed at start'
          : c.status === 'cancelled'
            ? 'Matching right now'
            : 'Current audience, not fixed yet',
    },
    { label: 'Contacted', value: count(p.contacted), note: share(p.contacted) },
    {
      label: 'Qualified',
      value: count(p.qualified),
      note: since(p.newQualified) ?? share(p.qualified),
    },
    { label: 'Site visits', value: count(p.siteVisits), note: since(p.newSiteVisits) },
    {
      label: 'Converted',
      value: count(p.converted),
      note: since(p.newConverted) ?? share(p.converted),
    },
    { label: 'Booked', value: count(p.booked), note: share(p.booked) },
  ]
  if (!engagement)
    tiles.push({
      label: 'Tracked spend',
      value: inrShort(p.trackedSpend ?? 0),
      note: 'Marketing spend with this name',
    })
  return (
    <section aria-label="Results" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-subheading text-foreground-ink">
          Results <Badge tone="outline">Automatic</Badge>
        </h2>
        <p className="text-caption text-foreground-muted">
          {engagement && c.startedAt
            ? 'Worked out from the leads as they are now. “Since start” compares with where each person stood when the campaign started.'
            : 'Worked out from the leads and kept up to date.'}
        </p>
      </div>
      <div
        className={cn(
          'grid grid-cols-2 gap-3 sm:grid-cols-3',
          engagement ? 'xl:grid-cols-6' : 'xl:grid-cols-7',
        )}
      >
        {tiles.map((t) => (
          <StatTile key={t.label} label={t.label} value={t.value} note={t.note} />
        ))}
      </div>
    </section>
  )
}

function SourceRow({
  label,
  sources,
  empty,
}: {
  label: string
  sources: CampaignSource[]
  empty: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-label font-medium text-foreground-body">{label}</h3>
      {sources.length === 0 ? (
        <p className="text-caption text-foreground-muted">{empty}</p>
      ) : (
        <ul aria-label={label} className="flex flex-wrap gap-2">
          {sources.map((s) => (
            <li key={`${s.kind}:${s.id}`}>
              <Badge tone="outline">
                <Link
                  to={`/campaign/${s.kind === 'list' ? 'lists' : 'segments'}/${s.id}`}
                  className="hover:text-brand hover:underline"
                >
                  {s.name}
                </Link>
                <span className="text-foreground-muted">
                  · {s.kind === 'list' ? 'List' : 'Segment'}
                </span>
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AudienceCard({ campaign: c }: { campaign: CampaignDetail }) {
  const skips = [
    c.audience.skip_converted && 'Skips leads already converted to an opportunity.',
    c.audience.skip_lost && 'Skips lost and junk leads.',
  ].filter(Boolean)
  return (
    <Card role="region" aria-label="Audience" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-subheading text-foreground-ink">Audience</h2>
        <p className="text-caption text-foreground-muted">
          {c.startedAt
            ? `Fixed at ${peopleText(c.audienceSize)} when it started on ${fmtDayYear(c.startedAt)}. Each person counted once.`
            : c.status === 'cancelled'
              ? `${peopleText(c.audienceSize)} right now, each counted once. Cancelled before it started, so it was never fixed.`
              : `${peopleText(c.audienceSize)} right now, each counted once. The audience is fixed when the campaign starts.`}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SourceRow
          label="Included"
          sources={c.sources.filter((s) => s.include)}
          empty="No list or segment yet."
        />
        <SourceRow
          label="Left out"
          sources={c.sources.filter((s) => !s.include)}
          empty="Nothing left out."
        />
      </div>
      {skips.length > 0 && <p className="text-caption text-foreground-body">{skips.join(' ')}</p>}
    </Card>
  )
}

function People({
  projectId,
  campaign: c,
  rev,
}: {
  projectId: string
  campaign: CampaignDetail
  rev: number
}) {
  const [title, note, empty] =
    c.kind === 'acquisition'
      ? [
          'Leads from this campaign',
          c.trackingName
            ? `Leads whose campaign name is “${c.trackingName}”.`
            : 'Set the campaign name on incoming leads to see them here.',
          'No lead carries this campaign name yet.',
        ]
      : c.startedAt
        ? [
            'People in this campaign',
            'Fixed when the campaign started, each person once. Shown as they are today.',
            'No one was in the audience when it started.',
          ]
        : c.status === 'cancelled'
          ? [
              'Audience right now',
              'Who matches right now. The campaign was cancelled before it started.',
              'No lead matches the audience right now.',
            ]
          : [
              'Current audience (not fixed yet)',
              'Who matches right now. Starting the campaign fixes these people; leads who match later are not added.',
              'No lead matches the audience right now.',
            ]
  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-subheading text-foreground-ink">{title}</h2>
        <p className="text-caption text-foreground-muted">{note}</p>
      </div>
      <MembersTable projectId={projectId} campaignId={c.id} rev={rev} emptyMessage={empty} />
    </section>
  )
}
