import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, DataTable, FormField, Input } from '@shared/components'
import { fpna, type rc4 } from '@shared/api/planning'
import { QueryBoundary, monthLabel } from '@shared/planning'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import { useLabels } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money, SourceList } from '../ui'

/**
 * S06 Budget utilisation. Revised authority = baseline + approved movements. Consumed includes
 * eligible unpaid invoices; open commitments exclude what is already consumed; cleared cash is a
 * separate timing figure. Available = revised − consumed − open commitments, and a negative is an
 * overrun, shown in words with its month.
 */
export default function Utilization() {
  const { projectId, range, scope } = useFpna()
  const labels = useLabels()
  const [search, setSearch] = useSearchParams()
  const [open, setOpen] = useState<string | null>(null)
  const f = {
    start: search.get('start') ?? range.start,
    end: search.get('end') ?? range.end,
    department_id: search.get('department_id') ?? '',
    cost_center_id: search.get('cost_center_id') ?? '',
    category_id: search.get('category_id') ?? '',
    campaign_id: search.get('campaign_id') ?? '',
  }
  const set = (k: string, v: string) =>
    setSearch(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(k, v)
        else n.delete(k)
        return n
      },
      { replace: true },
    )
  const valid = f.start && f.end && f.end > f.start
  const list = usePagedList(
    `fpna-use:${projectId}:${scope}:${JSON.stringify(f)}`,
    (cursor) =>
      fpna.utilization(projectId, {
        start: f.start,
        end: f.end,
        scope,
        ...(f.department_id ? { department_id: f.department_id } : {}),
        ...(f.cost_center_id ? { cost_center_id: f.cost_center_id } : {}),
        ...(f.category_id ? { category_id: f.category_id } : {}),
        ...(f.campaign_id ? { campaign_id: f.campaign_id } : {}),
        limit: 50,
        cursor,
      }),
    Boolean(valid),
  )
  const key = (r: rc4.Rc4Use) => `${r.plan_id}:${r.line_key}:${r.month}`
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <FormField label="From (inclusive)">
            <Input type="date" value={f.start} onChange={(e) => set('start', e.target.value)} />
          </FormField>
          <FormField label="To (exclusive)">
            <Input type="date" value={f.end} onChange={(e) => set('end', e.target.value)} />
          </FormField>
          <LookupField
            kind="department"
            label="Department"
            value={f.department_id}
            onChange={(id) => set('department_id', id)}
          />
          <LookupField
            kind="cost_center"
            label="Cost centre"
            value={f.cost_center_id}
            onChange={(id) => set('cost_center_id', id)}
          />
          <LookupField
            kind="category"
            label="Category"
            value={f.category_id}
            onChange={(id) => set('category_id', id)}
          />
          <LookupField
            kind="campaign"
            label="Campaign"
            value={f.campaign_id}
            onChange={(id) => set('campaign_id', id)}
          />
        </div>
        {!valid && (
          <p role="alert" className="mt-2 text-caption text-danger">
            The end date must be after the start date.
          </p>
        )}
      </Card>
      {valid && (
        <QueryBoundary
          query={list.query}
          what="Utilisation"
          operations={['rc4ListUtilization']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No budget lines in this range"
          emptyHint="Activate a budget that covers these months, or widen the dates."
        >
          {() => {
            const over = list.items.filter((r) => r.available.startsWith('-'))
            return (
              <>
                {over.length > 0 && (
                  <p
                    role="alert"
                    className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
                  >
                    Overrun:{' '}
                    {over
                      .map((r) => `${labels(r.dimensions.category_id)} in ${monthLabel(r.month)}`)
                      .join('; ')}
                    . A real liability is never hidden because the budget is exceeded.
                  </p>
                )}
                <Card padded={false}>
                  <DataTable
                    rowKey={key}
                    rows={list.items}
                    columns={[
                      {
                        id: 'd',
                        header: 'Line',
                        render: (r) =>
                          `${labels(r.dimensions.department_id)} · ${labels(r.dimensions.category_id)}`,
                      },
                      { id: 'm', header: 'Month', render: (r) => monthLabel(r.month) },
                      { id: 'b', header: 'Baseline', render: (r) => <Money value={r.baseline} /> },
                      {
                        id: 'a',
                        header: 'Approved movements',
                        render: (r) => <Money value={r.adjustment} />,
                      },
                      {
                        id: 'r',
                        header: 'Revised',
                        render: (r) => <Money value={r.revised} strong />,
                      },
                      { id: 'c', header: 'Consumed', render: (r) => <Money value={r.consumed} /> },
                      {
                        id: 'u',
                        header: 'of which unpaid',
                        render: (r) => <Money value={r.unpaid_in_consumed} />,
                      },
                      {
                        id: 'o',
                        header: 'Open commitments',
                        render: (r) => <Money value={r.open_commitments} />,
                      },
                      {
                        id: 'k',
                        header: 'Cleared cash',
                        render: (r) => <Money value={r.cleared_cash} />,
                      },
                      {
                        id: 'v',
                        header: 'Available',
                        render: (r) =>
                          r.available.startsWith('-') ? (
                            <span className="text-danger">
                              <Badge tone="danger">Overrun</Badge> <Money value={r.available} />
                            </span>
                          ) : (
                            <Money value={r.available} />
                          ),
                      },
                      {
                        id: 't',
                        header: 'Transferable',
                        render: (r) => <Money value={r.transferable} />,
                      },
                      {
                        id: 's',
                        header: <span className="sr-only">Sources</span>,
                        headerLabel: 'Sources',
                        render: (r) => (
                          <Button
                            size="sm"
                            aria-expanded={open === key(r)}
                            onClick={() => setOpen(open === key(r) ? null : key(r))}
                          >
                            Sources ({r.sources.length})
                          </Button>
                        ),
                      },
                    ]}
                  />
                  <LoadMore list={list} />
                </Card>
                {open && (
                  <Card>
                    <h3 className="text-label font-medium">Records behind this line</h3>
                    <div className="mt-2">
                      <SourceList
                        sources={list.items.find((r) => key(r) === open)?.sources ?? []}
                      />
                    </div>
                  </Card>
                )}
              </>
            )
          }}
        </QueryBoundary>
      )}
    </div>
  )
}
