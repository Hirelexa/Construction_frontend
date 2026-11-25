import { useMemo, useState } from 'react'
import { ArrowLeft, Calendar, Download, Plus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  ProgressBar,
  Segmented,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useDataset } from '@shared/data/store'
import { useProject } from '@shared/project/project'
import { addDays, fmtDay, inr } from '@shared/utils/format'
import { fmtDateTime } from '../sales/format'
import { useLiveLeads } from '../sales/liveLeads'
import { listLeadRows } from '../sales/services/leadService'
import { useDb } from '../sales/store'
import {
  exportSpend,
  loadChannel,
  loadSpend,
  rangeDates,
  type Breakdown,
  type ChannelDetail,
  type Metrics,
  type RangeKey,
  type SpendFilter,
  type SpendItem,
} from './api'
import { AddSpendDrawer, VoidSpendModal } from './drawers'
import { channelOfLead, GROUPS, kindOfRow } from './groups'
import SpendEntries from './SpendEntries'
import { STATE_TONE } from './ui'

const RECENT_LEADS = 10

const pct = (part: number, whole: number): string =>
  whole ? `${Math.round((part / whole) * 100)}%` : '—'

/** "+3 vs last month", "same as last month" or nothing when there is no earlier period to compare. */
function versus(
  now: number,
  before: number | undefined,
  period: string,
  money = false,
): string | null {
  if (before === undefined) return null
  const diff = now - before
  if (diff === 0) return `Same as ${period}`
  const size = money ? inr(Math.abs(diff)) : String(Math.abs(diff))
  return `${diff > 0 ? '+' : '−'}${size} vs ${period}`
}

const monthLabel = (key: string): string => {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' })
}

function Stat({
  label,
  value,
  note,
  danger,
}: {
  label: string
  value: string
  note?: string | null
  danger?: boolean
}) {
  return (
    <Card className="flex flex-col gap-1">
      <div className="text-label uppercase text-foreground-muted">{label}</div>
      <div
        className={`text-[26px] leading-[30px] font-semibold ${danger ? 'text-danger' : 'text-foreground-ink'}`}
      >
        {value}
      </div>
      <div className="min-h-[16px] text-caption text-foreground-muted">{note}</div>
    </Card>
  )
}

const money = (value: number | null): string => (value === null ? '—' : inr(value))

function Funnel({ m }: { m: Metrics }) {
  const steps = [
    { label: 'Leads', n: m.leads },
    { label: 'Qualified', n: m.qualified },
    { label: 'Site visits', n: m.visits },
    { label: 'Booked', n: m.booked },
  ]
  return (
    <Card>
      <div className="text-eyebrow uppercase text-foreground-muted">Funnel</div>
      <h2 className="text-heading">From lead to booking</h2>
      <ul className="mt-3 flex flex-col gap-3" aria-label="Funnel">
        {steps.map((step) => (
          <li key={step.label}>
            <div className="flex items-baseline justify-between text-body">
              <span>{step.label}</span>
              <span>
                <span className="text-subheading">{step.n}</span>{' '}
                <span className="text-caption text-foreground-muted">
                  {pct(step.n, m.leads)} of leads
                </span>
              </span>
            </div>
            <ProgressBar
              value={m.leads ? (step.n / m.leads) * 100 : 0}
              label={step.label}
              className="mt-1"
            />
          </li>
        ))}
      </ul>
      {m.junk > 0 && (
        <p className="mt-3 text-caption text-foreground-muted">
          {m.junk} {m.junk === 1 ? 'lead was' : 'leads were'} marked junk or invalid.
        </p>
      )}
    </Card>
  )
}

function Campaigns({ rows }: { rows: Breakdown[] }) {
  return (
    <Card>
      <div className="text-eyebrow uppercase text-foreground-muted">Campaigns</div>
      <h2 className="text-heading">What each campaign brought</h2>
      {rows.length === 0 ? (
        <p className="mt-3 text-body text-foreground-muted">No campaigns in this range.</p>
      ) : (
        <div className="thin-scroll mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['Campaign', 'Leads', 'Spend', 'Per lead', 'Bookings'].map((h) => (
                  <th key={h} className="border-b border-line px-2 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.key || 'none'} className="border-b border-line">
                  <td className="px-2 py-2 font-semibold">{c.label}</td>
                  <td className="px-2 py-2">{c.metrics.leads}</td>
                  <td className="px-2 py-2">{c.metrics.spend ? inr(c.metrics.spend) : '—'}</td>
                  <td className="px-2 py-2">{money(c.metrics.perLead)}</td>
                  <td className="px-2 py-2">{c.metrics.booked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}

function Months({ rows }: { rows: Breakdown[] }) {
  const most = Math.max(1, ...rows.map((r) => r.metrics.leads))
  return (
    <Card>
      <div className="text-eyebrow uppercase text-foreground-muted">Trend</div>
      <h2 className="text-heading">Last six months</h2>
      <ul className="mt-3 flex flex-col gap-3" aria-label="Last six months">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[72px_1fr_auto] items-center gap-3">
            <span className="text-caption text-foreground-muted">{monthLabel(r.key)}</span>
            <ProgressBar
              value={(r.metrics.leads / most) * 100}
              label={`${monthLabel(r.key)} leads`}
            />
            <span className="text-right text-caption">
              <span className="text-subheading">{r.metrics.leads}</span> leads ·{' '}
              {r.metrics.spend ? inr(r.metrics.spend) : 'no spend'}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** The channel's most recent leads, from the same list Sales shows. */
function RecentLeads({ name }: { name: string }) {
  const d = useDataset()
  useLiveLeads() // loads this project's real leads into the Sales store
  const db = useDb()
  const mine = useMemo(
    () =>
      listLeadRows(db)
        .filter((l) => channelOfLead(l, d.channels).name === name)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [db, d.channels, name],
  )
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-eyebrow uppercase text-foreground-muted">Leads</div>
          <h2 className="text-heading">Recent leads from {name}</h2>
          <div className="text-caption text-foreground-muted">
            {mine.length} in all · newest {Math.min(mine.length, RECENT_LEADS)} shown
          </div>
        </div>
        <Link to="/sales/leads">
          <Button>Open in Sales</Button>
        </Link>
      </div>
      {mine.length === 0 ? (
        <p className="mt-3 text-body text-foreground-muted">No leads from this channel yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-line" aria-label="Recent leads">
          {mine.slice(0, RECENT_LEADS).map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link to={`/sales/leads/${l.id}`} className="text-subheading text-brand">
                  {l.name}
                </Link>
                <div className="truncate text-caption text-foreground-muted">
                  {l.campaign || 'No campaign'} · {fmtDateTime(l.createdAt)}
                </div>
              </div>
              <Badge tone="neutral">{l.status}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function ChannelDetailPage() {
  const project = useProject()
  // Keyed by project so switching projects starts a fresh load.
  return <Loader key={project.id} name={project.name} />
}

function Back({ range }: { range: RangeKey }) {
  return (
    <Link
      to={`/marketing?range=${range}`}
      className="inline-flex items-center gap-1 text-caption text-brand"
    >
      <ArrowLeft size={13} aria-hidden="true" /> All channels
    </Link>
  )
}

function Loader({ name }: { name: string }) {
  const [params] = useSearchParams()
  const range: RangeKey = params.get('range') === 'quarter' ? 'quarter' : 'month'
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  if (found.data) return <ChannelView projectId={found.data} initialRange={range} />
  return (
    <div className="flex flex-col gap-4">
      <Back range={range} />
      {found.error ? (
        <EmptyState title="Could not load this channel" description={errorMessage(found.error)} />
      ) : found.loading ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading channel…
          </p>
        </Card>
      ) : (
        <EmptyState
          title={`${name} is not set up in the backend yet`}
          description="Ask an administrator to create the project first."
        />
      )}
    </div>
  )
}

function ChannelView({ projectId, initialRange }: { projectId: string; initialRange: RangeKey }) {
  const { sourceId = '' } = useParams()
  const [, setParams] = useSearchParams()
  const toast = useToast()
  const canSpend = useCan('marketing:spend')
  const [range, setRange] = useState<RangeKey>(initialRange)
  const [addSpend, setAddSpend] = useState(false)
  const [voiding, setVoiding] = useState<SpendItem | null>(null)
  const [rev, setRev] = useState(0)
  const refresh = () => setRev((r) => r + 1)

  const { from, to } = rangeDates(range)
  const channel = useAsync(`channel:${projectId}:${sourceId}:${from}:${to}:${rev}`, () =>
    loadChannel(projectId, sourceId, from, to),
  )
  const detail: ChannelDetail | null | undefined = channel.data

  const filter: SpendFilter = { from, to, sourceId }
  const logKey = `channel-log:${projectId}:${sourceId}:${from}:${to}:${rev}`
  const first = useAsync(logKey, () => loadSpend(projectId, filter))
  const [more, setMore] = useState<{ key: string; items: SpendItem[]; next: string | null } | null>(
    null,
  )
  const extra = more?.key === logKey ? more : null
  const spendRows = [...(first.data?.items ?? []), ...(extra?.items ?? [])]
  const nextCursor = extra ? extra.next : (first.data?.next ?? null)
  const loadMore = async () => {
    if (!nextCursor) return
    try {
      const page = await loadSpend(projectId, filter, nextCursor)
      setMore({ key: logKey, items: [...(extra?.items ?? []), ...page.items], next: page.next })
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  if (channel.error) {
    return (
      <div className="flex flex-col gap-4">
        <Back range={range} />
        <EmptyState title="Could not load this channel" description={errorMessage(channel.error)} />
      </div>
    )
  }
  if (detail === null) {
    return (
      <div className="flex flex-col gap-4">
        <Back range={range} />
        <EmptyState
          title="Channel not found"
          description="It may belong to another project, or it was removed. Go back to see this project's channels."
        />
      </div>
    )
  }
  if (!detail) {
    return (
      <div className="flex flex-col gap-4">
        <Back range={range} />
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading channel…
          </p>
        </Card>
      </div>
    )
  }

  const { row, metrics: m, previous } = detail
  const period = range === 'month' ? 'last month' : 'last quarter'
  const group = GROUPS.find((g) => g.kind === kindOfRow(row))
  const dates = `${fmtDay(detail.from)} – ${fmtDay(addDays(detail.to, -1))} ${detail.to.slice(0, 4)}`

  return (
    <div className="flex flex-col gap-4">
      <Back range={range} />
      <PageHeader
        eyebrow={group?.label ?? 'Marketing'}
        title={row.label}
        subtitle={
          m.leads === 0 && m.spend === 0
            ? 'Nothing recorded for this channel in the period.'
            : `What ${row.label} costs, what it brings in, and whether it is worth paying for.`
        }
        actions={
          <>
            <Segmented
              label="Period"
              value={range}
              onChange={(next) => {
                setRange(next)
                // The period is in the address, so a refresh or a shared link keeps it.
                setParams({ range: next }, { replace: true })
              }}
              options={[
                { id: 'month', label: 'This month' },
                { id: 'quarter', label: 'Quarter' },
              ]}
            />
            <span className="inline-flex items-center gap-2 rounded-full border border-brand bg-pale px-3 py-[7px] text-caption font-medium text-brand">
              <Calendar size={13} /> {dates}
            </span>
            <Button
              variant="primary"
              disabled={!canSpend || !row.isActive}
              title={
                !canSpend
                  ? 'You need the Record spend permission'
                  : row.isActive
                    ? undefined
                    : 'This channel is switched off'
              }
              onClick={() => setAddSpend(true)}
            >
              <Plus size={14} className="mr-2" /> Add spend
            </Button>
          </>
        }
      />
      <div className="-mt-2 flex flex-wrap items-center gap-2">
        {row.state && <Badge tone={STATE_TONE[row.state] ?? 'neutral'}>{row.state}</Badge>}
        {row.isActive === false && <Badge tone="outline">Switched off</Badge>}
        {row.lowVolume && m.leads > 0 && (
          <span className="text-caption text-foreground-muted">
            Few leads so far: too early to judge.
          </span>
        )}
        {row.noLeadsYet && (
          <span className="text-caption text-danger">{inr(m.spend)} spent and no leads yet.</span>
        )}
      </div>

      <section aria-label="Numbers" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat
          label="Leads"
          value={String(m.leads)}
          note={versus(m.leads, previous?.leads, period)}
        />
        <Stat
          label="Spend"
          value={m.spend ? inr(m.spend) : '—'}
          note={versus(m.spend, previous?.spend, period, true)}
        />
        <Stat
          label="Per lead"
          value={row.noLeadsYet ? 'No leads yet' : money(m.perLead)}
          danger={row.noLeadsYet}
        />
        <Stat
          label="Bookings"
          value={String(m.booked)}
          note={versus(m.booked, previous?.booked, period)}
        />
        <Stat label="Per booking" value={money(m.perBooking)} />
        <Stat
          label="Visit rate"
          value={m.visitRate === null ? '—' : `${Math.round(m.visitRate * 100)}%`}
          note={`${m.visits} site ${m.visits === 1 ? 'visit' : 'visits'}`}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Funnel m={m} />
        <Months rows={detail.months} />
      </div>

      <Campaigns rows={detail.campaigns} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Money out</div>
              <h2 className="text-heading">Spend on {row.label}</h2>
              {first.data && (
                <div className="text-caption text-foreground-muted">
                  {first.data.count} entries · {inr(first.data.total)}
                </div>
              )}
            </div>
            <Button
              className="h-[30px] px-[10px] text-caption"
              aria-label="Export spend"
              onClick={() =>
                void exportSpend(projectId, filter).catch((e: unknown) => toast(errorMessage(e)))
              }
            >
              <Download size={12} />
            </Button>
          </div>
          {first.error ? (
            <p role="alert" className="mt-3 text-body text-danger">
              {errorMessage(first.error)}
            </p>
          ) : (
            <SpendEntries
              rows={spendRows}
              loading={first.loading}
              canVoid={canSpend}
              onVoid={setVoiding}
              showSource={false}
            />
          )}
          {nextCursor && (
            <Button className="mt-3" onClick={() => void loadMore()}>
              Show more
            </Button>
          )}
        </Card>
        <RecentLeads name={row.label} />
      </div>

      <AddSpendDrawer
        open={addSpend}
        onClose={() => setAddSpend(false)}
        projectId={projectId}
        channels={[{ id: sourceId, name: row.label }]}
        defaultSourceId={sourceId}
        onSaved={refresh}
      />
      <VoidSpendModal
        entry={voiding}
        projectId={projectId}
        onClose={() => setVoiding(null)}
        onDone={refresh}
      />
    </div>
  )
}
