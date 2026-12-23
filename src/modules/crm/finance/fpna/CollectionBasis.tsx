import { useState } from 'react'
import { newestForecasts } from './newestForecasts'
import { Link } from 'react-router-dom'
import { Badge, Card, DataTable } from '@shared/components'
import { authedFetch } from '@shared/auth/authedFetch'
import { useSession } from '@shared/auth/session'
import { hasPermission } from '@shared/auth/useCan'
import {
  fpna,
  receivables,
  salesPlans,
  toPaise,
  type Instalment,
  type Plan,
  type PlanDraft,
  type PlanLine,
  type ReceiptMonth,
} from '@shared/api/planning'
import { NamedSelect, QueryBoundary, displayMoney, loadTowers, monthLabel } from '@shared/planning'
import { loadBookingIndex } from '@shared/planning/lookups'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { usePagedList } from './usePagedList'
import { byBooking, receiptTotals, receiptsThrough, stageName, triggerName } from './basisModel'
import { LoadMore, Money, Panel } from './ui'

type PaymentPlanFull = {
  id: string
  name: string
  is_default: boolean
  milestones: { name: string; percent: string; trigger: string; due_in_days: number }[]
}

/**
 * How the collections on this page are made up, using only what the server supplies: the payment
 * plan (its stages and triggers), the planned receipts it calculates by month and stage (booking,
 * agreement, construction-linked), each booking's schedule (what was demanded, paid, outstanding,
 * still to come), what the bank has cleared, and what the latest forecast projects. Every amount
 * opens the records behind it. The server does not supply a construction-progress percentage or a
 * cumulative eligibility figure, and this panel says so instead of working one out.
 */
export function CollectionBasis() {
  const { scope } = useFpna()
  if (scope === 'organization')
    return (
      <Panel title="How collections are calculated">
        <p className="text-body text-foreground-muted">
          The basis is shown per project. Switch to “This project” to see bookings, payment plans
          and planned receipts.
        </p>
      </Panel>
    )
  return (
    <Panel title="How collections are calculated">
      <div className="flex flex-col gap-5">
        <Standing />
        <Bookings />
        <PlanStages />
        <NotSupplied />
      </div>
    </Panel>
  )
}

function Standing() {
  const { projectId, range, scope, today, can } = useFpna()
  const overview = useRc2Query(
    `fpna-basis-overview:${projectId}:${range.start}`,
    () => fpna.overview(projectId, { start: range.start, end: range.end, scope, as_of: today }),
    can('fpna_dashboard:view'),
  )
  const latest = useRc2Query(
    `fpna-basis-forecast:${projectId}`,
    async () => {
      const l = (await newestForecasts(projectId, { scope: 'project' }, 1)).items[0]
      return l ? fpna.forecasts.get(projectId, l.id) : null
    },
    can('fpna_forecast:view'),
  )
  const cleared = overview.status === 'ready' ? overview.data.collected : null
  const projected =
    latest.status === 'ready' && latest.data && latest.data.complete
      ? latest.data.periods.reduce((a, p) => a + toPaise(p.collected), 0n)
      : null
  return (
    <div className="grid gap-3 sm:grid-cols-3" aria-label="Collections at a glance">
      <Card>
        <p className="text-caption text-foreground-muted">Bank-cleared collections</p>
        <p className="text-subheading">
          <Money value={cleared} />
        </p>
        <p className="text-caption text-foreground-muted">
          Cleared by the bank in the fiscal year.{' '}
          <Link className="text-brand hover:underline" to="?stage=cleared">
            Show the cleared entries
          </Link>
        </p>
      </Card>
      <Card>
        <p className="text-caption text-foreground-muted">
          Projected collections (latest forecast)
        </p>
        <p className="text-subheading">
          {projected === null ? (
            <span title="Not available">—</span>
          ) : (
            displayMoney(`${projected / 100n}.${String(projected % 100n).padStart(2, '0')}`)
          )}
        </p>
        <p className="text-caption text-foreground-muted">
          {latest.status === 'ready' && latest.data
            ? latest.data.complete
              ? `Calculated ${new Date(latest.data.generated_at).toLocaleString('en-IN')}.`
              : 'The latest forecast is incomplete, so no total is shown.'
            : 'No forecast has been calculated.'}{' '}
          <Link className="text-brand hover:underline" to="../forecast">
            Open the forecast
          </Link>
        </p>
      </Card>
      <Card>
        <p className="text-caption text-foreground-muted">Outstanding receivables</p>
        <p className="text-body">
          Listed by booking below, with what each booking was demanded and has paid.
        </p>
      </Card>
    </div>
  )
}

function useBookingNames(projectId: string) {
  const me = useSession()
  const q = useRc2Query(
    `fpna-basis-bookings:${projectId}`,
    () => loadBookingIndex(projectId),
    hasPermission(me, 'sales:view'),
  )
  const m = q.status === 'ready' ? q.data : null
  return (id: string): string => {
    const b = m?.get(id)
    return b
      ? `Booking ${b.number} · ${b.buyer} · ${b.tower} ${b.unit}`
      : `Booking #${id.slice(0, 8)}`
  }
}

function Bookings() {
  const { projectId, today } = useFpna()
  const name = useBookingNames(projectId)
  const [open, setOpen] = useState<string | null>(null)
  const list = usePagedList(`fpna-basis-ageing:${projectId}:${today}`, (cursor) =>
    receivables.ageing(projectId, { as_of: today, limit: 50, cursor }),
  )
  const rows = byBooking(list.items, today)
  return (
    <section aria-label="Receivables by booking">
      <h3 className="text-label font-medium">Outstanding receivables by booking</h3>
      <QueryBoundary
        query={list.query}
        what="Receivables"
        operations={['ageing']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing is outstanding"
      >
        {() => (
          <>
            <DataTable
              embedded
              rowKey={(r) => r.bookingId}
              rows={rows}
              columns={[
                {
                  id: 'b',
                  header: 'Booking',
                  render: (r) => (
                    <button
                      className="text-left text-brand hover:underline"
                      aria-expanded={open === r.bookingId}
                      onClick={() => setOpen(open === r.bookingId ? null : r.bookingId)}
                    >
                      {name(r.bookingId)}
                    </button>
                  ),
                },
                { id: 'n', header: 'Demands outstanding', render: (r) => r.invoices },
                { id: 'o', header: 'Outstanding', render: (r) => <Money value={r.outstanding} /> },
                { id: 'v', header: 'Past due', render: (r) => <Money value={r.overdue} /> },
              ]}
            />
            <LoadMore list={list} />
            {open && <Schedule bookingId={open} title={name(open)} />}
          </>
        )}
      </QueryBoundary>
    </section>
  )
}

/** One booking's payment schedule exactly as the server reports it. */
function Schedule({ bookingId, title }: { bookingId: string; title: string }) {
  const { projectId, today } = useFpna()
  const q = useRc2Query(`fpna-basis-position:${projectId}:${bookingId}:${today}`, () =>
    receivables.position(projectId, bookingId, today),
  )
  return (
    <div className="mt-3 rounded-card border border-line p-3">
      <p className="text-body font-medium">{title}: payment schedule</p>
      <QueryBoundary query={q} what="Booking position" operations={['financialPosition']}>
        {(p) => (
          <>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-caption sm:grid-cols-4 lg:grid-cols-7">
              {(
                [
                  ['Contract value', p.contractual],
                  ['Demanded to date', p.demanded],
                  ['Cleared by the bank', p.cleared],
                  ['Unapplied receipts', p.unapplied],
                  ['Past due', p.overdue],
                  ['Outstanding', p.outstanding],
                  ['Still to come', p.future],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-foreground-muted">{k}</dt>
                  <dd className="tabular-nums">
                    <Money value={v} />
                  </dd>
                </div>
              ))}
            </dl>
            <DataTable
              embedded
              rowKey={(i) => i.id}
              rows={p.schedule}
              columns={[
                { id: 's', header: 'Stage', render: (i: Instalment) => stageName(i.stage) },
                {
                  id: 'a',
                  header: 'Amount',
                  render: (i: Instalment) => <Money value={i.amount} />,
                },
                {
                  id: 'd',
                  header: 'Due',
                  render: (i: Instalment) => i.due_on ?? 'Not yet due-dated',
                },
                {
                  id: 'i',
                  header: 'Demand',
                  render: (i: Instalment) =>
                    i.invoice_id ? (
                      <Link className="text-brand hover:underline" to="/crm/finance/invoices">
                        Raised
                      </Link>
                    ) : (
                      <Badge tone="neutral">Not yet raised</Badge>
                    ),
                },
                {
                  id: 'p',
                  header: 'Paid',
                  render: (i: Instalment) => <Money value={i.paid} />,
                },
              ]}
            />
            {p.issues.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-caption text-warning">
                {p.issues.map((x) => (
                  <li key={x.code}>{x.message}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </QueryBoundary>
    </div>
  )
}

function planDraft(p: Plan): PlanDraft {
  return {
    name: p.name,
    date_from: p.date_from,
    date_to: p.date_to,
    currency: p.currency,
    owner_id: p.owner_id,
    method: p.method,
    lines: p.lines.map((l) => ({
      month: l.month,
      tower_id: l.tower_id,
      ...(l.unit_id ? { unit_id: l.unit_id } : {}),
      ...(l.unit_type_id ? { unit_type_id: l.unit_type_id } : {}),
      quantity: l.quantity,
      area_per_unit_sqft: l.area_per_unit_sqft,
      rate_per_sqft: l.rate_per_sqft,
      premium_per_unit: l.premium_per_unit,
      discount_per_unit: l.discount_per_unit,
      payment_plan_id: l.payment_plan_id,
    })),
  }
}

function PlanStages() {
  const { projectId } = useFpna()
  const plans = useRc2Query(`fpna-basis-plans:${projectId}`, () =>
    salesPlans.list(projectId, { limit: 50 }),
  )
  const [chosen, setChosen] = useState('')
  // Only plans that are approved or in force produce planned receipts; a draft is a proposal.
  const list =
    plans.status === 'ready'
      ? plans.data.items.filter((p) => p.status === 'approved' || p.status === 'active')
      : []
  const plan = list.find((p) => p.id === (chosen || list[0]?.id))
  const preview = useRc2Query(
    `fpna-basis-preview:${projectId}:${plan?.id}:${plan?.version}`,
    () => salesPlans.preview(projectId, crypto.randomUUID(), planDraft(plan as Plan)),
    Boolean(plan),
  )
  const payPlans = useRc2Query(`fpna-basis-payplans:${projectId}`, () =>
    authedFetch<PaymentPlanFull[]>(`/projects/${projectId}/payment-plans`),
  )
  const [through, setThrough] = useState('')
  const [drill, setDrill] = useState<string | null>(null)
  // Tower names are read only when a month is opened: the tower list needs a permission some finance roles lack.
  const towers = useRc2Query(
    `fpna-basis-towers:${projectId}`,
    () => loadTowers(projectId),
    drill !== null,
  )
  const tName = (id: string) =>
    towers.status === 'ready' ? (towers.data.find((t) => t.id === id)?.name ?? 'Tower') : 'Tower'
  return (
    <section aria-label="Planned sales collections">
      <h3 className="text-label font-medium">Planned sales collections, by stage</h3>
      <QueryBoundary
        query={plans}
        what="Sales plans"
        operations={['listSalesPlans']}
        isEmpty={() => list.length === 0}
        emptyTitle="No approved sales plan"
        emptyHint="Planned collections come from an approved or active sales plan."
      >
        {() => (
          <div className="flex flex-col gap-3">
            <NamedSelect
              label="Sales plan"
              options={list.map((p) => ({
                id: p.id,
                label: `${p.name} · ${p.date_from} to ${p.date_to}`,
              }))}
              value={plan?.id ?? ''}
              onChange={setChosen}
            />
            {payPlans.status === 'ready' && plan && (
              <div aria-label="Payment plans used">
                <p className="text-caption font-medium">Payment plan(s) used</p>
                <ul className="mt-1 flex flex-col gap-1 text-caption">
                  {[...new Set(plan.lines.map((l) => l.payment_plan_id))].map((id) => {
                    const pp = payPlans.data.find((x) => x.id === id)
                    return (
                      <li key={id}>
                        <span className="font-medium">
                          {pp ? pp.name : 'A payment plan you cannot read'}
                        </span>
                        {pp &&
                          ': ' +
                            pp.milestones
                              .map(
                                (m) =>
                                  `${m.name} ${m.percent}% ${triggerName(m.trigger)}${m.due_in_days ? `, ${m.due_in_days} days after` : ''}`,
                              )
                              .join(' · ')}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
            <QueryBoundary
              query={preview}
              what="Planned receipts"
              operations={['previewSalesPlan']}
            >
              {(pv) => {
                const totals = receiptTotals(pv.receipts)
                const upTo = through || pv.receipts[pv.receipts.length - 1]?.month.slice(0, 7) || ''
                return (
                  <>
                    <p className="text-caption text-foreground-muted">
                      {pv.totals.units} units · {pv.totals.area_sqft} sq ft · sales{' '}
                      {displayMoney(pv.totals.sales_value)}. The server calculated these receipts
                      from the plan and its payment plans.
                    </p>
                    <DataTable
                      embedded
                      rowKey={(r) => r.month}
                      rows={pv.receipts}
                      columns={[
                        {
                          id: 'm',
                          header: 'Month',
                          render: (r: ReceiptMonth) => (
                            <button
                              className="text-left text-brand hover:underline"
                              onClick={() => setDrill(drill === r.month ? null : r.month)}
                            >
                              {monthLabel(r.month)}
                            </button>
                          ),
                        },
                        {
                          id: 'b',
                          header: 'Booking',
                          render: (r: ReceiptMonth) => <Money value={r.booking} />,
                        },
                        {
                          id: 'a',
                          header: 'Agreement',
                          render: (r: ReceiptMonth) => <Money value={r.aos} />,
                        },
                        {
                          id: 'c',
                          header: 'Construction-linked',
                          render: (r: ReceiptMonth) => <Money value={r.clp} />,
                        },
                        {
                          id: 't',
                          header: 'Total',
                          render: (r: ReceiptMonth) => <Money value={r.total} strong />,
                        },
                      ]}
                    />
                    <p className="text-caption">
                      Plan total: booking <Money value={totals.booking} />, agreement{' '}
                      <Money value={totals.aos} />, construction-linked <Money value={totals.clp} />
                      , all <Money value={totals.total} strong />.
                    </p>
                    <div className="flex flex-wrap items-end gap-3">
                      <NamedSelect
                        label="Collected through"
                        options={pv.receipts.map((r) => ({
                          id: r.month.slice(0, 7),
                          label: monthLabel(r.month),
                        }))}
                        value={upTo}
                        onChange={setThrough}
                      />
                      <p className="pb-2 text-body">
                        = <Money value={receiptsThrough(pv.receipts, upTo)} strong />
                      </p>
                    </div>
                    {drill && (
                      <div className="rounded-card border border-line p-3">
                        <p className="text-body font-medium">
                          Sales planned in {monthLabel(drill)}
                        </p>
                        <DataTable
                          embedded
                          rowKey={(l) => l.id}
                          rows={pv.lines.filter((l) => l.month === drill)}
                          emptyMessage="No sales are planned in this month; its receipts come from earlier months."
                          columns={[
                            {
                              id: 't',
                              header: 'Tower',
                              render: (l: PlanLine) => tName(l.tower_id),
                            },
                            { id: 'u', header: 'Units', render: (l: PlanLine) => l.quantity },
                            {
                              id: 'a',
                              header: 'Area × rate',
                              render: (l: PlanLine) =>
                                `${l.area_per_unit_sqft} sq ft × ₹${l.rate_per_sqft}`,
                            },
                            {
                              id: 'v',
                              header: 'Sales value',
                              render: (l: PlanLine) => <Money value={l.sales_value} />,
                            },
                          ]}
                        />
                        <Link
                          className="mt-2 inline-block text-brand hover:underline"
                          to={`/crm/sales/planning/${plan?.id}`}
                        >
                          Open the sales plan
                        </Link>
                      </div>
                    )}
                  </>
                )
              }}
            </QueryBoundary>
          </div>
        )}
      </QueryBoundary>
    </section>
  )
}

function NotSupplied() {
  return (
    <section
      aria-label="What the server does not supply"
      className="rounded-control bg-pale px-3 py-2 text-caption"
    >
      <p className="font-medium">Not supplied by the server, so not shown</p>
      <ul className="mt-1 list-disc pl-5">
        <li>
          A construction-progress percentage and a cumulative collection-eligibility figure.
          Construction-linked amounts follow the payment plan&apos;s stages and certificates;
          nothing here estimates them.
        </li>
        <li>
          The current eligible demand and previous valid demands of a billing run are shown per
          booking when you preview billing:{' '}
          <Link className="text-brand hover:underline" to="/crm/milestones?tab=billing">
            Milestones › Billing
          </Link>
          .
        </li>
      </ul>
    </section>
  )
}
