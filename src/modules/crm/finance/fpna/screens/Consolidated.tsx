import { useState } from 'react'
import { newestForecasts } from '../newestForecasts'
import { Badge, Button, Card, DataTable, FormField, Input, StatTile } from '@shared/components'
import { fpna, moneyInput, type rc4 } from '@shared/api/planning'
import { QueryBoundary, monthLabel } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useProjects } from '@shared/project/project'
import { isBackendId } from '@shared/planning'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { useLabels } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { useForecastRun, type RunState } from '../useForecastRun'
import { ForecastView } from '../ForecastView'
import { CoverageStrip, LoadMore, Money, Panel } from '../ui'
import {
  byDepartment,
  byProject,
  emptyRow,
  compareFinancing,
  excludedProjects,
  reconcile,
} from '../consolidatedModel'

const SCOPE = 'organization' as const

/** The newest successful organization forecast with (or without) new funding. */
function useLatest(projectId: string, financing: boolean) {
  return useRc2Query(`fpna-consol:${projectId}:${financing}`, async () => {
    const page = await newestForecasts(projectId, { scope: SCOPE }, 20)
    const hit = page.items.find((f) => f.data.include_financing === financing)
    return hit ?? null
  })
}

/**
 * S17b Consolidated forecast (organization scope). Totals are the server's own: it eliminates
 * internal transfers and lists the projects it included. This screen never adds project figures
 * together to make a total, says which authorized projects are missing, and shows the difference
 * between the project rows and the consolidated figure instead of hiding it.
 */
export default function Consolidated() {
  const { projectId, range, can, today } = useFpna()
  const projects = useProjects().filter((p) => isBackendId(p.id))
  const nameOf = (id: string) =>
    projects.find((p) => p.id === id)?.name ?? 'A project you cannot open'
  const withF = useLatest(projectId, true)
  const without = useLatest(projectId, false)
  const [drill, setDrill] = useState<string | null>(null)
  const [form, setForm] = useState({ reserve: '0.00', opening: '' })
  const a = useForecastRun(projectId)
  const b = useForecastRun(projectId)
  const reserve = moneyInput(form.reserve)
  const ready = Boolean(reserve && form.opening)
  const busy = [a, b].some((r) => r.state.phase === 'starting' || r.state.phase === 'waiting')
  const start = () => {
    if (!ready) return
    const base = {
      scope: SCOPE,
      as_of: today,
      start: today,
      months: 12,
      grain: 'month' as const,
      opening_source_id: form.opening,
      reserve: reserve as string,
    }
    void a.start({ ...base, include_financing: true })
    void b.start({ ...base, include_financing: false })
  }
  const finished = a.state.phase === 'done' || b.state.phase === 'done'
  const [seen, setSeen] = useState(false)
  if (finished && !seen) {
    setSeen(true)
    withF.reload()
    without.reload()
  }
  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-control bg-pale px-3 py-2 text-body">
        Organization view across the projects you are allowed to see. Internal transfers are
        eliminated by the server; this page never adds project figures together to make a total.
      </p>
      <Panel title="Run the consolidated forecast">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="Reserve (₹)">
            <Input
              inputMode="decimal"
              value={form.reserve}
              onChange={(e) => setForm({ ...form, reserve: e.target.value.trim() })}
            />
          </FormField>
          <LookupField
            kind="opening_source"
            label="Opening source"
            required
            value={form.opening}
            onChange={(id) => setForm({ ...form, opening: id })}
          />
        </div>
        <p className="mt-2 text-caption text-foreground-muted">
          Runs twice for the next 12 months: with new funding and with operations only. It is an
          analysis; it changes no budget, loan or payment.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            disabled={!can('fpna_forecast:run') || !ready || busy}
            title={can('fpna_forecast:run') ? undefined : 'Your role cannot run forecasts'}
            onClick={start}
          >
            {busy ? 'Running…' : 'Run both forecasts'}
          </Button>
          {[a, b].map((r, i) =>
            r.state.phase === 'failed' ? (
              <span key={i} role="alert" className="text-caption text-danger">
                {i === 0 ? 'With funding: ' : 'Operations only: '}
                {r.state.message}
              </span>
            ) : r.state.phase === 'gave-up' ? (
              <span key={i} role="alert" className="text-caption text-warning">
                {i === 0 ? 'With funding' : 'Operations only'} is still {r.state.job.state}; a
                worker must be running.
              </span>
            ) : null,
          )}
        </div>
      </Panel>
      <QueryBoundary query={withF} what="Consolidated forecast" operations={['rc4ListForecasts']}>
        {(f) =>
          f ? (
            <Body
              runs={[a.state, b.state]}
              forecast={f}
              without={without.status === 'ready' ? without.data : null}
              authorized={projects.map((p) => p.id)}
              nameOf={nameOf}
              drill={drill}
              setDrill={setDrill}
              range={range}
            />
          ) : (
            <Card>
              <p className="text-body text-foreground-muted">
                No consolidated forecast has been calculated yet. Choose the opening source and run
                one.
              </p>
            </Card>
          )
        }
      </QueryBoundary>
    </div>
  )
}

function Body({
  runs,
  forecast,
  without,
  authorized,
  nameOf,
  drill,
  setDrill,
  range,
}: {
  runs: readonly RunState[]
  forecast: rc4.Rc4Forecast
  without: rc4.Rc4Forecast | null
  authorized: string[]
  nameOf: (id: string) => string
  drill: string | null
  setDrill: (id: string | null) => void
  range: { start: string; end: string }
}) {
  const { projectId } = useFpna()
  const labels = useLabels()
  const missing = excludedProjects(authorized, forecast.scope_projects)
  const entries = usePagedList(
    `fpna-consol-entries:${forecast.id}`,
    (cursor) =>
      fpna.forecasts.entries(projectId, forecast.id, {
        start: forecast.periods[0]?.start ?? range.start,
        end: forecast.periods[forecast.periods.length - 1]?.end ?? range.end,
        limit: 100,
        cursor,
      }),
    forecast.periods.length > 0,
  )
  const uses = usePagedList(`fpna-consol-use:${projectId}:${range.start}`, (cursor) =>
    fpna.utilization(projectId, {
      start: range.start,
      end: range.end,
      scope: SCOPE,
      limit: 100,
      cursor,
    }),
  )
  const found = byProject(entries.items)
  // Every included project gets a row, even one with no entries: absence is shown, not hidden.
  const rows = [
    ...found,
    ...forecast.scope_projects
      .filter((id) => !found.some((r) => r.projectId === id))
      .map((id) => ({ ...emptyRow(id), none: true })),
  ]
  const departments = byDepartment(uses.items)
  const diff = reconcile(rows, forecast.periods)
  const complete = !entries.hasMore
  const cmp = without ? compareFinancing(forecast, without) : null
  const gaps = forecast.periods.filter(
    (p) => p.gap !== null && !p.gap.startsWith('-') && p.gap !== '0.00',
  )
  const selected = rows.find((r) => r.projectId === drill)
  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && (
        <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-body font-medium">
          This consolidation is a subset: {missing.map(nameOf).join(', ')}{' '}
          {missing.length === 1 ? 'is' : 'are'} not included, so it is not the whole organization.
        </p>
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <StatTile
          label="Projects included"
          value={String(forecast.scope_projects.length)}
          note={forecast.scope_projects.map(nameOf).join(', ')}
        />
        <StatTile
          label="Months with a funding gap"
          value={forecast.complete ? String(gaps.length) : 'Unknown'}
        />
      </div>
      <ForecastView forecast={forecast} runs={runs} />
      <TransferElimination forecast={forecast} />
      <Panel title="Funding gaps by month">
        {!forecast.complete ? (
          <p className="text-body text-foreground-muted">
            Not shown: a source or the opening balance is missing, so a gap cannot be stated.
          </p>
        ) : gaps.length === 0 ? (
          <p className="text-body">No month falls below the reserve.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {gaps.map((p) => (
              <li key={p.start}>
                <Badge tone="danger">
                  {monthLabel(p.start)}: <Money value={p.gap} />
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="With new funding and operations only">
        {!without ? (
          <p className="text-body text-foreground-muted">
            No operations-only run exists yet. Run both forecasts to compare.
          </p>
        ) : !cmp || !cmp.ok ? (
          <p role="alert" className="text-body text-warning">
            {cmp && !cmp.ok ? cmp.reason : ''}
          </p>
        ) : (
          <div
            className="thin-scroll overflow-x-auto"
            role="region"
            aria-label="Financing comparison"
            tabIndex={0}
          >
            <table className="w-full min-w-[640px] text-body tabular-nums">
              <caption className="sr-only">Closing balance with and without new funding</caption>
              <thead className="text-caption text-foreground-muted">
                <tr>
                  {[
                    'Period',
                    'Closing with funding',
                    'Closing operations only',
                    'Funding effect',
                    'Gap with',
                    'Gap without',
                  ].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 text-left font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cmp.rows.map((r) => (
                  <tr key={r.start} className="border-t border-line">
                    <th scope="row" className="px-3 py-2 text-left font-medium">
                      {monthLabel(r.start)}
                    </th>
                    <td className="px-3 py-2">
                      <Money value={r.closingWith} />
                    </td>
                    <td className="px-3 py-2">
                      <Money value={r.closingWithout} />
                    </td>
                    <td className="px-3 py-2">
                      <Money value={r.difference} />
                    </td>
                    <td className="px-3 py-2">
                      <Money value={r.gapWith} />
                    </td>
                    <td className="px-3 py-2">
                      <Money value={r.gapWithout} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {without && !without.complete && (
          <CoverageStrip coverage={without.coverage} title="Operations-only sources" />
        )}
      </Panel>
      <Panel title="Cash in and out by project">
        {!complete && (
          <p role="alert" className="mb-2 text-caption text-warning">
            Only the first {entries.items.length} entries are loaded, so the project rows are
            partial. Load the rest before comparing them with the consolidated figure.
          </p>
        )}
        <DataTable
          rowKey={(r) => r.projectId}
          rows={rows}
          emptyMessage="No dated entries were returned."
          columns={[
            {
              id: 'p',
              header: 'Project',
              render: (r) => (
                <button
                  className="text-left text-brand hover:underline"
                  onClick={() => setDrill(r.projectId === drill ? null : r.projectId)}
                >
                  {nameOf(r.projectId)}
                </button>
              ),
            },
            {
              id: 'i',
              header: 'Cash in',
              render: (r) => ('none' in r ? 'No entries' : <Money value={fmt(r.totalIn)} />),
            },
            {
              id: 'o',
              header: 'Cash out',
              render: (r) => ('none' in r ? 'No entries' : <Money value={fmt(r.totalOut)} />),
            },
            {
              id: 'n',
              header: 'Net',
              render: (r) => ('none' in r ? '—' : <Money value={fmt(r.totalIn - r.totalOut)} />),
            },
          ]}
        />
        <LoadMore list={entries} />
        <p className="mt-2 text-caption text-foreground-muted">
          Difference from the consolidated figure — in: <Money value={diff.inflow} />, out:{' '}
          <Money value={diff.outflow} />. A difference means internal transfers were eliminated or
          part of the figure is not itemised; the consolidated total above is the one to use.
        </p>
        {selected && (
          <div className="mt-3 rounded-card border border-line p-3">
            <p className="text-body font-medium">{nameOf(selected.projectId)} by month</p>
            <ul className="mt-1 grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
              {[...selected.months.entries()]
                .sort(([x], [y]) => x.localeCompare(y))
                .map(([m, v]) => (
                  <li key={m} className="text-caption tabular-nums">
                    {monthLabel(`${m}-01`)}: in <Money value={fmt(v.in)} />, out{' '}
                    <Money value={fmt(v.out)} />
                  </li>
                ))}
              {(selected.unscheduled.in > 0n || selected.unscheduled.out > 0n) && (
                <li className="text-caption">
                  Not yet dated: in <Money value={fmt(selected.unscheduled.in)} />, out{' '}
                  <Money value={fmt(selected.unscheduled.out)} />
                </li>
              )}
            </ul>
          </div>
        )}
      </Panel>
      <Panel title="Budget use by department">
        <DataTable
          rowKey={(r) => r.departmentId}
          rows={departments}
          emptyMessage="No budget lines were returned for this year."
          columns={[
            { id: 'd', header: 'Department', render: (r) => labels(r.departmentId) },
            { id: 'r', header: 'Revised', render: (r) => <Money value={fmt(r.revised)} /> },
            { id: 'c', header: 'Consumed', render: (r) => <Money value={fmt(r.consumed)} /> },
            { id: 'm', header: 'Committed', render: (r) => <Money value={fmt(r.committed)} /> },
            { id: 'a', header: 'Available', render: (r) => <Money value={fmt(r.available)} /> },
          ]}
        />
        <LoadMore list={uses} />
        <p className="mt-2 text-caption text-foreground-muted">
          Budget authority is never pooled between projects: these are sums of what was returned,
          for reading only.
        </p>
      </Panel>
    </div>
  )
}

/**
 * Transfers between projects inside a consolidation. A transfer whose two legs are both matched to
 * the bank is left out of the organization figures (the money did not leave the organization); any
 * other transfer stays visible as the leg it is, and the forecast says so in its coverage. This
 * panel lists them and what the server reports; it removes nothing itself.
 */
function TransferElimination({ forecast }: { forecast: rc4.Rc4Forecast }) {
  const { projectId, can } = useFpna()
  const projects = useProjects()
  const nameOf = (id: string) => projects.find((p) => p.id === id)?.name ?? 'Another project'
  const list = useRc2Query(
    `fpna-consol-transfers:${projectId}`,
    () => fpna.transfers.list(projectId, { direction: 'all', limit: 100 }),
    can('fpna_fundtransfer:view'),
  )
  const cov = forecast.coverage.find((c) => c.source === 'internal_transfers')
  if (!can('fpna_fundtransfer:view')) return null
  return (
    <Panel title="Transfers between projects in this consolidation">
      <QueryBoundary
        query={list}
        what="Transfers"
        operations={['rc42ListTransfers']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No transfers between projects"
      >
        {(d) => {
          const live = d.items.filter((t) => ['approved', 'recorded'].includes(t.status))
          const left = live.filter((t) => t.reconciliation_status === 'reconciled')
          const reversed = d.items.filter((t) => t.status === 'reversed')
          return (
            <div className="flex flex-col gap-2">
              <p className="text-body">
                {live.length} transfer{live.length === 1 ? '' : 's'} in effect: {left.length} fully
                matched to the bank (left out of the organization totals),{' '}
                {live.length - left.length} still visible as a cash leg until both sides are
                matched.
              </p>
              {cov && (
                <p className="text-caption text-warning">
                  The forecast reports: {cov.status} — {cov.reason ?? 'no reason given'}
                </p>
              )}
              <DataTable
                embedded
                rowKey={(t) => t.id}
                rows={live}
                emptyMessage="No transfer is in effect."
                columns={[
                  { id: 'r', header: 'Reference', render: (t) => t.reference },
                  {
                    id: 'p',
                    header: 'From → to',
                    render: (t) =>
                      `${nameOf(t.source_project_id)} → ${nameOf(t.destination_project_id)}`,
                  },
                  { id: 'a', header: 'Amount', render: (t) => <Money value={t.amount} /> },
                  {
                    id: 'e',
                    header: 'In the organization total',
                    render: (t) =>
                      t.reconciliation_status === 'reconciled'
                        ? 'Eliminated at organization level (both legs matched)'
                        : 'Shown as a leg',
                  },
                ]}
              />
              <p className="text-caption text-foreground-muted">
                Each transfer is measured by its own legs (transfer:reference), so other transfers
                between the same projects are never mixed in. Within each project both legs stay
                visible; only the organization view eliminates a fully matched pair.
              </p>
              {reversed.length > 0 && (
                <>
                  <h3 className="text-label font-medium">Reversed transfers</h3>
                  <DataTable
                    embedded
                    rowKey={(t) => t.id}
                    rows={reversed}
                    columns={[
                      { id: 'r', header: 'Reference', render: (t) => t.reference },
                      {
                        id: 'p',
                        header: 'From → to',
                        render: (t) =>
                          `${nameOf(t.source_project_id)} → ${nameOf(t.destination_project_id)}`,
                      },
                      { id: 'a', header: 'Amount', render: (t) => <Money value={t.amount} /> },
                      {
                        id: 'e',
                        header: 'In the organization total',
                        render: () => 'Neither leg counts (reversed)',
                      },
                    ]}
                  />
                </>
              )}
            </div>
          )
        }}
      </QueryBoundary>
    </Panel>
  )
}

const fmt = (paise: bigint): string => {
  const neg = paise < 0n
  const a = neg ? -paise : paise
  return `${neg ? '-' : ''}${a / 100n}.${String(a % 100n).padStart(2, '0')}`
}
