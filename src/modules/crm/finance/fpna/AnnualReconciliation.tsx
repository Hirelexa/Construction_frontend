import { Badge, DataTable } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { monthLabel } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'
import { querySpansOthers } from './unusedModel'
import { SpansOthersNote, useDeptView } from './screens/planParts'

type M = rc4_3_2.Rc432ReconMonth

/**
 * The monthly and annual reconciliation of one budget: original, adjustments, revised, consumed, committed and available,
 * with the annual identity as the server states it. Movements inside the budget leave its annual authority unchanged;
 * a surrender, lapse or pool release changes it from outside, and that change and the central pool balance are the
 * server's figures. Nothing is added up here. A department-limited person gets a 404 for a budget that also holds other
 * departments' lines, shown as a neutral note.
 */
export default function AnnualReconciliation({ planId }: { planId: string }) {
  const { projectId } = useFpna()
  const { limited } = useDeptView()
  const q = useRc2Query(`fpna-annual-recon:${projectId}:${planId}`, () =>
    fpna.reconciliation.get(projectId, planId),
  )
  return (
    <Panel title="Monthly and annual reconciliation">
      {querySpansOthers(q, limited) ? (
        <SpansOthersNote what="The annual reconciliation" />
      ) : (
        <Rc432Boundary
          query={q}
          what="The reconciliation"
          operations={['rc432GetAnnualReconciliation']}
        >
          {(r) => (
            <div className="flex flex-col gap-3">
              <dl
                className="grid grid-cols-1 gap-2 text-body sm:grid-cols-2 lg:grid-cols-3"
                aria-label="Annual identity"
              >
                <Fig label="Original annual authority" value={r.original_total} />
                <Fig label="Approved adjustments (net)" value={r.adjustments_net} />
                <Fig label="Revised annual authority" value={r.revised_total} strong />
                <Fig
                  label="Change from outside this budget (surrender, lapse, pool release)"
                  value={r.external_change ?? null}
                />
                <Fig label="Central pool balance" value={r.pool_balance ?? null} />
                <div className="flex flex-col gap-[2px]">
                  <dt className="text-caption text-foreground-muted">Annual identity</dt>
                  <dd>
                    <Badge tone={r.annual_unchanged ? 'success' : 'warning'}>
                      {r.annual_unchanged
                        ? 'Annual authority unchanged by movements'
                        : 'Annual authority changed'}
                    </Badge>
                  </dd>
                </div>
              </dl>
              <p className="text-caption text-foreground-muted">
                Original + approved adjustments = revised. Moving authority between months or lines
                leaves the annual figure unchanged; only a surrender, a lapse or a release from the
                central pool changes it, and the pool is authority, not cash.
              </p>
              {r.differences.length > 0 && (
                <ul className="list-disc pl-5 text-foreground-muted" aria-label="Differences">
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
                  {
                    id: 'k',
                    header: 'Open commitments',
                    render: (m: M) => <Money value={m.committed} />,
                  },
                  {
                    id: 'a',
                    header: 'Available',
                    render: (m: M) => <Money value={m.available} />,
                  },
                ]}
              />
            </div>
          )}
        </Rc432Boundary>
      )}
    </Panel>
  )
}

function Fig({ label, value, strong }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-[2px]">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd>
        <Money value={value} strong={strong} />
      </dd>
    </div>
  )
}
