import { Card, DataTable } from '@shared/components'
import { fpna } from '@shared/api/planning'
import { QueryBoundary, monthLabel } from '@shared/planning'
import { prose } from '../humanize'
import { useFpna } from '../fpnaState'
import ExceptionPanel from '../ExceptionPanel'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money, Panel, SourceList } from '../ui'

/** S16 Budget reconciliation: expected against observed by month, the records behind each, and the exceptions that remain open. */
export default function BudgetRecon() {
  const { projectId, range } = useFpna()
  const list = usePagedList(`fpna-checks:${projectId}:budget:${range.start}`, (cursor) =>
    fpna.checks(projectId, {
      start: range.start,
      end: range.end,
      kind: 'budget',
      limit: 50,
      cursor,
    }),
  )
  return (
    <div className="flex flex-col gap-4">
      <QueryBoundary
        query={list.query}
        what="Reconciliation"
        operations={['rc4ListChecks']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No reconciliation checks for this fiscal year"
      >
        {() => (
          <Card padded={false}>
            <DataTable
              rowKey={(c) => c.month}
              rows={list.items}
              columns={[
                { id: 'm', header: 'Month', render: (c) => monthLabel(c.month) },
                { id: 'e', header: 'Expected', render: (c) => <Money value={c.expected} /> },
                { id: 'o', header: 'Observed', render: (c) => <Money value={c.observed} /> },
                { id: 'v', header: 'Variance', render: (c) => <Money value={c.variance} strong /> },
                { id: 'x', header: 'Open exceptions', render: (c) => c.exception_count },
                { id: 'n', header: 'Explanation', render: (c) => prose(c.explanation) },
                { id: 's', header: 'Records', render: (c) => <SourceList sources={c.sources} /> },
              ]}
            />
            <LoadMore list={list} />
          </Card>
        )}
      </QueryBoundary>
      <Panel title="Exceptions">
        <ExceptionPanel kind="budget" start={range.start} end={range.end} />
      </Panel>
    </div>
  )
}
