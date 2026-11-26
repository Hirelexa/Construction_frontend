import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Download, Link2, Plus, Sparkles, UserPlus } from 'lucide-react'
import { Badge, Button, Card, Chip, EmptyState, PageHeader, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import { addDays, fmtDay, inr } from '@shared/utils/format'
import {
  exportSpend,
  loadSpend,
  loadSummary,
  parseDateRange,
  rangeDates,
  type RangeKey,
  type Row,
  type SpendFilter,
  type SpendItem,
} from './api'
import AddSourceDrawer from './AddSourceDrawer'
import ManageSourcesDrawer from './ManageSourcesDrawer'
import { AddSpendDrawer, VoidSpendModal } from './drawers'
import { GROUPS, kindOfRow } from './groups'
import ChannelChart from './ChannelChart'
import ChannelPartnersBoard from './ChannelPartnersBoard'
import ConnectChannelModal from './ConnectChannelModal'
import SpendEntries from './SpendEntries'
import { STATE_TONE } from './ui'

function ChannelCard({
  s,
  filterQuery,
  onConnect,
}: {
  s: Row
  filterQuery: string
  /** Given for a digital channel that can be connected: its card then has a Connect button. */
  onConnect?: (row: Row) => void
}) {
  return (
    <Card
      className={cn(
        'relative flex flex-col gap-2',
        s.key && 'transition-colors focus-within:border-brand hover:border-brand',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="truncate text-subheading">
          {s.key ? (
            // The whole card is the click target: the link's ::after covers it.
            <Link
              to={`/marketing/channels/${s.key}?${filterQuery}`}
              className="outline-none after:absolute after:inset-0 after:rounded-card"
            >
              {s.label}
            </Link>
          ) : (
            s.label
          )}
        </h3>
        {s.state && <Badge tone={STATE_TONE[s.state] ?? 'neutral'}>{s.state}</Badge>}
      </div>
      <div className="mt-1 grid grid-cols-3 gap-2">
        <div className="min-w-0">
          <div className="text-caption text-foreground-muted">Spend</div>
          <div className="truncate text-[20px] leading-[26px] font-semibold">
            {s.spend ? inr(s.spend) : '—'}
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-caption text-foreground-muted">Leads generated</div>
          <div className="text-[20px] leading-[26px] font-semibold">{s.leads}</div>
        </div>
        <div className="min-w-0">
          <div className="text-caption text-foreground-muted">Bookings made</div>
          <div className="text-[20px] leading-[26px] font-semibold">{s.booked}</div>
        </div>
      </div>
      {s.noLeadsYet && <p className="text-caption text-danger">No leads yet</p>}
      {s.lowVolume && s.leads > 0 && (
        <p className="text-caption text-foreground-muted">Few leads so far: too early to judge.</p>
      )}
      {onConnect && (
        <div className="mt-auto flex justify-end pt-1">
          {/* Above the card's link, which covers the whole card. */}
          <Button className="relative z-10" onClick={() => onConnect(s)}>
            <Link2 size={14} className="mr-2" /> Connect
          </Button>
        </div>
      )}
    </Card>
  )
}

function Header({ project, actions }: { project: string; actions?: ReactNode }) {
  return (
    <PageHeader
      eyebrow="Marketing"
      title="Where leads come from"
      subtitle={`Every source for ${project} in one place: what it costs, what it brings in, and whether it is worth paying for.`}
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
            Loading sources…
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
  const canSpend = useCan('marketing:spend')
  const canConnectMarketing = useCan('marketing:connect')
  const canManageLeadSources = useCan('sales:sources')
  const canConnect = canConnectMarketing || canManageLeadSources
  const canManagePartners = useCan('partners:manage')
  const [params] = useSearchParams()
  // The page shows this month. A link that carries another period (the channel pages' Back link
  // does) is still honoured, but there is no date control on this page.
  const range: RangeKey = params.get('range') === 'quarter' ? 'quarter' : 'month'
  const customRange = parseDateRange(params.get('from'), params.get('to'))
  const [spendFilter, setSpendFilter] = useState<string>('all')
  const [addSpend, setAddSpend] = useState(false)
  const [connecting, setConnecting] = useState<Row | null>(null)
  const navigate = useNavigate()
  const [addSource, setAddSource] = useState(false)
  const [manageSources, setManageSources] = useState(false)
  // What to do with a source that was just added, once its card has loaded.
  const [next, setNext] = useState<{ id: string; action: 'spend' | 'connect' } | null>(null)
  const [voiding, setVoiding] = useState<SpendItem | null>(null)
  const [rev, setRev] = useState(0)
  const refresh = () => setRev((r) => r + 1)

  const selectedRange = customRange ?? rangeDates(range)
  const { from, to } = selectedRange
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
  // The cards. A channel that is not connected yet and has no numbers is hidden, unless the person
  // may connect channels: its card is where they do it.
  const cardRows = useMemo(
    () =>
      (summary?.rows ?? []).filter(
        (r) =>
          r.state !== 'Not connected' ||
          r.leads > 0 ||
          r.spend > 0 ||
          (canConnect && r.isActive === true),
      ),
    [summary, canConnect],
  )
  const byKey = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows])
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
  const nextToConnect =
    next?.action === 'connect' ? (summary?.rows ?? []).find((r) => r.key === next.id) : undefined
  const period = customRange
    ? 'in the selected date range'
    : range === 'month'
      ? 'this month'
      : 'this quarter'
  const filterQuery = customRange
    ? new URLSearchParams({ from, to }).toString()
    : new URLSearchParams({ range }).toString()

  return (
    <div className="flex flex-col gap-4">
      <Header
        project={name}
        actions={
          canManagePartners || canManageLeadSources ? (
            <div className="flex flex-wrap items-center gap-2">
              {canManageLeadSources && (
                <>
                  <Button onClick={() => setManageSources(true)}>Manage sources</Button>
                  <Button onClick={() => setAddSource(true)}>
                    <Plus size={14} className="mr-2" /> Add source
                  </Button>
                </>
              )}
              {canManagePartners && (
                // The Partners page opens the form, so a partner is added in one place.
                <Button variant="primary" onClick={() => navigate('/partners?add=1')}>
                  <UserPlus size={14} className="mr-2" /> Add channel partner
                </Button>
              )}
            </div>
          ) : undefined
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
            Loading sources…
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
                  {best.label} is the best paid source {period}:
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
              <p>Add spend to see which sources are worth paying for.</p>
            )}
          </div>

          <section className="flex flex-col gap-5" aria-label="Channels">
            {GROUPS.map((g) => {
              const inGroup = cardRows.filter((r) => r.key && kindOfRow(r) === g.kind)
              const cards = inGroup.map((s) => (
                <ChannelCard
                  key={s.key}
                  s={s}
                  filterQuery={filterQuery}
                  onConnect={
                    canConnect && s.kind === 'digital' && s.isActive && s.state !== 'Connected'
                      ? setConnecting
                      : undefined
                  }
                />
              ))
              // Channel partners are a board of their own: the source's card and the partners.
              if (g.kind === 'partners') {
                return <ChannelPartnersBoard key={g.kind} sourceCards={cards} />
              }
              if (inGroup.length === 0) return null
              return (
                <section key={g.kind} aria-label={g.label} className="flex flex-col gap-3">
                  <h2 className="text-heading">
                    {g.label}{' '}
                    <span className="text-caption font-normal text-foreground-muted">
                      {inGroup.length} {inGroup.length === 1 ? 'source' : 'sources'} ·
                      {inGroup.reduce((n, r) => n + r.leads, 0)} leads
                    </span>
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards}</div>
                </section>
              )
            })}
            {rows.some((r) => !r.key) && (
              <section aria-label="No channel" className="flex flex-col gap-3">
                <h2 className="text-heading">No source</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {rows
                    .filter((r) => !r.key)
                    .map((s) => (
                      <ChannelCard key="none" s={s} filterQuery={filterQuery} />
                    ))}
                </div>
              </section>
            )}
          </section>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-eyebrow uppercase text-foreground-muted">Source results</div>
              <h2 className="text-heading">How each source is doing</h2>
              <div className="text-caption text-foreground-muted" aria-live="polite">
                {customRange
                  ? 'Custom date range'
                  : range === 'month'
                    ? 'This month'
                    : 'This quarter'}
                {summary
                  ? ` · ${fmtDay(summary.from)} – ${fmtDay(addDays(summary.to, -1))} ${summary.to.slice(0, 4)}`
                  : ''}
                {summary && summaryAsync.loading ? ' · Updating…' : ''}
              </div>
            </div>
          </div>
          <ChannelChart rows={rows} busy={summaryAsync.loading} ready={Boolean(summary)} />
          <div className="mt-4 thin-scroll overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Source', 'Cost per lead', 'Visit rate', 'Cost per booking', 'Verdict'].map(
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
            <SpendEntries
              rows={spendRows}
              loading={first.loading}
              canVoid={canSpend}
              onVoid={setVoiding}
            />
          )}
          {nextCursor && (
            <Button className="mt-3" onClick={() => void loadMore()}>
              Show more
            </Button>
          )}
        </Card>
      </div>

      <AddSourceDrawer
        open={addSource}
        onClose={() => setAddSource(false)}
        onSaved={refresh}
        onNext={(action, id) => setNext({ id, action })}
      />
      <ManageSourcesDrawer
        open={manageSources}
        onClose={() => setManageSources(false)}
        onChanged={refresh}
      />
      {/* Remounted for each new source, so the spend form starts on it. It opens once the card is there. */}
      <AddSpendDrawer
        key={next?.id ?? 'none'}
        open={addSpend || (next?.action === 'spend' && channels.some((c) => c.id === next.id))}
        onClose={() => (setAddSpend(false), setNext(null))}
        projectId={projectId}
        channels={channels}
        defaultSourceId={next?.action === 'spend' ? next.id : undefined}
        onSaved={refresh}
      />
      <VoidSpendModal
        entry={voiding}
        projectId={projectId}
        onClose={() => setVoiding(null)}
        onDone={refresh}
      />
      <ConnectChannelModal
        open={connecting !== null || nextToConnect !== undefined}
        projectId={projectId}
        rows={connecting ? [connecting] : nextToConnect ? [nextToConnect] : []}
        canConnect={canConnect}
        onClose={() => (setConnecting(null), setNext(null))}
        onChanged={refresh}
      />
    </div>
  )
}
