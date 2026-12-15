import { useMemo, useState } from 'react'
import { Badge, Segmented } from '@shared/components'
import { inr } from '@shared/utils/format'
import type { Row } from './api'

type Metric = 'leads' | 'visits' | 'booked' | 'spend' | 'perLead'

type MetricInfo = {
  id: Metric
  label: string
  value: (r: Row) => number | null
  money: boolean
  /** For cost, the smallest number is the best one. */
  lowerIsBetter: boolean
  /** One line under the buttons that says how to read the bars. */
  hint: string
}

const METRICS: readonly MetricInfo[] = [
  {
    id: 'leads',
    label: 'Leads',
    value: (r) => r.leads,
    money: false,
    lowerIsBetter: false,
    hint: 'Each bar is the number of leads the source brought in. Longer is better.',
  },
  {
    id: 'visits',
    label: 'Site visits',
    value: (r) => r.visits,
    money: false,
    lowerIsBetter: false,
    hint: 'Each bar is the number of leads from the source that visited the site. Longer is better.',
  },
  {
    id: 'booked',
    label: 'Bookings',
    value: (r) => r.booked,
    money: false,
    lowerIsBetter: false,
    hint: 'Each bar is the number of leads from the source that ended in a booking. Longer is better.',
  },
  {
    id: 'spend',
    label: 'Spend',
    value: (r) => r.spend,
    money: true,
    lowerIsBetter: false,
    hint: 'Each bar is the money spent on the source. It shows where the money goes, not what it earns.',
  },
  {
    id: 'perLead',
    label: 'Cost per lead',
    value: (r) => r.perLead,
    money: true,
    lowerIsBetter: true,
    hint: 'Each bar is what one lead costs on the source. Shorter is cheaper, so shorter is better.',
  },
]

const count = (n: number) => n.toLocaleString('en-IN')

function headline(metric: MetricInfo, shown: { row: Row; value: number }[]): string {
  if (shown.length === 0) return 'Nothing to show for this period yet.'
  const top = shown[0]
  const sum = shown.reduce((s, x) => s + x.value, 0)
  const only = shown.length === 1
  switch (metric.id) {
    case 'leads':
      return only
        ? `${top.row.label} is the only source with leads: ${count(top.value)}.`
        : `${top.row.label} brings the most leads: ${count(top.value)} of ${count(sum)}.`
    case 'visits':
      return only
        ? `${top.row.label} is the only source with site visits: ${count(top.value)}.`
        : `${top.row.label} brings the most site visits: ${count(top.value)} of ${count(sum)}.`
    case 'booked':
      return only
        ? `${top.row.label} is the only source with bookings: ${count(top.value)}.`
        : `${top.row.label} brings the most bookings: ${count(top.value)} of ${count(sum)}.`
    case 'spend':
      return only
        ? `All the money goes to ${top.row.label}: ${inr(top.value)}.`
        : `Most of the money goes to ${top.row.label}: ${inr(top.value)} of ${inr(sum)}.`
    case 'perLead': {
      const last = shown[shown.length - 1]
      return only
        ? `${top.row.label} costs ${inr(top.value)} a lead.`
        : `${top.row.label} is the cheapest way to get a lead at ${inr(top.value)}. ${last.row.label} costs the most at ${inr(last.value)}.`
    }
  }
}

/**
 * One bar per source for the period on screen. The buttons change what the bars show; the sentence
 * above says the main point in plain words. Sources with nothing to show for the chosen view are
 * named underneath instead of drawn as empty bars.
 */
export default function ChannelChart({
  rows,
  withoutChannel = 0,
  busy,
  ready = true,
}: {
  /** The channels to compare. Leads without a channel are not one: pass how many there are. */
  rows: readonly Row[]
  withoutChannel?: number
  busy?: boolean
  /** False while the first numbers are still on their way. */
  ready?: boolean
}) {
  const [metricId, setMetricId] = useState<Metric>('leads')
  const metric = METRICS.find((m) => m.id === metricId) ?? METRICS[0]

  const { shown, left } = useMemo(() => {
    const withValue = rows.flatMap((row) => {
      const value = metric.value(row)
      return value !== null && value > 0 ? [{ row, value }] : []
    })
    withValue.sort((a, b) => (metric.lowerIsBetter ? a.value - b.value : b.value - a.value))
    const names = new Set(withValue.map((x) => x.row.label))
    return { shown: withValue, left: rows.filter((r) => !names.has(r.label)).map((r) => r.label) }
  }, [rows, metric])

  const max = Math.max(1, ...shown.map((x) => x.value))
  const format = (n: number) => (metric.money ? inr(n) : count(n))

  return (
    <div className="mt-3" aria-busy={busy ? true : undefined}>
      <Segmented
        label="Show"
        value={metricId}
        onChange={setMetricId}
        options={METRICS.map((m) => ({ id: m.id, label: m.label }))}
      />
      <p role="status" className="mt-3 text-subheading text-foreground-ink">
        {ready ? headline(metric, shown) : 'Loading the sources…'}
      </p>
      <p className="text-caption text-foreground-muted">{metric.hint}</p>

      <ul
        aria-label="Source results"
        className={`mt-3 flex flex-col gap-3 transition-opacity ${busy ? 'opacity-50' : ''}`}
      >
        {shown.map(({ row, value }, i) => (
          <li
            key={row.key ?? 'none'}
            className="grid grid-cols-[minmax(110px,170px)_1fr_minmax(72px,auto)] items-center gap-3"
          >
            <div className="min-w-0">
              <div className="truncate text-body font-medium text-foreground-ink">{row.label}</div>
              <div className="truncate text-caption text-foreground-muted">
                {count(row.leads)} {row.leads === 1 ? 'lead' : 'leads'} ·{' '}
                {row.spend > 0 ? `${inr(row.spend)} spent` : 'no spend'}
              </div>
            </div>
            <div className="h-[16px] rounded-full bg-canvas">
              <div
                role="img"
                aria-label={`${row.label}: ${format(value)}`}
                title={`${row.label}: ${format(value)}`}
                className="h-full rounded-full bg-brand"
                style={{ width: `${Math.max(2, (value / max) * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-end gap-2 text-right text-subheading">
              {i === 0 && shown.length > 1 && <Badge tone="success">Best</Badge>}
              {format(value)}
            </div>
          </li>
        ))}
      </ul>
      {left.length > 0 && (
        <p className="mt-3 text-caption text-foreground-muted">
          Nothing to show here for: {left.join(', ')}.
        </p>
      )}
      {withoutChannel > 0 && (
        <p className="mt-3 text-caption text-foreground-muted">
          Not compared here: {count(withoutChannel)} {withoutChannel === 1 ? 'lead' : 'leads'} with
          no channel recorded.
        </p>
      )}
    </div>
  )
}
