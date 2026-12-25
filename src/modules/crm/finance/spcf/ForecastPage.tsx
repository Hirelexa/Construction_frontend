import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Select,
  StatTile,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import {
  IntentKeys,
  forecasts,
  isPending,
  salesPlans,
  type Forecast,
  type Job,
  type Funding,
  type Period,
  everyPage,
} from '@shared/api/planning'
import {
  ProjectBoundary,
  NamedSelect,
  PickerField,
  useLatestForecast,
  QueryBoundary,
  bankAccountOptions,
  displayMoney,
  monthLabel,
  useRc2Query,
  useSpcfProject,
  PendingNotice,
  usePlanningCan,
} from '@shared/planning'
import ExplainPanel from './ExplainPanel'
import { ForecastVsActual } from './ForecastVsActual'
import OutflowPanel from './OutflowPanel'
import {
  cellOf,
  firstBreach,
  freshness,
  hasMissing,
  peakGap,
  readFilters,
  writeFilters,
  type Cell,
} from './forecastView'

const GRAINS = ['week', 'month', 'quarter', 'year', 'day']

export const Money = ({ v, currency }: { v: string | null; currency: string }) => {
  const c: Cell = cellOf(v)
  if (c.kind === 'missing')
    return (
      <span title="Not available: an input feed is missing" className="text-foreground-muted">
        — n/a
      </span>
    )
  if (c.kind === 'zero') return <span>{displayMoney('0.00', currency)}</span>
  return (
    <span className={c.kind === 'negative' ? 'font-medium text-danger' : ''}>
      {displayMoney(c.value, currency)}
    </span>
  )
}

/** Rolling cash forecast. Independent of the historical Cash flow & P&L tab and its six buckets. */
export default function ForecastPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Rolling cash forecast"
        subtitle="Expected cash by period from obligations, collections and committed costs. Actual movements up to the cutoff, expected after it."
      />
      <ProjectBoundary project={project}>{(id) => <Body projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Body({ projectId }: { projectId: string }) {
  const [search, setSearch] = useSearchParams()
  const f = readFilters(search)
  const latest = useLatestForecast(projectId, readFilters(search).scenario || undefined)
  // The calculation to show: the one in the address, else the server's latest.
  const forecastId = f.forecast || latest.id
  const set = (patch: Parameters<typeof writeFilters>[1]) =>
    setSearch(writeFilters(search, patch), { replace: true })
  const can = usePlanningCan(projectId)
  const scenarios = useRc2Query(`scenarios:${projectId}`, () =>
    everyPage((cursor, limit) => forecasts.scenarios.list(projectId, { cursor, limit })),
  )
  const plans = useRc2Query(
    `fc-plans:${projectId}`,
    () => everyPage((cursor, limit) => salesPlans.list(projectId, { cursor, limit })),
    can('sales_planning:view'),
  )
  const forecast = useRc2Query(
    `forecast:${projectId}:${forecastId}`,
    () => forecasts.get(projectId, forecastId),
    Boolean(forecastId),
  )
  const funding = useRc2Query(
    `funding:${projectId}:${forecastId}`,
    () => forecasts.funding(projectId, forecastId),
    Boolean(forecastId),
  )
  return (
    <>
      <Controls
        projectId={projectId}
        filters={f}
        set={set}
        scenarios={scenarios.data?.items ?? []}
        plans={plans.data?.items ?? []}
        canCalculate={can('forecast:calculate')}
      />
      {!forecastId ? (
        scenarios.status === 'pending' ? (
          <PendingNotice
            what="The rolling forecast"
            operations={['listScenarios', 'recalculate', 'getForecast']}
          />
        ) : (
          <EmptyState
            title="No forecast selected"
            description="Choose a scenario and a sales plan, set the range and recalculate. The result opens here."
          />
        )
      ) : (
        <QueryBoundary query={forecast} what="Forecast" operations={['getForecast']}>
          {(fc) => <ForecastView projectId={projectId} forecast={fc} fundingData={funding.data} />}
        </QueryBoundary>
      )}
    </>
  )
}

/** A date as the person's own calendar day (not UTC), for example 2026-12-23. */
const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function Controls({
  projectId,
  filters,
  set,
  scenarios,
  plans,
  canCalculate,
}: {
  projectId: string
  filters: ReturnType<typeof readFilters>
  set: (p: Parameters<typeof writeFilters>[1]) => void
  scenarios: { id: string; name: string; kind: string }[]
  plans: { id: string; name: string }[]
  canCalculate: boolean
}) {
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [opening, setOpening] = useState('')
  const [reserve, setReserve] = useState('0.00')
  // The date the figures are taken (actuals up to it). Today gives a rolling forecast; an earlier date a historical one
  // that keeps its date when it is refreshed.
  const [asOf, setAsOf] = useState(() => localDate(new Date()))
  const [job, setJob] = useState<{ id: string; state: Job | null; error?: string } | null>(null)
  const ready =
    filters.scenario &&
    filters.plan &&
    filters.from &&
    filters.to &&
    opening &&
    asOf &&
    /^\d+\.\d{2}$/.test(reserve)

  const start = async () => {
    const body = {
      sales_plan_id: filters.plan,
      scenario_id: filters.scenario,
      as_of: asOf,
      date_from: filters.from,
      date_to: filters.to,
      grain: filters.grain as 'month',
      reserve,
      opening_source_id: opening,
      currency: 'INR',
    }
    try {
      const a = await forecasts.recalculate(projectId, keys.current.keyFor('recalc', body), body)
      keys.current.settle('recalc')
      setJob({ id: a.job_id, state: null })
    } catch (e) {
      setJob({
        id: '',
        state: null,
        error: isPending(e) ? 'The server has not confirmed forecasting yet.' : errorMessage(e),
      })
    }
  }
  // Poll the job until it settles; a stopped poll never leaves a stale spinner behind.
  useEffect(() => {
    if (!job?.id) return
    let live = true
    const tick = async () => {
      try {
        const j = await forecasts.job(projectId, job.id)
        if (!live) return
        setJob((c) => (c ? { ...c, state: j } : c))
        if (j.status === 'succeeded' && j.result_id) {
          toast('Forecast recalculated')
          set({ forecast: j.result_id })
          setJob(null)
        } else if (j.status !== 'failed') timer = setTimeout(tick, 1500)
      } catch (e) {
        if (live) setJob((c) => (c ? { ...c, error: errorMessage(e) } : c))
      }
    }
    let timer = setTimeout(tick, 400)
    return () => {
      live = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id, projectId])

  return (
    <Card>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <FormField label="Scenario">
          <NamedSelect
            options={scenarios.map((s) => ({ id: s.id, label: `${s.name} (${s.kind})` }))}
            placeholder="Choose"
            value={filters.scenario}
            onChange={(id) => set({ scenario: id })}
          />
        </FormField>
        <FormField label="Sales plan">
          <NamedSelect
            options={plans.map((s) => ({ id: s.id, label: s.name }))}
            placeholder="Choose"
            value={filters.plan}
            onChange={(id) => set({ plan: id })}
          />
        </FormField>
        <FormField label="View by">
          <Select
            options={GRAINS}
            value={filters.grain}
            onChange={(e) => set({ grain: e.target.value })}
          />
        </FormField>
        <FormField label="As of (actuals up to)">
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
        </FormField>
        <FormField label="From (inclusive)">
          <Input type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
        </FormField>
        <FormField label="To (exclusive)">
          <Input type="date" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </FormField>
        <PickerField
          label="Opening bank account"
          value={opening}
          onChange={(id) => setOpening(id)}
          load={bankAccountOptions(projectId)}
          placeholder="Account the opening cash comes from"
        />
        <FormField label="Reserve (₹)">
          <Input
            inputMode="decimal"
            value={reserve}
            onChange={(e) => setReserve(e.target.value.trim())}
          />
        </FormField>
        <div className="flex items-end">
          <Button
            variant="primary"
            disabled={!ready || !canCalculate || job !== null}
            onClick={start}
          >
            <RefreshCw size={16} aria-hidden="true" /> Recalculate
          </Button>
        </div>
      </div>
      {!canCalculate && (
        <p className="mt-2 text-caption text-foreground-muted">
          Recalculating needs forecast access from the server, which is not confirmed yet.
        </p>
      )}
      {job && (
        <div role="status" className="mt-3">
          {job.error ? (
            <p role="alert" className="text-danger">
              {job.error}
            </p>
          ) : (
            <>
              <p className="text-body">
                Recalculating…{' '}
                {job.state ? `${job.state.status} · ${job.state.progress}%` : 'queued'}
              </p>
              <progress
                className="mt-1 w-full"
                max={100}
                value={job.state?.progress ?? 0}
                aria-label="Recalculation progress"
              />
            </>
          )}
          {job.state?.status === 'failed' && (
            <p role="alert" className="text-danger">
              {job.state.error?.message ?? 'The calculation failed.'}
            </p>
          )}
          {(job.error || job.state?.status === 'failed') && (
            <Button size="sm" className="mt-2" onClick={() => setJob(null)}>
              Dismiss
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}

function ForecastView({
  projectId,
  forecast,
  fundingData,
}: {
  projectId: string
  forecast: Forecast
  fundingData?: Funding
}) {
  const fresh = freshness(forecast)
  const breach = firstBreach(forecast.periods)
  const peak = peakGap(forecast.periods)
  const [open, setOpen] = useState<Period | null>(null)
  const c = forecast.currency
  return (
    <div className="flex flex-col gap-4">
      <div
        className={`rounded-card border px-4 py-3 text-caption ${fresh.allCurrent ? 'border-line bg-surface' : 'border-warning/30 bg-warning-soft'}`}
        role="status"
      >
        {forecast.as_of < localDate(new Date()) ? (
          <Badge tone="warning">Historical: as of {forecast.as_of}</Badge>
        ) : (
          <Badge>Rolling: as of {forecast.as_of}</Badge>
        )}{' '}
        Actuals through {forecast.as_of}; calculated {forecast.computed_at}.{' '}
        {fresh.allCurrent
          ? 'All input feeds are current.'
          : `${fresh.bad.length} feed(s) not current: ${fresh.bad.map((s) => `${s.source} (${s.status}${s.reason ? `: ${s.reason}` : ''})`).join('; ')}.`}
        {hasMissing(forecast.periods) &&
          ' Some figures are unavailable because an input is missing; they are shown as “n/a”, not zero.'}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatTile
          label="First breach"
          value={breach ? monthLabel(breach.start) : (fundingData?.first_breach ?? 'None')}
          note={breach ? 'Available cash falls short of the reserve' : undefined}
        />
        <StatTile
          label="Peak funding need"
          value={peak ? displayMoney(peak.gap, c) : displayMoney(fundingData?.peak_gap, c)}
        />
        <StatTile
          label="Lowest available"
          value={displayMoney(fundingData?.minimum_available, c)}
        />
        <StatTile
          label="Unscheduled / outside range"
          value={`${displayMoney(forecast.totals.unscheduled_in, c)} / ${displayMoney(forecast.totals.outside_range_in, c)}`}
          note="Receipts not placed in any period"
        />
      </div>
      <AccessibleChart periods={forecast.periods} currency={c} />
      <ExplainPanel projectId={projectId} forecast={forecast} funding={fundingData} />
      <ForecastVsActual projectId={projectId} forecastId={forecast.id} />
      <OutflowPanel projectId={projectId} forecastId={forecast.id} />
      <div className="flex flex-wrap gap-3 text-body">
        <Link
          className="text-brand hover:underline"
          to={`/crm/sales/planning/transfer?tab=export&kind=cashflow&source=${forecast.id}&from=${forecast.date_from}&to=${forecast.date_to}`}
        >
          Export this forecast
        </Link>
        <Link
          className="text-brand hover:underline"
          to={`/crm/sales/planning/transfer?tab=export&kind=collections&source=${forecast.id}&from=${forecast.date_from}&to=${forecast.date_to}`}
        >
          Export collection projection
        </Link>
      </div>
      <Card padded={false}>
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full text-input tabular-nums">
            <caption className="sr-only">Cash forecast by period</caption>
            <thead>
              <tr className="text-label text-foreground-body">
                <th scope="col" className="sticky left-0 bg-canvas px-3 py-2 text-left">
                  Period
                </th>
                {[
                  'Opening',
                  'Booking',
                  'AOS',
                  'CLP',
                  'Other in',
                  'Financing',
                  'Total in',
                  'Total out',
                  'Net',
                  'Closing',
                  'Restricted',
                  'Available',
                  'Gap',
                ].map((h) => (
                  <th key={h} scope="col" className="px-2 text-right">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {forecast.periods.map((p) => (
                <tr key={p.start} className="border-t border-line">
                  <th
                    scope="row"
                    className="sticky left-0 bg-surface px-3 py-2 text-left font-medium"
                  >
                    <button
                      type="button"
                      className="text-brand hover:underline"
                      onClick={() => setOpen(p)}
                    >
                      {monthLabel(p.start)}
                      {p.issues.length > 0 && (
                        <Badge tone="warning" className="ml-1">
                          {p.issues.length}
                        </Badge>
                      )}
                    </button>
                  </th>
                  {[
                    p.opening,
                    p.booking,
                    p.aos,
                    p.clp,
                    p.other_receipts,
                    p.financing_in,
                    p.total_in,
                    p.total_out,
                    p.net,
                    p.closing,
                    p.restricted,
                    p.available,
                    p.gap,
                  ].map((v, i) => (
                    <td key={i} className="px-2 text-right">
                      <Money v={v} currency={c} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {open && (
        <Drill
          projectId={projectId}
          forecastId={forecast.id}
          period={open}
          currency={c}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

/** A bar chart with a text alternative: the table above carries every number. */
function AccessibleChart({ periods, currency }: { periods: readonly Period[]; currency: string }) {
  const vals = periods.map((p) => (p.closing === null ? null : Number(p.closing)))
  const known = vals.filter((v): v is number => v !== null)
  if (known.length === 0) return null
  const max = Math.max(...known.map(Math.abs), 1)
  const summary = periods
    .map(
      (p, i) =>
        `${monthLabel(p.start)}: ${vals[i] === null ? 'not available' : displayMoney(p.closing, currency)}`,
    )
    .join('; ')
  return (
    <Card>
      <h2 className="text-subheading text-foreground-ink">Closing cash by period</h2>
      <svg
        role="img"
        aria-label={`Closing cash by period. ${summary}`}
        viewBox={`0 0 ${periods.length * 40} 120`}
        className="mt-2 h-[140px] w-full"
        preserveAspectRatio="none"
      >
        <line x1="0" x2={periods.length * 40} y1="60" y2="60" stroke="var(--color-line)" />
        {vals.map((v, i) =>
          v === null ? (
            <text
              key={i}
              x={i * 40 + 20}
              y="60"
              textAnchor="middle"
              fontSize="8"
              fill="var(--color-foreground-muted)"
            >
              n/a
            </text>
          ) : (
            <rect
              key={i}
              x={i * 40 + 8}
              width="24"
              y={v >= 0 ? 60 - (v / max) * 54 : 60}
              height={Math.max((Math.abs(v) / max) * 54, v === 0 ? 1 : 0)}
              fill={v < 0 ? 'var(--color-danger)' : 'var(--color-brand)'}
            />
          ),
        )}
      </svg>
    </Card>
  )
}

function Drill({
  projectId,
  forecastId,
  period,
  currency,
  onClose,
}: {
  projectId: string
  forecastId: string
  period: Period
  currency: string
  onClose: () => void
}) {
  const q = useRc2Query(`fc-entries:${projectId}:${forecastId}:${period.start}`, () =>
    everyPage((cursor, limit) =>
      forecasts.entries(projectId, forecastId, { period: period.start, cursor, limit }),
    ),
  )
  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="text-subheading">{monthLabel(period.start)} entries</h2>
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="text-caption text-foreground-muted">
        Each line traces from its obligation to the invoice, payment and reconciliation that backs
        it.
      </p>
      <QueryBoundary
        query={q}
        what="Entries"
        operations={['listForecastEntries']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No entries in this period"
      >
        {(d) => (
          <ul className="mt-2 divide-y divide-line">
            {d.items.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2 text-body"
              >
                <span>
                  {e.explanation}{' '}
                  <Badge
                    tone={
                      e.basis === 'actual' ? 'success' : e.basis === 'expected' ? 'info' : 'warning'
                    }
                  >
                    {e.basis.replace('_', ' ')}
                  </Badge>
                </span>
                <span className="tabular-nums">
                  {e.direction === 'out' ? '−' : ''}
                  {displayMoney(e.amount, currency)} · remaining{' '}
                  {displayMoney(e.remaining, currency)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </QueryBoundary>
    </Card>
  )
}
