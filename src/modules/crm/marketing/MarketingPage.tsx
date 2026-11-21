import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar,
  Download,
  Image as ImageIcon,
  Link2,
  Megaphone,
  Paperclip,
  Plus,
  Sparkles,
} from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Chip,
  EmptyState,
  PageHeader,
  ProgressBar,
  Segmented,
  useToast,
  type BadgeTone,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useDataset } from '@shared/data/store'
import type { LeadStage } from '@shared/data/types'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import { addDays, fmtDay, fmtDayTime, inr } from '@shared/utils/format'
import {
  exportSpend,
  loadSpend,
  loadSummary,
  rangeDates,
  type RangeKey,
  type Row,
  type SpendFilter,
  type SpendItem,
} from './api'
import { AddSpendDrawer, VoidSpendModal } from './drawers'
import ValueMap from './ValueMap'

const STATE_TONE: Record<string, BadgeTone> = {
  Connected: 'success',
  'Built in': 'info',
  Manual: 'neutral',
  'Not connected': 'outline',
}
const STAGE_TONE: Record<LeadStage, BadgeTone> = {
  New: 'info',
  Contacted: 'neutral',
  'Visit booked': 'success',
  Visited: 'success',
  Booked: 'dark',
  Lost: 'danger',
}
const ORIGIN_LABEL = { manual: 'Manual', invoice: 'Invoice', synced: 'Synced' } as const

function ChannelCard({ s, max }: { s: Row; max: number }) {
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-subheading">{s.label}</h3>
        {s.state && <Badge tone={STATE_TONE[s.state] ?? 'neutral'}>{s.state}</Badge>}
      </div>
      <div>
        <span className="text-[28px] leading-[32px] font-semibold">{s.leads}</span>{' '}
        <span className="text-caption text-foreground-muted">leads</span>
      </div>
      <ProgressBar value={max ? (s.leads / max) * 100 : 0} label={`${s.label} leads`} />
      <div className="mt-1 grid grid-cols-3 gap-1 text-[11.5px]">
        <div>
          <div className="text-foreground-muted">Spend</div>
          <div className="text-subheading">{s.spend ? inr(s.spend) : '—'}</div>
        </div>
        <div>
          <div className="text-foreground-muted">Per lead</div>
          <div className={cn('text-subheading', s.noLeadsYet && 'text-danger')}>
            {s.noLeadsYet ? 'No leads yet' : s.perLead !== null ? inr(s.perLead) : '—'}
          </div>
        </div>
        <div>
          <div className="text-foreground-muted">Bookings</div>
          <div className="text-subheading">{s.booked}</div>
        </div>
      </div>
      {s.lowVolume && s.leads > 0 && (
        <p className="text-caption text-foreground-muted">Few leads so far: too early to judge.</p>
      )}
    </Card>
  )
}

function Header({ project, actions }: { project: string; actions?: ReactNode }) {
  return (
    <PageHeader
      eyebrow="Marketing"
      title="Where leads come from"
      subtitle={`Every channel for ${project} in one place: what it costs, what it brings in, and whether it is worth paying for.`}
      actions={actions}
    />
  )
}

export default function MarketingPage() {
  const project = useProject()
  // Keyed by project so switching projects starts a fresh load.
  return <Loader key={project.id} name={project.name} />
}

function Loader({ name }: { name: string }) {
  const found = useAsync(`project:${name}`, () => findProjectId(name))
  if (found.data) return <MarketingView projectId={found.data} name={name} />
  return (
    <div className="flex flex-col gap-4">
      <Header project={name} />
      {found.error ? (
        <EmptyState title="Could not load marketing" description={errorMessage(found.error)} />
      ) : found.loading ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading channels…
          </p>
        </Card>
      ) : (
        <EmptyState
          title={`${name} is not set up in the backend yet`}
          description="Ask an administrator to create the project before recording marketing spend."
        />
      )}
    </div>
  )
}

function MarketingView({ projectId, name }: { projectId: string; name: string }) {
  const toast = useToast()
  const d = useDataset() // only the "Newest leads" table: leads are not connected yet
  const canSpend = useCan('marketing:spend')
  const [range, setRange] = useState<RangeKey>('month')
  const [spendFilter, setSpendFilter] = useState<string>('all')
  const [channelFilter, setChannelFilter] = useState<string>('all')
  const [addSpend, setAddSpend] = useState(false)
  const [voiding, setVoiding] = useState<SpendItem | null>(null)
  const [rev, setRev] = useState(0)
  const refresh = () => setRev((r) => r + 1)

  const { from, to } = rangeDates(range)
  const summaryAsync = useAsync(`summary:${projectId}:${from}:${to}:${rev}`, () =>
    loadSummary(projectId, from, to),
  )
  const summary = summaryAsync.data

  const filter: SpendFilter = {
    from,
    to,
    sourceId: spendFilter === 'all' ? undefined : spendFilter,
  }
  const logKey = `log:${projectId}:${from}:${to}:${spendFilter}:${rev}`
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

  const rows = useMemo(
    () =>
      (summary?.rows ?? []).filter(
        (r) => r.state !== 'Not connected' || r.leads > 0 || r.spend > 0,
      ),
    [summary],
  )
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows])
  const max = Math.max(1, ...rows.map((r) => r.leads))
  const best = summary?.best ? byKey.get(summary.best) : undefined
  const worst = summary?.worst ? byKey.get(summary.worst) : undefined
  const ranked = useMemo(
    () =>
      (summary?.ranking ?? []).flatMap((key) => {
        const row = byKey.get(key)
        return row ? [row] : []
      }),
    [summary, byKey],
  )
  const channels = useMemo(
    () =>
      (summary?.rows ?? []).flatMap((r) =>
        r.key && r.isActive ? [{ id: r.key, name: r.label }] : [],
      ),
    [summary],
  )
  const period = range === 'month' ? 'this month' : 'this quarter'

  const channelName = useMemo(() => new Map(d.channels.map((c) => [c.id, c.name])), [d.channels])
  const leadRows = useMemo(
    () =>
      d.leads.filter((l) => channelFilter === 'all' || l.channelId === channelFilter).slice(0, 8),
    [d.leads, channelFilter],
  )
  const duplicates = d.leads.filter((l) => l.duplicateOf)

  const soon = 'Not available yet'
  return (
    <div className="flex flex-col gap-4">
      <Header
        project={name}
        actions={
          <>
            {summary && (
              <span className="inline-flex items-center gap-2 rounded-full border border-brand bg-pale px-3 py-[7px] text-caption font-medium text-brand">
                <Calendar size={13} /> {fmtDay(summary.from)} – {fmtDay(addDays(summary.to, -1))}{' '}
                {summary.to.slice(0, 4)}
              </span>
            )}
            <Button disabled title={soon}>
              <ImageIcon size={14} className="mr-2" /> Assets
            </Button>
            <Button disabled title={soon}>
              <Megaphone size={14} className="mr-2" /> Bulk send
            </Button>
            <Button disabled title={soon}>
              <Link2 size={14} className="mr-2" /> Connect channel
            </Button>
            <Button
              variant="primary"
              disabled={!canSpend || channels.length === 0}
              title={canSpend ? undefined : 'You need the Record spend permission'}
              onClick={() => setAddSpend(true)}
            >
              <Plus size={14} className="mr-2" /> Add spend
            </Button>
          </>
        }
      />

      {summaryAsync.error ? (
        <EmptyState
          title="Could not load marketing"
          description={errorMessage(summaryAsync.error)}
        />
      ) : !summary ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading channels…
          </p>
        </Card>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-card border border-line bg-pale px-4 py-3 text-body">
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-control bg-brand text-white">
              <Sparkles size={15} />
            </span>
            {best && worst ? (
              <p>
                <strong>
                  {best.label} is the best paid channel {period}:
                </strong>{' '}
                {best.perLead !== null ? `${inr(best.perLead)} a lead and ` : ''}
                {best.booked} bookings.{' '}
                {worst.perBooking !== null
                  ? `${worst.label} costs ${inr(worst.perBooking)} for each booking it brings.`
                  : `${worst.label} has spent ${inr(worst.spend)} with no bookings yet.`}
              </p>
            ) : rows.some((r) => r.noLeadsYet) ? (
              <p>
                <strong>
                  {rows
                    .filter((r) => r.noLeadsYet)
                    .map((r) => r.label)
                    .join(', ')}
                </strong>{' '}
                {rows.filter((r) => r.noLeadsYet).length === 1 ? 'has' : 'have'} spend but no leads
                yet {period}.
              </p>
            ) : (
              <p>Add spend to see which channels are worth paying for.</p>
            )}
          </div>

          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Channels">
            {rows.map((s) => (
              <ChannelCard key={s.key ?? 'none'} s={s} max={max} />
            ))}
            <div className="rounded-card bg-navy p-card text-white">
              <div className="flex items-center justify-between">
                <h3 className="text-subheading">All channels</h3>
                <span className="rounded-full bg-white/15 px-2 py-[2px] text-tag">
                  {range === 'month' ? 'This month' : 'Quarter'}
                </span>
              </div>
              <div className="mt-2">
                <span className="text-[28px] leading-[32px] font-semibold">
                  {summary.total.leads}
                </span>{' '}
                <span className="text-caption text-white/70">leads</span>
              </div>
              <div className="mt-2 h-[8px] rounded-full bg-white/20">
                <div className="h-full w-full rounded-full bg-brand" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-caption">
                <div>
                  <div className="text-white/60">Spend</div>
                  <div className="text-subheading">{inr(summary.total.spend)}</div>
                </div>
                <div>
                  <div className="text-white/60">Per lead</div>
                  <div className="text-subheading">
                    {summary.total.perLead !== null ? inr(summary.total.perLead) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-white/60">Bookings</div>
                  <div className="text-subheading">{summary.total.booked}</div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Value map</div>
              <h2 className="text-heading">Which channels are worth paying for</h2>
            </div>
            <Segmented
              label="Range"
              value={range}
              onChange={setRange}
              options={[
                { id: 'month', label: 'This month' },
                { id: 'quarter', label: 'Quarter' },
              ]}
            />
          </div>
          <ValueMap
            stats={rows.map((r) => ({
              id: r.key ?? 'none',
              name: r.label,
              leads: r.leads,
              perLead: r.perLead,
              visitRate: (r.visitRate ?? 0) * 100,
            }))}
          />
          <div className="mt-2 thin-scroll overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Channel', 'Cost per lead', 'Visit rate', 'Cost per booking', 'Verdict'].map(
                    (h) => (
                      <th key={h} className="border-b border-line px-2 py-2 font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {ranked.map((s, i) => {
                  const scale = i < ranked.length / 2 && (s.visitRate ?? 0) >= 0.15
                  return (
                    <tr key={s.key} className="border-b border-line">
                      <td className="px-2 py-2 font-semibold">{s.label}</td>
                      <td className="px-2 py-2">
                        {s.noLeadsYet ? 'No leads yet' : s.perLead !== null ? inr(s.perLead) : '—'}
                      </td>
                      <td className="px-2 py-2">
                        {s.visitRate !== null ? `${Math.round(s.visitRate * 100)}%` : '—'}
                      </td>
                      <td className="px-2 py-2">
                        {s.perBooking !== null ? inr(s.perBooking) : '—'}
                      </td>
                      <td className="px-2 py-2">
                        {s.noLeadsYet ? (
                          <Badge tone="danger">Spent, no leads</Badge>
                        ) : s.lowVolume ? (
                          <Badge tone="neutral">Too early</Badge>
                        ) : (
                          <Badge tone={scale ? 'success' : 'warning'}>
                            {scale ? 'Scale up' : 'Fix or cut'}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <div className="flex items-start justify-between">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Money out</div>
              <h2 className="text-heading">Spend log</h2>
              {first.data && (
                <div className="text-caption text-foreground-muted">
                  {first.data.count} entries · {inr(first.data.total)}
                </div>
              )}
            </div>
            <div className="flex gap-1">
              <Button
                className="h-[30px] px-[10px] text-caption"
                aria-label="Export spend"
                onClick={() =>
                  void exportSpend(projectId, filter).catch((e: unknown) => toast(errorMessage(e)))
                }
              >
                <Download size={12} />
              </Button>
              <Button
                className="h-[30px] px-[10px] text-caption"
                disabled={!canSpend || channels.length === 0}
                onClick={() => setAddSpend(true)}
              >
                <Plus size={12} className="mr-1" /> Add
              </Button>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            <Chip active={spendFilter === 'all'} onClick={() => setSpendFilter('all')}>
              All
            </Chip>
            {rows
              .filter((r) => r.key && r.spend > 0)
              .map((r) => (
                <Chip
                  key={r.key}
                  active={spendFilter === r.key}
                  onClick={() => setSpendFilter(r.key as string)}
                >
                  {r.label}
                </Chip>
              ))}
          </div>
          {first.error ? (
            <p role="alert" className="mt-3 text-body text-danger">
              {errorMessage(first.error)}
            </p>
          ) : (
            <ul
              className={cn('mt-3 flex flex-col gap-3', first.loading && 'opacity-60')}
              aria-busy={first.loading}
            >
              {spendRows.map((s) => (
                <li key={s.id} className={cn('flex items-start gap-3', s.voided && 'opacity-60')}>
                  <span
                    className={cn(
                      'mt-[6px] h-[8px] w-[8px] shrink-0 rounded-full',
                      s.voided ? 'bg-line-input' : 'bg-peach',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-subheading">{s.source}</div>
                    <div className="truncate text-caption text-foreground-muted">
                      {fmtDay(s.date)} · {s.campaign ?? 'No campaign'}
                    </div>
                    {s.voided && (
                      <div className="text-caption text-foreground-muted">
                        Voided: {s.voidReason}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className={cn('text-subheading', s.voided && 'line-through')}>
                      {inr(s.amount)}
                    </div>
                    <div className="flex items-center justify-end gap-1 text-caption text-foreground-muted">
                      {s.files > 0 && <Paperclip size={11} aria-label={`${s.files} files`} />}
                      {s.voided ? 'Voided' : ORIGIN_LABEL[s.origin]}
                    </div>
                    {canSpend && !s.voided && (
                      <button
                        type="button"
                        className="text-caption text-brand"
                        onClick={() => setVoiding(s)}
                      >
                        Void
                      </button>
                    )}
                  </div>
                </li>
              ))}
              {spendRows.length === 0 && !first.loading && (
                <li className="text-body text-foreground-muted">No spend in this range.</li>
              )}
            </ul>
          )}
          {nextCursor && (
            <Button className="mt-3" onClick={() => void loadMore()}>
              Show more
            </Button>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-eyebrow uppercase text-foreground-muted">Lead source</div>
            <h2 className="text-heading">Newest leads and where they came from</h2>
            <p className="text-caption text-foreground-muted">
              Sample leads: this table connects when Leads does.
            </p>
          </div>
          <Link to="/sales/leads">
            <Button>Open in Sales</Button>
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap gap-1">
          <Chip active={channelFilter === 'all'} onClick={() => setChannelFilter('all')}>
            All channels
          </Chip>
          {d.channels.map((c) => (
            <Chip key={c.id} active={channelFilter === c.id} onClick={() => setChannelFilter(c.id)}>
              {c.name}
            </Chip>
          ))}
        </div>
        <div className="thin-scroll mt-3 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['Lead', 'Source', 'Campaign', 'Arrived', 'Stage'].map((h) => (
                  <th key={h} className="border-b border-line px-2 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {leadRows.map((l) => (
                <tr key={l.id} className="border-b border-line">
                  <td className="px-2 py-[10px] font-semibold">
                    {l.name}
                    {l.duplicateOf && (
                      <Badge tone="warning" className="ml-2" title={`Merged with ${l.duplicateOf}`}>
                        Duplicate merged
                      </Badge>
                    )}
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone="outline">{channelName.get(l.channelId)}</Badge>
                  </td>
                  <td className="px-2 py-[10px] text-foreground-muted">{l.campaign}</td>
                  <td className="px-2 py-[10px] text-foreground-muted">
                    {fmtDayTime(l.arrivedAt)}
                  </td>
                  <td className="px-2 py-[10px]">
                    <Badge tone={STAGE_TONE[l.stage]}>{l.stage}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-caption text-foreground-muted">
          {duplicates.length} leads arrived from a second channel and were merged into the original
          instead of being stored twice.
        </p>
      </Card>

      <AddSpendDrawer
        open={addSpend}
        onClose={() => setAddSpend(false)}
        projectId={projectId}
        channels={channels}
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
