import { useState } from 'react'
import { Badge, DataTable, FormField } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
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
const CLASS: Record<Row['classification'], string> = {
  external: 'External',
  internal_transfer: 'Internal transfer',
  financing: 'Financing',
  unclassified: 'Not classified',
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
    <Panel title="By classification">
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
              { id: 'c', header: 'Classification', render: (r: Row) => CLASS[r.classification] },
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
  )
}
