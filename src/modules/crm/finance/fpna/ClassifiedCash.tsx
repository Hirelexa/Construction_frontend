import { useState } from 'react'
import { Badge, DataTable, FormField } from '@shared/components'
import { fpna, fromPaise, toPaise, type rc4_3, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { differenceText, humanKey } from './forecastHistoryModel'
import { valueText } from './humanize'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'

type Row = rc4_3_2.Rc432ClassifiedCash
const VIEWS: { id: string; label: string; classification?: string; internal: boolean }[] = [
  { id: 'external', label: 'External transactions (consolidated view)', internal: false },
  { id: 'all', label: 'All transactions, including internal transfers', internal: true },
  {
    id: 'internal',
    label: 'Internal transfers only (audit)',
    classification: 'internal_transfer',
    internal: true,
  },
  { id: 'financing', label: 'Financing', classification: 'financing', internal: false },
]
/**
 * Cash-flow classification by direction (RC4 final, F11): customer receipts and other external cash are operating; a loan draw
 * is financing in and never revenue; interest and repayments are financing out.
 */
const classText = (r: Pick<Row, 'classification' | 'direction'>): string => {
  switch (r.classification) {
    case 'external':
      return r.direction === 'in' ? 'Operating in (customer receipts)' : 'Operating out'
    case 'financing':
      return r.direction === 'in'
        ? 'Financing in (loan draw, not revenue)'
        : 'Financing out (interest, repayment)'
    case 'internal_transfer':
      return 'Internal transfer'
    default:
      return 'Not classified'
  }
}

/**
 * The cash register by classification (RC4.3.2). Both legs of an internal transfer stay in every project register and in the
 * audit view; an eligible matched pair is excluded from consolidated external totals, and each row says which applies. Quick
 * filters narrow the internal transfers to those not yet matched or already reversed.
 */
export default function ClassifiedCash({ direction }: { direction: 'in' | 'out' }) {
  const { projectId, range, scope } = useFpna()
  const [view, setView] = useState('external')
  const [narrow, setNarrow] = useState('')
  const v = VIEWS.find((x) => x.id === view) ?? VIEWS[0]
  const q = useRc2Query(
    `fpna-classified:${projectId}:${scope}:${direction}:${view}:${range.start}`,
    () =>
      fpna.classified.list(projectId, {
        start: range.start,
        end: range.end,
        scope,
        direction,
        ...(v.classification ? { classification: v.classification } : {}),
        include_internal: v.internal,
        limit: 100,
      }),
  )
  const keep = (r: Row) =>
    narrow === 'unmatched'
      ? r.classification === 'internal_transfer' && r.stage !== 'cleared' && r.stage !== 'reversed'
      : narrow === 'reversed'
        ? r.stage === 'reversed'
        : true
  return (
    <>
      <Panel title="By classification">
        <p className="mb-3 text-caption text-foreground-muted">
          Customer receipts are operating cash. A loan draw is financing in and is never revenue;
          interest and repayments are financing out.
        </p>
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <FormField label="Transactions">
            <NamedSelect
              options={VIEWS.map((x) => ({ id: x.id, label: x.label }))}
              value={view}
              onChange={setView}
            />
          </FormField>
          <FormField label="Narrow to">
            <NamedSelect
              options={[
                { id: '', label: 'Everything in this view' },
                { id: 'unmatched', label: 'Unmatched transfers' },
                { id: 'reversed', label: 'Reversed' },
              ]}
              value={narrow}
              onChange={setNarrow}
            />
          </FormField>
        </div>
        <Rc432Boundary
          query={q}
          what="The classified register"
          operations={['rc432ListClassifiedCash']}
          isEmpty={(d) => d.items.filter(keep).length === 0}
          emptyTitle="Nothing in this view"
        >
          {(d) => (
            <DataTable
              embedded
              rowKey={(r) => r.id}
              rows={d.items.filter(keep)}
              columns={[
                { id: 'r', header: 'Reference', render: (r: Row) => r.reference },
                { id: 'c', header: 'Classification', render: (r: Row) => classText(r) },
                {
                  id: 't',
                  header: 'Transfer reference',
                  render: (r: Row) => r.transfer_reference ?? '—',
                },
                { id: 'g', header: 'Stage', render: (r: Row) => r.stage },
                { id: 'a', header: 'Amount', render: (r: Row) => <Money value={r.amount} /> },
                { id: 'm', header: 'Remaining', render: (r: Row) => <Money value={r.remaining} /> },
                { id: 'd', header: 'Due', render: (r: Row) => r.due_on ?? '—' },
                {
                  id: 'x',
                  header: 'Consolidated reports',
                  render: (r: Row) =>
                    r.excluded_from_consolidated ? (
                      <Badge tone="info">Excluded (matched internal transfer)</Badge>
                    ) : (
                      <Badge tone="neutral">Included</Badge>
                    ),
                },
              ]}
            />
          )}
        </Rc432Boundary>
      </Panel>
      <FinancingComparison />
    </>
  )
}

type Version = rc4_3.Rc43Version
const financed = (v: Version): boolean | null => {
  const x = v.assumptions?.include_financing
  return typeof x === 'boolean' ? x : null
}
const versionText = (v: Version): string => {
  const f = financed(v)
  return `${v.forecast_id.slice(0, 8)} · as of ${v.as_of} · ${new Date(v.calculated_at).toLocaleString('en-IN')}${
    f === true
      ? ' · with new financing'
      : f === false
        ? ' · without new financing'
        : ' · Financing basis unavailable'
  }`
}

/**
 * F14: the same plan with and without new financing, as two planning forecast snapshots compared by the server. The newest
 * snapshot of each kind is offered first; the figures and differences are the server's.
 */
function FinancingComparison() {
  const { projectId, can } = useFpna()
  const versions = useRc2Query(
    `fpna-fin-versions:${projectId}`,
    () => fpna.versions.list(projectId, { kind: 'planning', limit: 50 }),
    can('fpna_forecast:view'),
  )
  const items = [...(versions.data?.items ?? [])].sort((a, b) =>
    b.calculated_at.localeCompare(a.calculated_at),
  )
  const [picked, setPicked] = useState<{ with: string; without: string }>({ with: '', without: '' })
  const withId = picked.with || items.find((v) => financed(v) === true)?.forecast_id || ''
  const withoutId = picked.without || items.find((v) => financed(v) === false)?.forecast_id || ''
  const ready = Boolean(withId && withoutId && withId !== withoutId)
  const cmp = useRc2Query(
    `fpna-fin-compare:${projectId}:${withoutId}:${withId}`,
    () => fpna.versions.compare(projectId, withoutId, withId),
    ready,
  )
  if (!can('fpna_forecast:view')) return null
  // Each side offers the snapshots recorded with that basis (include_financing), then those whose basis was not recorded (older
  // snapshots), which may be chosen by hand but are never labelled as with or without financing. A snapshot recorded with the
  // other basis is not offered.
  const optionsFor = (want: boolean) =>
    [
      ...items.filter((v) => financed(v) === want),
      ...items.filter((v) => financed(v) === null),
    ].map((v) => ({ id: v.forecast_id, label: versionText(v) }))
  const unknown = [withId, withoutId].some(
    (id) => {
      const v = items.find((x) => x.forecast_id === id)
      return v !== undefined && financed(v) === null
    },
  )
  return (
    <Panel title="With and without new financing">
      <p className="mb-3 text-caption text-foreground-muted">
        Two planning forecast snapshots of the same plan, one including new borrowing and one
        without. The server compares them; the difference is the financing.
      </p>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <FormField label="Without new financing">
          <NamedSelect
            options={optionsFor(false)}
            placeholder="Choose a snapshot"
            value={withoutId}
            onChange={(v) => setPicked((p) => ({ ...p, without: v }))}
          />
        </FormField>
        <FormField label="With new financing">
          <NamedSelect
            options={optionsFor(true)}
            placeholder="Choose a snapshot"
            value={withId}
            onChange={(v) => setPicked((p) => ({ ...p, with: v }))}
          />
        </FormField>
      </div>
      {unknown && (
        <p role="note" className="mb-3 rounded-control bg-warning-soft px-3 py-2 text-caption">
          Financing basis unavailable for a chosen snapshot: it was made before the basis was
          recorded. The comparison below uses your choice; the server does not confirm which
          snapshot includes new financing.
        </p>
      )}
      {ready ? (
        <QueryBoundary query={cmp} what="The comparison" operations={['rc43CompareForecasts']}>
          {(c) =>
            c.identical ? (
              <p className="text-body">The two snapshots give the same figures.</p>
            ) : (
              <DataTable
                embedded
                rowKey={(d) => d.key}
                rows={c.differences}
                emptyMessage="No difference was returned."
                columns={[
                  { id: 'k', header: 'Figure', render: (d) => humanKey(d.key) },
                  { id: 'l', header: 'Without financing', render: (d) => valueText(d.left) },
                  { id: 'r', header: 'With financing', render: (d) => valueText(d.right) },
                  {
                    id: 'x',
                    header: 'Difference',
                    render: (d) => differenceText(d.left, d.right, toPaise, fromPaise),
                  },
                ]}
              />
            )
          }
        </QueryBoundary>
      ) : (
        <p className="text-caption text-foreground-muted">
          Choose two different planning snapshots to compare.
        </p>
      )}
    </Panel>
  )
}
