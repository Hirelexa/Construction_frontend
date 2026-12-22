import { useMemo, useState, type ReactNode } from 'react'
import { Badge, Button, Card, Input, useToast } from '@shared/components'
import ExportButton from '@shared/export/ExportButton'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { useProject } from '@shared/project/project'
import { cn } from '@shared/utils/cn'
import { inr } from '@shared/utils/format'
import { useBackendProject } from '../../owners/hooks'
import {
  cellKey,
  changes,
  draftFrom,
  draftProblems,
  monthLabel,
  thisMonth,
  type Draft,
} from '../targets'
import {
  loadReport,
  loadTargets,
  saveTargets,
  type ReceivableRow,
  type ReportRow,
} from '../targetsApi'

const SPANS = [6, 12, 18, 24] as const
const SELECT = 'h-[38px] rounded-control border border-line-input bg-surface px-3 text-input'
const num = (v: string | null | undefined) => (v == null ? 0 : Number(v))
const money = (v: string | null | undefined) => inr(num(v))

/**
 * Sales targets and receivables (the notes' page 2). Per tower and month: the target, the units
 * not sold the month before (added to this month's), what was sold and its value, and a flag when
 * the target is more than the flats left. Per month: the money expected at booking and on work
 * completion against the money received, and what is still outstanding.
 */
export default function TargetsPage() {
  const project = useProject()
  // The server's project with this name (the shell's list may be the local one).
  const backend = useBackendProject(project.name)
  const projectId = backend.status === 'ready' ? backend.projectId : ''
  const toast = useToast()
  const canManage = useCan('sales:manage_bookings')
  const [start, setStart] = useState(thisMonth())
  const [span, setSpan] = useState<number>(12)
  const [towerId, setTowerId] = useState<string>('')
  const [rev, setRev] = useState(0)
  // The cells typed since the targets were loaded, for that load only.
  const [edits, setEdits] = useState<{ load: string; cells: Draft }>({ load: '', cells: {} })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const targets = useAsync(`targets:${projectId}:${start}:${span}:${rev}`, () =>
    projectId ? loadTargets(projectId, start, span) : Promise.resolve(null),
  )
  const report = useAsync(`targets-report:${projectId}:${start}:${span}:${towerId}:${rev}`, () =>
    projectId ? loadReport(projectId, start, span, towerId || null) : Promise.resolve(null),
  )
  const saved = useMemo(() => draftFrom(targets.data?.cells ?? []), [targets.data])
  const load = `${projectId}:${start}:${span}:${rev}`
  const typed = edits.load === load ? edits.cells : {}
  const draft: Draft = { ...saved, ...typed }

  const pending = changes(saved, draft)
  const problems = draftProblems(draft)
  const set = (key: string, part: 'units' | 'price', value: string) =>
    setEdits({
      load,
      cells: {
        ...typed,
        [key]: { ...(draft[key] ?? { units: '', price: '' }), [part]: value.trim() },
      },
    })

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await saveTargets(projectId, pending)
      toast(`${pending.length} target(s) saved`)
      setRev((n) => n + 1)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const months = targets.data?.months ?? report.data?.months ?? []
  const towers = targets.data?.towers ?? []
  const rows = report.data
    ? towerId
      ? report.data.rows.filter((r) => r.tower_id === towerId)
      : report.data.totals
    : []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-heading font-semibold text-foreground-ink">
            Sales targets &amp; receivables
          </h1>
          <p className="text-body text-foreground-muted">
            Units not sold in a month are added to the next month&apos;s target.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-caption text-foreground-muted">
            From
            <input
              type="month"
              aria-label="First month"
              className={SELECT}
              value={start}
              onChange={(e) => e.target.value && setStart(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-caption text-foreground-muted">
            Months
            <select
              aria-label="Months shown"
              className={SELECT}
              value={span}
              onChange={(e) => setSpan(Number(e.target.value))}
            >
              {SPANS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-caption text-foreground-muted">
            Tower
            <select
              aria-label="Tower shown"
              className={SELECT}
              value={towerId}
              onChange={(e) => setTowerId(e.target.value)}
            >
              <option value="">All towers</option>
              {towers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <ExportButton
            filename="sales-targets"
            rows={rows}
            columns={[
              { header: 'Month', value: (r) => monthLabel(r.month) },
              { header: 'Target (units)', value: (r) => r.target },
              { header: 'Carried from last month', value: (r) => r.carried_in },
              { header: 'Effective target', value: (r) => r.effective_target },
              { header: 'Sold', value: (r) => r.sold },
              { header: 'Not sold, moved to next month', value: (r) => r.shortfall },
              { header: 'Flats left (start of month)', value: (r) => r.available },
              { header: 'Sale value', value: (r) => r.sale_value },
              { header: 'Average price per sq ft (sold)', value: (r) => r.avg_price },
              { header: 'Cumulative sold', value: (r) => r.cumulative_sold },
              { header: 'Cumulative sale value', value: (r) => r.cumulative_value },
              {
                header: 'Expected receipts',
                value: (r) =>
                  report.data?.receivables.find((x) => x.month === r.month)?.expected_total,
              },
              {
                header: 'Received',
                value: (r) => report.data?.receivables.find((x) => x.month === r.month)?.received,
              },
            ]}
          />
        </div>
      </div>

      {targets.error || report.error ? (
        <p role="alert" className="text-body text-danger">
          {errorMessage(targets.error ?? report.error)}
        </p>
      ) : null}

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-subheading font-semibold">Targets to sell</h2>
          {canManage && (
            <Button
              variant="primary"
              disabled={busy || pending.length === 0 || problems.length > 0}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : `Save targets${pending.length ? ` (${pending.length})` : ''}`}
            </Button>
          )}
        </div>
        <Grid months={months}>
          {towers.map((t) => (
            <TargetRow
              key={t.id}
              name={t.name.toLowerCase().startsWith('tower') ? t.name : `Tower ${t.name}`}
              hint={`${t.flats} flats`}
              months={months}
              towerId={t.id}
              draft={draft}
              problems={problems}
              editable={canManage}
              onChange={set}
            />
          ))}
        </Grid>
        <p className="text-caption text-foreground-muted">
          Units to sell each month, and the average price per sq ft aimed for (optional). Clear a
          cell to remove its target.
        </p>
        {error && (
          <p role="alert" className="text-body text-danger">
            {error}
          </p>
        )}
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="text-subheading font-semibold">
          Sales against target {towerId ? '' : '(all towers)'}
        </h2>
        <Grid months={months}>
          <Line label="Target set" cells={rows.map((r) => r.target)} />
          <Line label="Carried from last month" cells={rows.map((r) => r.carried_in)} />
          <Line
            label="To sell this month"
            strong
            cells={rows.map((r) => (
              <span key={r.month} className="inline-flex items-center gap-1">
                {r.effective_target}
                {r.not_achievable && <Badge tone="danger">Not achievable</Badge>}
              </span>
            ))}
          />
          <Line label="Sold" strong cells={rows.map((r) => r.sold)} />
          <Line label="Not sold → next month" cells={rows.map((r) => r.shortfall)} />
          <Line label="Flats left (start of month)" cells={rows.map((r) => r.available)} />
          <Line label="Sale value" cells={rows.map((r) => money(r.sale_value))} />
          <Line label="Avg price / sq ft (sold)" cells={rows.map((r) => avg(r))} />
          <Line label="Cumulative sold" cells={rows.map((r) => r.cumulative_sold)} />
          <Line label="Cumulative sale value" cells={rows.map((r) => money(r.cumulative_value))} />
        </Grid>
      </Card>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="text-subheading font-semibold">Receivables</h2>
        <Grid months={months}>
          <Money
            label="Expected on booking (booking, AOS)"
            rows={report.data?.receivables}
            k="expected_booking"
          />
          <Money
            label="Expected on work completion"
            rows={report.data?.receivables}
            k="expected_work"
          />
          <Money
            label="Other (agreement, registration, dates)"
            rows={report.data?.receivables}
            k="expected_other"
          />
          <Money label="Total expected" strong rows={report.data?.receivables} k="expected_total" />
          <Money label="Received" strong rows={report.data?.receivables} k="received" />
          <Money label="Expected so far" rows={report.data?.receivables} k="cumulative_expected" />
          <Money label="Received so far" rows={report.data?.receivables} k="cumulative_received" />
          <Money
            label="Outstanding (receivable check)"
            strong
            rows={report.data?.receivables}
            k="outstanding"
          />
        </Grid>
        <p className="text-caption text-foreground-muted">
          A stage still to come is counted in the month it is expected to finish (its plan&apos;s
          estimated date), with the booking&apos;s GST.
          {report.data && num(report.data.unscheduled_work) > 0 && (
            <>
              {' '}
              {money(report.data.unscheduled_work)} is for stages with no estimated date yet; set
              the dates in Finance → Milestones.
            </>
          )}
        </p>
      </Card>
    </div>
  )
}

function avg(r: ReportRow): ReactNode {
  const got = r.avg_price ? inr(num(r.avg_price)) : '—'
  return r.target_avg_price ? `${got} / ${inr(num(r.target_avg_price))}` : got
}

/** A table with a label column and one column per month, scrolling sideways when wide. */
function Grid({ months, children }: { months: string[]; children: ReactNode }) {
  return (
    <div className="thin-scroll overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-body">
        <thead>
          <tr className="text-caption text-foreground-muted">
            <th className="sticky left-0 bg-surface px-2 py-1 text-left font-medium" />
            {months.map((m) => (
              <th key={m} className="px-2 py-1 text-right font-medium whitespace-nowrap">
                {monthLabel(m)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function Line({ label, cells, strong }: { label: string; cells: ReactNode[]; strong?: boolean }) {
  return (
    <tr className="border-t border-line">
      <th
        scope="row"
        className={cn(
          'sticky left-0 bg-surface px-2 py-1 text-left whitespace-nowrap',
          strong ? 'font-semibold text-foreground-ink' : 'font-normal text-foreground-body',
        )}
      >
        {label}
      </th>
      {cells.map((c, i) => (
        <td
          key={i}
          className={cn('px-2 py-1 text-right whitespace-nowrap', strong && 'font-semibold')}
        >
          {c}
        </td>
      ))}
    </tr>
  )
}

function Money({
  label,
  rows,
  k,
  strong,
}: {
  label: string
  rows: ReceivableRow[] | undefined
  k: keyof Omit<ReceivableRow, 'month'>
  strong?: boolean
}) {
  return <Line label={label} strong={strong} cells={(rows ?? []).map((r) => money(r[k]))} />
}

function TargetRow({
  name,
  hint,
  months,
  towerId,
  draft,
  problems,
  editable,
  onChange,
}: {
  name: string
  hint: string
  months: string[]
  towerId: string
  draft: Draft
  problems: string[]
  editable: boolean
  onChange: (key: string, part: 'units' | 'price', value: string) => void
}) {
  return (
    <tr className="border-t border-line align-top">
      <th scope="row" className="sticky left-0 bg-surface px-2 py-2 text-left font-medium">
        {name}
        <span className="block text-caption font-normal text-foreground-muted">{hint}</span>
      </th>
      {months.map((m) => {
        const key = cellKey(towerId, m)
        const v = draft[key] ?? { units: '', price: '' }
        const bad = problems.includes(key)
        return (
          <td key={m} className="px-1 py-1">
            <div className="flex w-[84px] flex-col gap-1">
              <Input
                aria-label={`${name} ${monthLabel(m)} units`}
                inputMode="numeric"
                placeholder="Units"
                disabled={!editable}
                className={cn('h-[30px] text-right', bad && 'border-danger')}
                value={v.units}
                onChange={(e) => onChange(key, 'units', e.target.value)}
              />
              <Input
                aria-label={`${name} ${monthLabel(m)} price per sq ft`}
                inputMode="decimal"
                placeholder="₹/sq ft"
                disabled={!editable}
                className={cn('h-[30px] text-right', bad && 'border-danger')}
                value={v.price}
                onChange={(e) => onChange(key, 'price', e.target.value)}
              />
            </div>
          </td>
        )
      })}
    </tr>
  )
}
