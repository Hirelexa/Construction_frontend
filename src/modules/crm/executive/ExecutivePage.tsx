import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, EmptyState, PageHeader } from '@shared/components'
import {
  forecasts,
  marketingPlans,
  receivables,
  salesPlans,
  submissions,
  loans,
  sumMoney,
  toPaise,
  type Forecast,
  everyPage,
} from '@shared/api/planning'
import { useAsync } from '@shared/api/useAsync'
import {
  ProjectBoundary,
  displayCount,
  displayMoney,
  useLatestForecast,
  useCanAny,
  useRc2Query,
  useSpcfProject,
  type QueryState,
} from '@shared/planning'
import { cn } from '@shared/utils/cn'
import { achievement, cancellationRate, constructionView, delayedMoney } from './kpi'
import { loadBookingStats, loadConstruction, loadInventory } from './executiveApi'
import { firstBreach, peakGap } from '../finance/spcf/forecastView'
import ExplainPanel from '../finance/spcf/ExplainPanel'
import { todayIso } from '@shared/utils/format'

const today = todayIso

type KpiProps = {
  label: string
  value: string
  note?: string
  /** Where the figure comes from. A card without a destination or permission is not a link. */
  to?: string
  needs?: readonly string[]
  tone?: 'danger' | 'warning'
}

/** One figure. It links to the records behind it only when the person may open them. */
function Kpi({ label, value, note, to, needs, tone }: KpiProps) {
  const allowed = useCanAny(needs ?? [])
  const body = (
    <>
      <span className="text-caption text-foreground-muted">{label}</span>
      <span
        className={cn(
          'text-[20px] font-semibold tabular-nums leading-tight text-foreground-ink',
          tone === 'danger' && 'text-danger',
          tone === 'warning' && 'text-warning',
        )}
      >
        {value}
      </span>
      {note && <span className="text-caption text-foreground-muted">{note}</span>}
    </>
  )
  const cls = 'flex min-w-0 flex-col gap-[2px] rounded-card border border-line bg-surface p-3'
  return to && (needs === undefined || allowed) ? (
    <Link
      to={to}
      aria-label={`${label}: ${value}. Open the records`}
      className={cn(
        cls,
        'transition-colors hover:border-brand-light focus-visible:outline-2 focus-visible:outline-brand',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={cls} title={to ? 'Your role cannot open the records behind this' : undefined}>
      {body}
    </div>
  )
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-subheading text-foreground-ink">{title}</h2>
        {hint && <p className="text-caption text-foreground-muted">{hint}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{children}</div>
    </section>
  )
}

/** Says why a section is empty without inventing numbers. */
function Unavailable({ what, why }: { what: string; why: string }) {
  return (
    <p
      role="status"
      className="col-span-full rounded-card border border-dashed border-line-input bg-surface px-4 py-3 text-body text-foreground-muted"
    >
      {what} is not shown: {why}
    </p>
  )
}
const reason = (q: QueryState<unknown>): string =>
  q.status === 'denied'
    ? 'your role cannot see it.'
    : q.status === 'pending'
      ? 'the server has not confirmed it yet.'
      : q.status === 'error'
        ? 'it could not be loaded. Reload to try again.'
        : 'it is loading.'

/**
 * The management overview: one page that reads sales, marketing, payments, construction and cash
 * flow from the same records the module screens use. Every figure comes from the server (nothing
 * is sampled), a figure the server cannot give is shown as unavailable rather than zero, and each
 * card opens the records behind it only when the role may see them.
 */
export default function ExecutivePage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Management"
        title="Management overview"
        subtitle="Sales, marketing, payments, construction and cash in one view. Open a card to see the records behind it."
      />
      <ProjectBoundary project={project}>
        {(id) => (
          <>
            <SalesSection projectId={id} />
            <MarketingSection projectId={id} />
            <PaymentsSection projectId={id} />
            <ConstructionSection projectId={id} />
            <CashSection projectId={id} />
          </>
        )}
      </ProjectBoundary>
    </div>
  )
}

function useActivePlan(projectId: string) {
  const allowed = useCanAny(['sales_planning:view'])
  const list = useRc2Query(
    `exec-plans:${projectId}`,
    () => everyPage((cursor, limit) => salesPlans.list(projectId, { cursor, limit })),
    allowed,
  )
  const plan =
    list.data?.items.find((p) => p.status === 'active') ??
    list.data?.items.find((p) => p.status === 'approved')
  return { list, plan }
}

function SalesSection({ projectId }: { projectId: string }) {
  const { list, plan } = useActivePlan(projectId)
  const canInv = useCanAny(['inventory:view'])
  const canSales = useCanAny(['sales:view'])
  const inv = useAsync(`exec-inv:${projectId}`, () => loadInventory(projectId), { enabled: canInv })
  const bookings = useAsync(`exec-bk:${projectId}`, () => loadBookingStats(projectId), {
    enabled: canSales,
  })
  const perf = useRc2Query(
    `exec-perf:${projectId}:${plan?.id}`,
    () =>
      everyPage((cursor, limit) => salesPlans.performance(projectId, plan!.id, { cursor, limit })),
    Boolean(plan),
  )
  const items = perf.data?.items ?? []
  const target = items.length ? sumMoney(items.map((i) => i.sales_target)) : null
  const actual = items.length ? sumMoney(items.map((i) => i.sales_actual)) : null
  const pct = target && actual ? achievement(actual, target) : null
  const open = inv.data?.counts.open
  const sold = (inv.data?.counts.booked ?? 0) + (inv.data?.counts.registered ?? 0)
  return (
    <Section title="Sales" hint={plan ? `Plan: ${plan.name}` : 'No approved or active sales plan'}>
      <Kpi
        label="Inventory value"
        value={inv.data?.value ? displayMoney(inv.data.value) : '—'}
        note={
          inv.data ? `${displayCount(inv.data.total)} units` : 'Inventory not visible to your role'
        }
        to="/crm/inventory"
        needs={['inventory:view']}
      />
      <Kpi
        label="Available inventory"
        value={displayCount(open)}
        note="Open for booking"
        to="/crm/inventory"
        needs={['inventory:view']}
      />
      <Kpi
        label="Unsold inventory"
        value={inv.data ? displayCount(inv.data.total - sold) : '—'}
        note="Not booked or registered"
        to="/crm/inventory"
        needs={['inventory:view']}
      />
      <Kpi
        label="Sales target"
        value={target ? displayMoney(target) : '—'}
        note={
          plan
            ? 'Operational target of the plan'
            : list.status === 'ready'
              ? 'No approved plan yet'
              : 'Plan unavailable'
        }
        to={plan ? `/crm/sales/planning/${plan.id}` : undefined}
        needs={['sales_planning:view']}
      />
      <Kpi
        label="Actual sales"
        value={actual ? displayMoney(actual) : '—'}
        note="From real bookings"
        to={plan ? `/crm/sales/planning/${plan.id}` : undefined}
        needs={['sales_planning:view']}
      />
      <Kpi
        label="Sales achievement"
        value={pct ? `${pct}%` : '—'}
        note={target && toPaise(target) === 0n ? 'No target set' : 'Actual ÷ target'}
        tone={pct && Number(pct) < 80 ? 'warning' : undefined}
        to={plan ? `/crm/sales/planning/${plan.id}` : undefined}
        needs={['sales_planning:view']}
      />
      <Kpi
        label="Cancellation rate"
        value={
          bookings.data
            ? (cancellationRate(bookings.data.cancelled, bookings.data.total) ?? '—') +
              (bookings.data.total ? '%' : '')
            : '—'
        }
        note={
          bookings.data
            ? `${bookings.data.cancelled} of ${bookings.data.total} bookings`
            : undefined
        }
        to="/crm/sales/bookings"
        needs={['sales:view']}
      />
      {perf.status !== 'ready' && plan && (
        <Unavailable what="Sales target and achievement" why={reason(perf)} />
      )}
    </Section>
  )
}

function MarketingSection({ projectId }: { projectId: string }) {
  const allowed = useCanAny(['marketing_planning:view'])
  const list = useRc2Query(
    `exec-mkt:${projectId}`,
    () => everyPage((cursor, limit) => marketingPlans.list(projectId, { cursor, limit })),
    allowed,
  )
  const plan =
    list.data?.items.find((p) => p.status === 'active') ??
    list.data?.items.find((p) => p.status === 'approved')
  const perf = useRc2Query(
    `exec-mkt-perf:${projectId}:${plan?.id}`,
    () =>
      everyPage((cursor, limit) =>
        marketingPlans.performance(projectId, plan!.id, { cursor, limit }),
      ),
    Boolean(plan),
  )
  const rows = perf.data?.items ?? []
  const sum = (k: 'unique_leads' | 'qualified' | 'completed_visits' | 'bookings') =>
    rows.reduce((n, r) => n + r[k], 0)
  const spend = rows.length ? sumMoney(rows.map((r) => r.spend)) : null
  const leads = sum('unique_leads')
  const bookings = sum('bookings')
  const cpl = spend && leads > 0 ? divide(spend, leads) : null
  const cpb = spend && bookings > 0 ? divide(spend, bookings) : null
  const link = '/crm/marketing/projections'
  return (
    <Section
      title="Marketing"
      hint={plan ? `Projection for ${plan.month.slice(0, 7)}` : 'No approved projection'}
    >
      <Kpi
        label="Approved budget"
        value={plan ? displayMoney(plan.funnel.budget, plan.currency) : '—'}
        to={link}
        needs={['marketing_planning:view']}
      />
      <Kpi
        label="Actual spend"
        value={spend ? displayMoney(spend) : '—'}
        to={link}
        needs={['marketing_planning:view']}
      />
      <Kpi
        label="Leads"
        value={rows.length ? displayCount(leads) : '—'}
        to="/crm/marketing"
        needs={['marketing:view']}
      />
      <Kpi
        label="Qualified leads"
        value={rows.length ? displayCount(sum('qualified')) : '—'}
        to="/crm/marketing"
        needs={['marketing:view']}
      />
      <Kpi
        label="Site visits"
        value={rows.length ? displayCount(sum('completed_visits')) : '—'}
        to="/crm/sales/site-visits"
        needs={['sales:view']}
      />
      <Kpi
        label="Bookings"
        value={rows.length ? displayCount(bookings) : '—'}
        to="/crm/sales/bookings"
        needs={['sales:view']}
      />
      <Kpi
        label="Cost per lead"
        value={cpl ? displayMoney(cpl) : rows.length ? 'Unavailable' : '—'}
        note={rows.length && !cpl ? 'No leads yet' : undefined}
      />
      <Kpi
        label="Cost per booking"
        value={cpb ? displayMoney(cpb) : rows.length ? 'Unavailable' : '—'}
        note={rows.length && !cpb ? 'No bookings yet' : undefined}
      />
      {rows.length > 0 && (
        <Card className="col-span-full" padded={false}>
          <table className="w-full text-left text-body">
            <caption className="sr-only">Channel performance</caption>
            <thead className="text-caption text-foreground-muted">
              <tr>
                <th className="px-3 py-2">Channel</th>
                <th className="px-3 py-2 text-right">Spend</th>
                <th className="px-3 py-2 text-right">Leads</th>
                <th className="px-3 py-2 text-right">Bookings</th>
                <th className="px-3 py-2 text-right">Cost per lead</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.channel_id} className="border-t border-line">
                  <td className="px-3 py-2">
                    <Link
                      className="text-brand hover:underline"
                      to={`/crm/marketing/channels/${r.channel_id}`}
                    >
                      Channel detail
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {displayMoney(r.spend, r.currency)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.unique_leads}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.bookings}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {r.cpl ? displayMoney(r.cpl, r.currency) : 'Unavailable'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {plan && perf.status !== 'ready' && <Unavailable what="Channel results" why={reason(perf)} />}
    </Section>
  )
}

/** Exact money ÷ whole count, rounded to the paisa; the server's own figures are never recomputed. */
function divide(amount: string, n: number): string {
  const p = toPaise(amount)
  const q = (p * 2n + BigInt(n)) / (BigInt(n) * 2n)
  return `${q / 100n}.${String(q % 100n).padStart(2, '0')}`
}

function PaymentsSection({ projectId }: { projectId: string }) {
  const age = useRc2Query(
    `exec-age:${projectId}`,
    () => everyPage((cursor, limit) => receivables.ageing(projectId, { cursor, limit })),
    useCanAny(['collections:view']),
  )
  const subs = useRc2Query(
    `exec-subs:${projectId}`,
    () => everyPage((cursor, limit) => submissions.list(projectId, { cursor, limit })),
    useCanAny(['payment_evidence:view']),
  )
  const lo = useRc2Query(
    `exec-loans:${projectId}`,
    () => everyPage((cursor, limit) => loans.list(projectId, { cursor, limit })),
    useCanAny(['loans:view']),
  )
  const rows = age.data?.items ?? []
  const outstanding = age.status === 'ready' ? sumMoney(rows.map((r) => r.outstanding)) : null
  const overdue =
    age.status === 'ready'
      ? sumMoney(
          rows
            .filter((r) => r.bucket !== 'future' && r.bucket !== 'today')
            .map((r) => r.outstanding),
        )
      : null
  const s = subs.data?.items ?? []
  const by = (f: (x: (typeof s)[number]) => boolean) => s.filter(f)
  const sumOf = (xs: typeof s) => sumMoney(xs.map((x) => x.amount))
  const requests = (lo.data?.items ?? [])
    .flatMap((l) => l.requests)
    .filter((r) => ['requested', 'processing', 'partial'].includes(r.status))
  const partial = Boolean(age.data?.next_cursor || subs.data?.next_cursor)
  return (
    <Section
      title="Payments"
      hint={
        partial
          ? 'Figures cover the first 100 records of each list'
          : 'Money in, from proof to cleared cash'
      }
    >
      <Kpi
        label="Outstanding"
        value={displayMoney(outstanding)}
        note={
          age.status === 'ready'
            ? `${rows.length} demand${rows.length === 1 ? '' : 's'}`
            : reason(age)
        }
        to="/crm/finance/payments?tab=ageing"
        needs={['collections:view']}
      />
      <Kpi
        label="Overdue collections"
        value={displayMoney(overdue)}
        tone={overdue && toPaise(overdue) > 0n ? 'danger' : undefined}
        to="/crm/finance/payments?tab=followups"
        needs={['collections:view']}
      />
      <Kpi
        label="Receipts with proof, recorded"
        value={
          subs.status === 'ready' ? displayMoney(sumOf(by((x) => x.payment_id !== null))) : '—'
        }
        note="Payment proofs entered in the ledger. Receipts with no proof are not in this figure."
        to="/crm/finance/payments"
        needs={['payment_evidence:view']}
      />
      <Kpi
        label="Verified receipts"
        value={
          subs.status === 'ready'
            ? displayMoney(sumOf(by((x) => x.verification === 'verified')))
            : '—'
        }
        to="/crm/finance/payments"
        needs={['payment_evidence:view']}
      />
      <Kpi
        label="Actual cleared cash"
        value={
          subs.status === 'ready' ? displayMoney(sumOf(by((x) => x.settlement === 'cleared'))) : '—'
        }
        note="Bank-confirmed only"
        to="/crm/finance/payments"
        needs={['payment_evidence:view']}
      />
      <Kpi
        label="Pending verification"
        value={
          subs.status === 'ready'
            ? displayCount(by((x) => x.verification === 'submitted').length)
            : '—'
        }
        tone={by((x) => x.verification === 'submitted').length ? 'warning' : undefined}
        to="/crm/finance/payments"
        needs={['payment_evidence:view']}
      />
      <Kpi
        label="Pending bank disbursements"
        value={lo.status === 'ready' ? displayMoney(sumMoney(requests.map((r) => r.amount))) : '—'}
        note={lo.status === 'ready' ? `${requests.length} requests` : reason(lo)}
        to="/crm/finance/payments?tab=loans"
        needs={['loans:view']}
      />
      {age.status !== 'ready' && subs.status !== 'ready' && (
        <Unavailable what="Payment figures" why={reason(age)} />
      )}
    </Section>
  )
}

function ConstructionSection({ projectId }: { projectId: string }) {
  const canMs = useCanAny(['milestones:view'])
  const c = useAsync(`exec-con:${projectId}`, () => loadConstruction(projectId), { enabled: canMs })
  const fid = useLatestForecast(projectId).id
  const clp = useRc2Query(
    `exec-clp:${projectId}:${fid}`,
    () =>
      everyPage((cursor, limit) =>
        forecasts.collections(projectId, { forecast_id: fid, stage: 'clp', cursor, limit }),
      ),
    Boolean(fid),
  )
  const view = c.data ? constructionView(c.data.items, today()) : null
  const potential = clp.status === 'ready' ? sumMoney(clp.data.items.map((e) => e.remaining)) : null
  const delayed = clp.status === 'ready' ? delayedMoney(clp.data.items) : null
  return (
    <Section title="Construction" hint="Milestones against their baseline dates">
      <Kpi
        label="Planned progress"
        value={view?.plannedPct != null ? `${view.plannedPct}%` : '—'}
        note="Milestones due by today"
        to="/crm/milestones"
        needs={['milestones:view']}
      />
      <Kpi
        label="Actual progress"
        value={view?.actualPct != null ? `${view.actualPct}%` : '—'}
        note={
          c.data
            ? `${c.data.progress.completed} of ${c.data.progress.total} completed`
            : 'Milestones not visible to your role'
        }
        to="/crm/milestones"
        needs={['milestones:view']}
      />
      <Kpi
        label="Upcoming milestones"
        value={view ? displayCount(view.upcoming.length) : '—'}
        note="Next 30 days"
        to="/crm/milestones"
        needs={['milestones:view']}
      />
      <Kpi
        label="Delayed milestones"
        value={view ? displayCount(view.delayed.length) : '—'}
        tone={view?.delayed.length ? 'danger' : undefined}
        note={view?.delayed[0]?.name}
        to="/crm/milestones"
        needs={['milestones:view']}
      />
      <Kpi
        label="Collections delayed by slippage"
        value={delayed ? displayMoney(delayed.amount) : '—'}
        note={
          delayed
            ? `${delayed.count} demands expected later than contracted`
            : fid
              ? 'Forecast not available'
              : 'Open a forecast first'
        }
        to={fid ? `/crm/finance/collections?forecast=${fid}` : undefined}
        needs={['collections:view', 'forecast:view']}
      />
      <Kpi
        label="Collections tied to construction"
        value={potential ? displayMoney(potential) : '—'}
        note="Construction-linked demands in the forecast"
        to={fid ? `/crm/finance/collections?forecast=${fid}` : undefined}
        needs={['collections:view', 'forecast:view']}
      />
    </Section>
  )
}

function CashSection({ projectId }: { projectId: string }) {
  const fid = useLatestForecast(projectId).id
  const f = useRc2Query(
    `exec-fc:${projectId}:${fid}`,
    () => forecasts.get(projectId, fid),
    Boolean(fid),
  )
  const fund = useRc2Query(
    `exec-fund:${projectId}:${fid}`,
    () => forecasts.funding(projectId, fid),
    Boolean(fid),
  )
  if (!fid)
    return (
      <Section title="Cash flow">
        <Card className="col-span-full">
          <EmptyState
            title="No forecast to show yet"
            description="Open the rolling forecast and calculate one. The overview then shows the same calculation."
          />
          <div className="mt-2 text-center">
            <Link className="text-brand hover:underline" to="/crm/finance/forecast">
              Open the rolling forecast
            </Link>
          </div>
        </Card>
      </Section>
    )
  const fc: Forecast | undefined = f.data
  const periods = fc?.periods ?? []
  const asOfPeriod = fc
    ? (periods.find((p) => p.start <= fc.as_of && fc.as_of < p.end) ?? periods[0])
    : undefined
  const link = `/crm/finance/forecast?forecast=${fid}`
  const need = ['forecast:view']
  const breach = fc ? firstBreach(periods) : null
  const peak = fc ? peakGap(periods) : null
  const weekly = fc?.grain === 'week'
  return (
    <Section title="Cash flow" hint={fc ? `As of ${fc.as_of} · ${fc.grain} periods` : undefined}>
      {f.status !== 'ready' && <Unavailable what="Cash flow" why={reason(f)} />}
      {fc && (
        <>
          <Kpi
            label="Opening cash"
            value={displayMoney(periods[0]?.opening)}
            to={link}
            needs={need}
          />
          <Kpi
            label="Available cash now"
            value={displayMoney(asOfPeriod?.available)}
            note="After restricted cash"
            to={link}
            needs={need}
          />
          <Kpi
            label="Restricted cash"
            value={displayMoney(asOfPeriod?.restricted)}
            to={link}
            needs={need}
          />
          <Kpi
            label="Expected inflows"
            value={displayMoney(fc.totals.total_in)}
            to={link}
            needs={need}
          />
          <Kpi
            label="Expected outflows"
            value={displayMoney(fc.totals.total_out)}
            note={
              fc.source_status.some((s) => s.status !== 'current')
                ? 'Some sources are missing or stale'
                : undefined
            }
            to={link}
            needs={need}
          />
          <Kpi
            label="Net cash flow"
            value={displayMoney(fc.totals.net)}
            tone={fc.totals.net && toPaise(fc.totals.net) < 0n ? 'danger' : undefined}
            to={link}
            needs={need}
          />
          <Kpi
            label="Closing balance"
            value={displayMoney(fc.totals.closing)}
            to={link}
            needs={need}
          />
          <Kpi
            label="Minimum projected cash"
            value={displayMoney(fund.data?.minimum_available ?? undefined)}
            to={link}
            needs={need}
          />
          <Kpi
            label="Funding gap"
            value={displayMoney(peak?.gap ?? fund.data?.peak_gap)}
            tone={peak ? 'danger' : undefined}
            to={link}
            needs={need}
          />
          <Kpi
            label="First shortage"
            value={
              breach ? breach.start : fund.data ? (fund.data.first_breach ?? 'None projected') : '—'
            }
            tone={breach ? 'danger' : undefined}
            to={link}
            needs={need}
          />
          <Card className="col-span-full" padded={false}>
            <div className="px-3 pt-3 text-label font-medium">
              {weekly ? 'Rolling 13-week forecast' : 'Forecast periods'}
            </div>
            {!weekly && (
              <p className="px-3 text-caption text-foreground-muted">
                This forecast is grouped by {fc.grain}. Recalculate it by week for the 13-week view.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-body">
                <thead className="text-caption text-foreground-muted">
                  <tr>
                    <th className="px-3 py-2">From</th>
                    <th className="px-3 py-2 text-right">In</th>
                    <th className="px-3 py-2 text-right">Out</th>
                    <th className="px-3 py-2 text-right">Closing</th>
                    <th className="px-3 py-2 text-right">Available</th>
                  </tr>
                </thead>
                <tbody>
                  {periods.slice(0, weekly ? 13 : 12).map((p) => (
                    <tr key={p.start} className="border-t border-line">
                      <td className="px-3 py-2">{p.start}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {displayMoney(p.total_in)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {displayMoney(p.total_out)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {displayMoney(p.closing)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {displayMoney(p.available)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="col-span-full">
            <ExplainPanel projectId={projectId} forecast={fc} funding={fund.data} />
          </div>
        </>
      )}
    </Section>
  )
}
