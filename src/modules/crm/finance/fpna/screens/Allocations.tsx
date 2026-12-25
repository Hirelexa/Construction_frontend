import { Link } from 'react-router-dom'
import { Badge, Card, DataTable, StatTile } from '@shared/components'
import { fpna, fromPaise, toPaise, type rc4 } from '@shared/api/planning'
import { QueryBoundary, displayMoney } from '@shared/planning'
import { useFpna } from '../fpnaState'
import { useLabels } from '../lookupApi'
import { usePagedList } from '../usePagedList'
import { LoadMore, Money } from '../ui'
import { DeptLimitNote } from './planParts'
import { route } from '../screens'

const pct = (part: string, whole: bigint): string => {
  if (whole <= 0n) return '—'
  const tenths = (toPaise(part) * 1000n) / whole
  return `${tenths / 10n}.${tenths % 10n}%`
}

/**
 * S03 (by department) and S04 (by project). Both are views of the same budget lines: a rupee is
 * counted in one line, never once per view. The organization view needs its own grant, which the server checks: without it
 * this screen shows the access message instead of a partial total.
 */
export default function Allocations({ group }: { group: 'department' | 'project' }) {
  const { projectId, fiscalStart, scope } = useFpna()
  const labels = useLabels()
  const list = usePagedList(`fpna-alloc:${projectId}:${group}:${scope}:${fiscalStart}`, (cursor) =>
    fpna.allocations(projectId, { scope, fiscal_start: fiscalStart, group, limit: 50, cursor }),
  )
  return (
    <>
      <DeptLimitNote className="mb-4" />
      <QueryBoundary
        query={list.query}
        what="Allocations"
        operations={['rc4ListAllocations']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="Nothing is allocated for this fiscal year"
        emptyHint="Activate an annual budget to see its allocation."
      >
        {() => {
          const rows = list.items
          const totalRevised = rows.reduce((a, r) => a + toPaise(r.revised), 0n)
          const over = rows.filter((r) => r.available.startsWith('-'))
          return (
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <StatTile
                  label="Revised authority"
                  value={displayMoney(fromPaise(totalRevised))}
                  note={`${rows.length} ${group === 'department' ? 'departments' : 'projects'}${list.hasMore ? ' so far' : ''}`}
                />
                <StatTile label="Used" value={displayMoney(sumField(rows, 'used'))} />
                <StatTile label="Committed" value={displayMoney(sumField(rows, 'committed'))} />
                <StatTile label="Available" value={displayMoney(sumField(rows, 'available'))} />
              </div>
              {over.length > 0 && (
                <p
                  role="alert"
                  className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger"
                >
                  Overspent:{' '}
                  {over
                    .map((r) =>
                      group === 'department' ? labels(r.department_id) : labels(r.project_id),
                    )
                    .join(', ')}{' '}
                  {over.length === 1 ? 'is' : 'are'} past authority.
                </p>
              )}
              <Card padded={false}>
                <DataTable
                  rowKey={(r) => `${r.project_id}:${r.department_id ?? ''}`}
                  rows={rows}
                  columns={[
                    {
                      id: 'n',
                      header: group === 'department' ? 'Department' : 'Project',
                      render: (r) =>
                        group === 'department' ? (
                          <Link
                            className="text-brand hover:underline"
                            to={`${route('utilization')}?department_id=${r.department_id ?? ''}`}
                          >
                            {labels(r.department_id)}
                          </Link>
                        ) : (
                          <span>{labels(r.project_id)}</span>
                        ),
                    },
                    { id: 'b', header: 'Baseline', render: (r) => <Money value={r.baseline} /> },
                    { id: 'r', header: 'Revised', render: (r) => <Money value={r.revised} /> },
                    { id: 'u', header: 'Used', render: (r) => <Money value={r.used} /> },
                    { id: 'c', header: 'Committed', render: (r) => <Money value={r.committed} /> },
                    {
                      id: 'a',
                      header: 'Available',
                      render: (r) =>
                        r.available.startsWith('-') ? (
                          <span className="text-danger">
                            <Badge tone="danger">Overspent</Badge> <Money value={r.available} />
                          </span>
                        ) : (
                          <Money value={r.available} />
                        ),
                    },
                    { id: 's', header: 'Share', render: (r) => pct(r.revised, totalRevised) },
                  ]}
                />
                <LoadMore list={list} />
              </Card>
            </div>
          )
        }}
      </QueryBoundary>
    </>
  )
}

function sumField(rows: readonly rc4.Rc4Group[], k: 'used' | 'committed' | 'available'): string {
  return fromPaise(rows.reduce((a, r) => a + toPaise(r[k]), 0n))
}
