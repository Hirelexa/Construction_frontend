import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChartNoAxesColumn } from 'lucide-react'
import {
  MAX_PERIOD_DAYS,
  loadCampaignResults,
  loadOverview,
  loadSources,
  loadTrend,
  presetPeriod,
  type Attribution,
  type CampaignResult,
  type GroupBy,
  type Overview,
  type Period,
  type PeriodPreset,
  type SourceRow,
  type Totals,
  type TrendInterval,
} from '@shared/api/analytics'
import { kindLabel, statusLabel, type CampaignStatus } from '@shared/api/campaigns'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import {
  Badge,
  Card,
  DataTable,
  EmptyState,
  Input,
  PageHeader,
  Segmented,
  StatTile,
  type Column,
} from '@shared/components'
import { addDays, daysBetween, fmtDay, fmtDayYear, inrShort } from '@shared/utils/format'
import { FunnelBars, TrendChart } from './AnalyticsCharts'
import { STATUS_TONE } from './campaignText'

type Props = { projectId: string; projectName: string }
type Choice = PeriodPreset | 'custom'

const PERIODS: readonly { id: Choice; label: string }[] = [
  { id: '30d', label: 'Last 30 days' },
  { id: '90d', label: 'Last 90 days' },
  { id: 'year', label: 'This year' },
  { id: 'custom', label: 'Custom' },
]

// --- formatting -------------------------------------------------------------------------------------

const count = (n: number) => n.toLocaleString('en-IN')
const money = (n: number | null) => (n === null ? '—' : inrShort(n))
/** 42%, 12.5%, 0.97%: small rates keep two decimals so they do not round to nothing. */
const rate = (r: number | null) =>
  r === null ? '—' : `${Number((r * 100).toFixed(r < 0.1 ? 2 : 1))}%`

/** Revenue for each rupee spent: "3.2×". */
const roasText = (r: number | null) => (r === null ? '—' : `${Number(r.toFixed(2))}×`)

/** 25 min, 3.5 h, 2.1 days. */
function hoursText(h: number | null): string {
  if (h === null) return '—'
  if (h < 1) return `${Math.round(h * 60)} min`
  if (h < 48) return `${Number(h.toFixed(1))} h`
  return `${Number((h / 24).toFixed(1))} days`
}

/** "1 Sep – 25 Nov 2026" for a period whose `to` is the day after its last day. */
const periodText = (p: Period) => `${fmtDay(p.from)} – ${fmtDayYear(addDays(p.to, -1))}`

/** How a count or an amount moved since the previous period, in plain words. */
function change(now: number | null, before: number | null): string {
  if (now === null || before === null) return 'No figure to compare'
  if (before === 0) return now === 0 ? 'Same as previous period' : 'None in previous period'
  const diff = Math.round(((now - before) / before) * 100)
  if (diff === 0) return 'Same as previous period'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)}% vs previous period`
}

/** A rate's move in percentage points. */
function pointChange(now: number | null, before: number | null): string {
  if (now === null || before === null) return 'No figure to compare'
  const diff = Number(((now - before) * 100).toFixed(1))
  if (diff === 0) return 'Same as previous period'
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)} pts vs previous period`
}

// --- the page ---------------------------------------------------------------------------------------

export default function AnalyticsPage({ projectId, projectName }: Props) {
  const [choice, setChoice] = useState<Choice>('90d')
  const [custom, setCustom] = useState(() => {
    const p = presetPeriod('30d')
    return { from: p.from, last: addDays(p.to, -1) }
  })
  const [lastGood, setLastGood] = useState<Period>(() => presetPeriod('90d'))

  const customError =
    choice !== 'custom'
      ? null
      : !custom.from || !custom.last
        ? 'Pick both dates.'
        : custom.last < custom.from
          ? 'The end date is before the start date.'
          : daysBetween(custom.from, custom.last) + 1 > MAX_PERIOD_DAYS
            ? `Pick at most ${MAX_PERIOD_DAYS} days.`
            : null
  // While the custom dates are being typed, the last good period stays on screen.
  const period: Period =
    choice === 'custom'
      ? customError
        ? lastGood
        : { from: custom.from, to: addDays(custom.last, 1) }
      : presetPeriod(choice)
  if (period.from !== lastGood.from || period.to !== lastGood.to) setLastGood(period)

  const pick = (next: Choice) => {
    if (next === 'custom') setCustom({ from: period.from, last: addDays(period.to, -1) })
    setChoice(next)
  }

  const span = `${projectId}:${period.from}:${period.to}`
  const overview = useAsync(`analytics:overview:${span}`, () => loadOverview(projectId, period))

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow={`Campaign · ${projectName}`}
        title="Analytics"
        subtitle="How leads turn into bookings, what each step costs and how fast the team answers."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Period" value={choice} onChange={pick} options={PERIODS} />
        {choice === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-caption text-foreground-body">
            <Input
              type="date"
              aria-label="From"
              value={custom.from}
              max={custom.last || undefined}
              onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
              className="w-[160px]"
            />
            <span aria-hidden="true">to</span>
            <Input
              type="date"
              aria-label="To"
              value={custom.last}
              min={custom.from || undefined}
              onChange={(e) => setCustom((c) => ({ ...c, last: e.target.value }))}
              className="w-[160px]"
            />
          </div>
        )}
        <span className="text-caption text-foreground-muted" aria-live="polite">
          {customError ? (
            <span role="alert" className="text-danger">
              {customError}
            </span>
          ) : overview.data ? (
            `${periodText(overview.data.period)} · compared with ${periodText(overview.data.previousPeriod)}${overview.loading ? ' · Updating…' : ''}`
          ) : (
            periodText(period)
          )}
        </span>
      </div>

      {overview.error ? (
        <EmptyState title="Could not load analytics" description={errorMessage(overview.error)} />
      ) : !overview.data ? (
        <Card>
          <p role="status" className="text-body text-foreground-muted">
            Loading analytics…
          </p>
        </Card>
      ) : overview.data.current.leads === 0 && overview.data.current.spend === 0 ? (
        <EmptyState
          icon={<ChartNoAxesColumn size={28} aria-hidden="true" />}
          title="Nothing in this period"
          description={`No leads and no spend in ${periodText(overview.data.period)}. Try a longer period.`}
        />
      ) : (
        <>
          <KeyFigures overview={overview.data} />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Card role="region" aria-label="Funnel" className="flex flex-col gap-3">
              <SectionTitle
                title="Funnel"
                note="Leads that came in during the period and how far they have got. Each step shows its share of the step before."
              />
              <FunnelBars steps={funnelSteps(overview.data.current)} />
            </Card>
            <Trend projectId={projectId} period={period} />
          </div>
          <SourceTable projectId={projectId} period={period} />
        </>
      )}
      <CampaignTable projectId={projectId} />
    </div>
  )
}

function SectionTitle({
  title,
  note,
  actions,
}: {
  title: string
  note?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-subheading text-foreground-ink">{title}</h2>
        {note && <p className="text-caption text-foreground-muted">{note}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const funnelSteps = (t: Totals) => [
  { label: 'Leads', value: t.leads },
  { label: 'Contacted', value: t.contacted },
  { label: 'Qualified', value: t.qualified },
  { label: 'Site visits', value: t.siteVisits },
  { label: 'Opportunities', value: t.opportunities },
  { label: 'Bookings', value: t.bookings },
]

// --- key figures ------------------------------------------------------------------------------------

function KeyFigures({ overview }: { overview: Overview }) {
  const now = overview.current
  const before = overview.previous
  const answered = now.firstResponse.withinHourRate
  const tiles = [
    { label: 'Leads', value: count(now.leads), note: change(now.leads, before.leads) },
    {
      label: 'Qualified',
      value: count(now.qualified),
      note: change(now.qualified, before.qualified),
    },
    {
      label: 'Site visits',
      value: count(now.siteVisits),
      note: change(now.siteVisits, before.siteVisits),
    },
    { label: 'Bookings', value: count(now.bookings), note: change(now.bookings, before.bookings) },
    { label: 'Spend', value: inrShort(now.spend), note: change(now.spend, before.spend) },
    {
      label: 'Cost per lead',
      value: money(now.perLead),
      note: change(now.perLead, before.perLead),
    },
    {
      label: 'Cost per qualified lead',
      value: money(now.perQualified),
      note: change(now.perQualified, before.perQualified),
    },
    {
      label: 'Cost per booking',
      value: money(now.perBooking),
      note: change(now.perBooking, before.perBooking),
    },
    { label: 'Revenue', value: inrShort(now.revenue), note: change(now.revenue, before.revenue) },
    {
      label: 'ROAS',
      value: roasText(now.roas),
      note: now.roas === null ? 'No spend to compare with' : change(now.roas, before.roas),
    },
    {
      label: 'Contact rate',
      value: rate(now.contactRate),
      note: pointChange(now.contactRate, before.contactRate),
    },
    {
      label: 'Qualification rate',
      value: rate(now.qualificationRate),
      note: pointChange(now.qualificationRate, before.qualificationRate),
    },
    {
      label: 'No-show rate',
      value: rate(now.visits?.noShowRate ?? null),
      note: now.visits
        ? `${count(now.visits.noShows)} of ${count(now.visits.planned)} visits · ${pointChange(
            now.visits.noShowRate,
            before.visits?.noShowRate ?? null,
          )}`
        : 'No visits planned',
    },
    {
      label: 'Lead to booking',
      value: rate(now.leadToBooking),
      note: pointChange(now.leadToBooking, before.leadToBooking),
    },
    {
      label: 'First response (median)',
      value: hoursText(now.firstResponse.medianHours),
      note:
        answered === null
          ? 'No leads to answer'
          : `${rate(answered)} within 1 hour · ${
              before.firstResponse.medianHours === null
                ? 'none before'
                : `was ${hoursText(before.firstResponse.medianHours)}`
            }`,
    },
  ]
  return (
    <section
      aria-label="Key figures"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5"
    >
      {tiles.map((t) => (
        <StatTile key={t.label} label={t.label} value={t.value} note={t.note} />
      ))}
    </section>
  )
}

// --- trend ------------------------------------------------------------------------------------------

function Trend({ projectId, period }: { projectId: string; period: Period }) {
  const [interval, setTrendInterval] = useState<TrendInterval>('week')
  const trend = useAsync(
    `analytics:trend:${projectId}:${period.from}:${period.to}:${interval}`,
    () => loadTrend(projectId, period, interval),
  )
  return (
    <Card role="region" aria-label="Over time" className="flex flex-col gap-3">
      <SectionTitle
        title="Over time"
        note="Leads by the week or month they came in, and how many of them qualified and booked."
        actions={
          <Segmented
            label="Interval"
            value={interval}
            onChange={setTrendInterval}
            options={[
              { id: 'week', label: 'Weekly' },
              { id: 'month', label: 'Monthly' },
            ]}
          />
        }
      />
      {trend.error ? (
        <p className="text-body text-danger">{errorMessage(trend.error)}</p>
      ) : !trend.data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : (
        <div className={trend.loading ? 'opacity-50 transition-opacity' : undefined}>
          <TrendChart points={trend.data} interval={interval} />
        </div>
      )}
    </Card>
  )
}

// --- sources ----------------------------------------------------------------------------------------

type SourceLine = SourceRow & { total?: boolean }

const sourceColumns = (groupBy: GroupBy): Column<SourceLine>[] => [
  {
    id: 'label',
    header: groupBy === 'source' ? 'Source' : 'Campaign name',
    width: 180,
    render: (r) => (r.total ? <strong>{r.label}</strong> : r.label),
  },
  { id: 'leads', header: 'Leads', width: 80, render: (r) => count(r.leads) },
  { id: 'contacted', header: 'Contacted', width: 100, render: (r) => count(r.contacted) },
  { id: 'qualified', header: 'Qualified', width: 96, render: (r) => count(r.qualified) },
  { id: 'visits', header: 'Site visits', width: 100, render: (r) => count(r.siteVisits) },
  {
    id: 'opportunities',
    header: 'Opportunities',
    width: 120,
    render: (r) => count(r.opportunities),
  },
  { id: 'bookings', header: 'Bookings', width: 96, render: (r) => count(r.bookings) },
  { id: 'spend', header: 'Spend', width: 100, render: (r) => (r.spend ? inrShort(r.spend) : '—') },
  {
    id: 'perLead',
    header: 'Per lead',
    width: 100,
    render: (r) => (r.spend > 0 && r.leads === 0 ? 'No leads yet' : money(r.perLead)),
  },
  { id: 'perQualified', header: 'Per qualified', width: 116, render: (r) => money(r.perQualified) },
  { id: 'perBooking', header: 'Per booking', width: 110, render: (r) => money(r.perBooking) },
  { id: 'rate', header: 'Lead to booking', width: 130, render: (r) => rate(r.leadToBooking) },
]

function SourceTable({ projectId, period }: { projectId: string; period: Period }) {
  const [attribution, setAttribution] = useState<Attribution>('first')
  const [groupBy, setGroupBy] = useState<GroupBy>('source')
  const key = `analytics:sources:${projectId}:${period.from}:${period.to}:${attribution}:${groupBy}`
  const sources = useAsync(key, () => loadSources(projectId, period, attribution, groupBy))
  const data = sources.data
  const rows: SourceLine[] = data
    ? [
        ...data.rows,
        {
          ...data.total,
          key: '__total__',
          label: 'Total',
          total: true,
        },
      ]
    : []
  return (
    <Card role="region" aria-label="Where leads come from" className="flex flex-col gap-3">
      <SectionTitle
        title="Where leads come from"
        note="First touch credits each lead to where the person first came from; last touch, to their latest enquiry; linear shares it equally across every enquiry, so counts can be fractions. Spend stays where it was paid."
        actions={
          <>
            <Segmented
              label="Attribution"
              value={attribution}
              onChange={setAttribution}
              options={[
                { id: 'first', label: 'First touch' },
                { id: 'last', label: 'Last touch' },
                { id: 'linear', label: 'Linear' },
              ]}
            />
            <Segmented
              label="Group"
              value={groupBy}
              onChange={setGroupBy}
              options={[
                { id: 'source', label: 'By source' },
                { id: 'campaign', label: 'By campaign name' },
              ]}
            />
          </>
        }
      />
      {sources.error ? (
        <p className="text-body text-danger">{errorMessage(sources.error)}</p>
      ) : !data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : (
        <div
          aria-busy={sources.loading ? true : undefined}
          className={sources.loading ? 'opacity-50 transition-opacity' : undefined}
        >
          <DataTable
            columns={sourceColumns(groupBy)}
            rows={rows}
            rowKey={(r) => r.key ?? '__other__'}
            emptyMessage="No leads or spend in this period."
          />
          {data.folded > 0 && (
            <p className="mt-2 text-caption text-foreground-muted">
              {count(data.folded)} smaller {data.folded === 1 ? 'row is' : 'rows are'} added into
              Other / not set.
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

// --- campaigns --------------------------------------------------------------------------------------

function peopleNote(c: CampaignResult): string | null {
  if (c.peopleBasis === 'not_started') return 'Not started'
  if (c.peopleBasis === 'no_tracking_name') return 'No campaign name'
  return null
}

const campaignColumns: Column<CampaignResult>[] = [
  {
    id: 'name',
    header: 'Campaign',
    width: 200,
    render: (c) => (
      <Link to={`/crm/campaign/campaigns/${c.id}`} className="hover:text-brand hover:underline">
        {c.name}
      </Link>
    ),
  },
  { id: 'kind', header: 'Type', width: 110, render: (c) => kindLabel(c.kind) },
  {
    id: 'status',
    header: 'Status',
    width: 110,
    render: (c) => (
      <Badge tone={STATUS_TONE[c.status as CampaignStatus] ?? 'neutral'}>
        {statusLabel(c.status)}
      </Badge>
    ),
  },
  {
    id: 'people',
    header: 'People',
    width: 110,
    render: (c) => {
      const note = peopleNote(c)
      return note ? <span className="text-foreground-muted">{note}</span> : count(c.people)
    },
  },
  { id: 'qualified', header: 'Qualified', width: 96, render: (c) => count(c.qualified) },
  { id: 'visits', header: 'Site visits', width: 100, render: (c) => count(c.siteVisits) },
  { id: 'converted', header: 'Converted', width: 100, render: (c) => count(c.converted) },
  { id: 'booked', header: 'Booked', width: 90, render: (c) => count(c.booked) },
  {
    id: 'spend',
    header: 'Spend',
    width: 130,
    render: (c) =>
      c.spend === null ? (
        '—'
      ) : (
        <span>
          {inrShort(c.spend)}{' '}
          <span className="text-caption text-foreground-muted">
            {c.spendBasis === 'recorded' ? 'recorded' : 'tracked'}
          </span>
        </span>
      ),
  },
  { id: 'perQualified', header: 'Per qualified', width: 116, render: (c) => money(c.perQualified) },
  { id: 'perBooking', header: 'Per booking', width: 110, render: (c) => money(c.perBooking) },
  {
    id: 'revenue',
    header: 'Revenue',
    width: 110,
    render: (c) => (c.revenue ? inrShort(c.revenue) : '—'),
  },
  { id: 'roas', header: 'ROAS', width: 80, render: (c) => roasText(c.roas) },
  { id: 'sent', header: 'Sent', width: 80, render: (c) => count(c.sent) },
  { id: 'delivered', header: 'Delivered', width: 96, render: (c) => count(c.delivered) },
  {
    id: 'responseRate',
    header: 'Response rate',
    width: 120,
    render: (c) => rate(c.responseRate),
  },
]

function CampaignTable({ projectId }: { projectId: string }) {
  const results = useAsync(`analytics:campaigns:${projectId}`, () => loadCampaignResults(projectId))
  const data = results.data
  return (
    <Card role="region" aria-label="Campaigns" className="flex flex-col gap-3">
      <SectionTitle
        title="Campaigns"
        note="Each campaign over its whole life, not only this period. Spend is the amount recorded on the campaign, or else the Marketing spend with its campaign name."
      />
      {results.error ? (
        <p className="text-body text-danger">{errorMessage(results.error)}</p>
      ) : !data ? (
        <p role="status" className="text-body text-foreground-muted">
          Loading…
        </p>
      ) : data.total === 0 ? (
        <p className="text-body text-foreground-muted">
          No campaigns yet.{' '}
          <Link to="/crm/campaign/campaigns" className="text-brand hover:underline">
            Plan one
          </Link>{' '}
          to see its results here.
        </p>
      ) : (
        <>
          <DataTable columns={campaignColumns} rows={data.items} rowKey={(c) => c.id} />
          {data.total > data.items.length && (
            <p className="text-caption text-foreground-muted">
              The newest {count(data.items.length)} of {count(data.total)} campaigns.
            </p>
          )}
        </>
      )}
    </Card>
  )
}
