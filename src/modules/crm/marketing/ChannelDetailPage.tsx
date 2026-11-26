import { useState } from 'react'
import { ArrowLeft, Download, Plus } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, PageHeader, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useProject } from '@shared/project/project'
import { inr } from '@shared/utils/format'
import { useDb } from '../sales/store'
import { useLiveLeads } from '../sales/liveLeads'
import {
  exportSpend,
  loadChannel,
  loadSpend,
  rangeDates,
  parseDateRange,
  type MarketingDateRange,
  type Breakdown,
  type ChannelDetail,
  type RangeKey,
  type SpendFilter,
  type SpendItem,
} from './api'
import { AddSpendDrawer, VoidSpendModal } from './drawers'
import AiCallLauncher from './AiCallLauncher'
import ChannelLeads from './ChannelLeads'
import DateRangeFilter from './DateRangeFilter'
import { GROUPS, kindOfRow } from './groups'
import SpendEntries from './SpendEntries'
import { STATE_TONE } from './ui'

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

export default function ChannelDetailPage() {
  const project = useProject()
  // Keyed by project so switching projects starts a fresh load.
  return <Loader key={project.id} name={project.name} />
}

function Back({ query }: { query: string }) {
  return (
    <Link
      to={`/marketing?${query}`}
      className="inline-flex items-center gap-1 text-caption text-brand"
    >
      <ArrowLeft size={13} aria-hidden="true" /> All channels
    </Link>
  )
}

function Loader({ name }: { name: string }) {
  const [params] = useSearchParams()
  const range: RangeKey = params.get('range') === 'quarter' ? 'quarter' : 'month'
  const customRange = parseDateRange(params.get('from'), params.get('to'))
  const filterQuery = customRange
    ? new URLSearchParams({ from: customRange.from, to: customRange.to }).toString()
    : new URLSearchParams({ range }).toString()
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  if (found.data)
    return (
      <ChannelView projectId={found.data} initialRange={range} initialCustomRange={customRange} />
    )
  return (
    <div className="flex flex-col gap-4">
      <Back query={filterQuery} />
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

function ChannelView({
  projectId,
  initialRange,
  initialCustomRange,
}: {
  projectId: string
  initialRange: RangeKey
  initialCustomRange: MarketingDateRange | null
}) {
  const liveState = useLiveLeads()
  const db = useDb()
  const { sourceId = '' } = useParams()
  const [, setParams] = useSearchParams()
  const toast = useToast()
  const canSpend = useCan('marketing:spend')
  const [range, setRange] = useState<RangeKey>(initialRange)
  const [customRange, setCustomRange] = useState<MarketingDateRange | null>(initialCustomRange)
  const [addSpend, setAddSpend] = useState(false)
  const [voiding, setVoiding] = useState<SpendItem | null>(null)
  const [rev, setRev] = useState(0)
  const refresh = () => setRev((r) => r + 1)

  const selectedRange = customRange ?? rangeDates(range)
  const { from, to } = selectedRange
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
  const filterQuery = customRange
    ? new URLSearchParams({ from, to }).toString()
    : new URLSearchParams({ range }).toString()
  const applyPreset = (next: RangeKey) => {
    setRange(next)
    setCustomRange(null)
    setParams({ range: next }, { replace: true })
  }
  const applyCustomRange = (next: MarketingDateRange) => {
    setCustomRange(next)
    setParams({ from: next.from, to: next.to }, { replace: true })
  }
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
        <Back query={filterQuery} />
        <EmptyState title="Could not load this channel" description={errorMessage(channel.error)} />
      </div>
    )
  }
  if (detail === null) {
    return (
      <div className="flex flex-col gap-4">
        <Back query={filterQuery} />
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
        <Back query={filterQuery} />
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading channel…
          </p>
        </Card>
      </div>
    )
  }

  const { row, metrics: m, previous } = detail
  const period = customRange
    ? 'the selected date range'
    : range === 'month'
      ? 'last month'
      : 'last quarter'
  const group = GROUPS.find((g) => g.kind === kindOfRow(row))

  return (
    <div className="flex flex-col gap-4">
      <Back query={filterQuery} />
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
            <AiCallLauncher
              channel={row.label}
              projectId={projectId}
              leads={db.leads}
              ready={liveState === 'live'}
              onUpdated={refresh}
            />
            <DateRangeFilter
              value={selectedRange}
              onApply={applyCustomRange}
              onPreset={applyPreset}
            />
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

      <Campaigns rows={detail.campaigns} />

      <div className="grid gap-4">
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
      </div>

      <ChannelLeads channel={row.label} />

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
