import { Badge, DataTable } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { monthLabel } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'

type M = rc4_3_2.Rc432ReconMonth

/** The monthly and annual reconciliation of one budget: original, adjustments, revised, consumed, committed and available. */
export default function AnnualReconciliation({ planId }: { planId: string }) {
  const { projectId } = useFpna()
  const q = useRc2Query(`fpna-annual-recon:${projectId}:${planId}`, () =>
    fpna.reconciliation.get(projectId, planId),
  )
  return (
    <Panel title="Monthly and annual reconciliation">
      <Rc432Boundary
        query={q}
        what="The reconciliation"
        operations={['rc432GetAnnualReconciliation']}
      >
        {(r) => (
          <div className="flex flex-col gap-3">
            <p className="text-body">
              Original <Money value={r.original_total} /> · adjustments{' '}
              <Money value={r.adjustments_net} /> · revised <Money value={r.revised_total} /> ·{' '}
              <Badge tone={r.annual_unchanged ? 'success' : 'warning'}>
                {r.annual_unchanged ? 'Annual authority unchanged' : 'Annual authority changed'}
              </Badge>
              {r.external_change != null && (
                <>
                  {' '}
                  · change from outside <Money value={r.external_change} />
                </>
              )}
              {r.pool_balance != null && (
                <>
                  {' '}
                  · central pool <Money value={r.pool_balance} />
                </>
              )}
            </p>
            {r.differences.length > 0 && (
              <ul className="list-disc pl-5 text-foreground-muted">
                {r.differences.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            <DataTable
              embedded
              rowKey={(m) => m.month}
              rows={r.months}
              columns={[
                { id: 'm', header: 'Month', render: (m: M) => monthLabel(m.month) },
                { id: 'o', header: 'Original', render: (m: M) => <Money value={m.original} /> },
                {
                  id: 'p',
                  header: 'Pending adjustments',
                  render: (m: M) => <Money value={m.pending_adjustments} />,
                },
                {
                  id: 'r',
                  header: 'Revised',
                  render: (m: M) => <Money value={m.revised} strong />,
                },
                { id: 'c', header: 'Consumed', render: (m: M) => <Money value={m.consumed} /> },
                { id: 'k', header: 'Committed', render: (m: M) => <Money value={m.committed} /> },
                { id: 'a', header: 'Available', render: (m: M) => <Money value={m.available} /> },
              ]}
            />
          </div>
        )}
      </Rc432Boundary>
    </Panel>
  )
}
