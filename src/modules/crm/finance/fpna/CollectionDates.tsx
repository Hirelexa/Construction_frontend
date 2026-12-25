import { useState } from 'react'
import { Badge, DataTable, FormField, Input } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import Rc432Boundary from './Rc432Boundary'
import { Money, Panel } from './ui'

type Row = rc4_3_2.Rc432Collection
const KIND: Record<Row['kind'], string> = {
  demand: 'Contractual demand',
  plan_projection: 'Plan projection (not yet demanded)',
  receipt: 'Customer receipt',
}
const STATUS: Record<
  Row['status'],
  { tone: 'danger' | 'warning' | 'success' | 'neutral'; text: string }
> = {
  open: { tone: 'neutral', text: 'Open' },
  overdue: { tone: 'danger', text: 'Overdue customer debt' },
  behind_plan: { tone: 'warning', text: 'Behind plan (not customer debt)' },
  cleared: { tone: 'success', text: 'Cleared' },
}

/** Where the original planned date came from. */
const BASIS: Record<Row['planned_on_basis'], string> = {
  plan: 'Basis: the sales plan',
  contract: 'Basis: the contract (no plan date)',
  unavailable: 'Basis: not recorded',
}

/**
 * Collections with their five dates: original planned (with its basis), contractual due, revised expected, received on and
 * bank cleared on. Collections with their original dates (RC4.3.2). The original planned date is shown as the plan set it and is never overwritten;
 * a revised expected date is shown beside it, with its history. A raised demand past its due date is overdue customer debt; a plan
 * projection past its date that nobody has demanded yet is only behind plan.
 */
export default function CollectionDates() {
  const { projectId, scope, today } = useFpna()
  const [status, setStatus] = useState('')
  const [asOf, setAsOf] = useState(today)
  const [open, setOpen] = useState<string | null>(null)
  const q = useRc2Query(`fpna-collections:${projectId}:${scope}:${asOf}:${status}`, () =>
    fpna.collections.list(projectId, {
      as_of: asOf,
      scope,
      ...(status ? { status } : {}),
      limit: 100,
    }),
  )
  return (
    <Panel title="Collections by original date">
      <p className="mb-3 text-caption text-foreground-muted">
        The original planned date stays as planned. The expected date is where a rolling forecast
        now expects the money (the later of the planned date and the as-of day, plus any scenario
        delay). Overdue applies only to a demand already raised; a projection past its date is
        behind plan. Received on is when the customer paid; bank cleared on is when the bank
        confirmed it.
      </p>
      <div className="mb-3 grid gap-3 sm:grid-cols-3">
        <FormField label="As of">
          <Input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
        </FormField>
        <FormField label="Show">
          <NamedSelect
            options={[
              { id: '', label: 'All' },
              { id: 'overdue', label: 'Overdue customer debt' },
              { id: 'behind_plan', label: 'Behind plan' },
              { id: 'open', label: 'Open' },
              { id: 'cleared', label: 'Cleared' },
            ]}
            value={status}
            onChange={setStatus}
          />
        </FormField>
      </div>
      <Rc432Boundary
        query={q}
        what="Collections by original date"
        operations={['rc432ListCollections']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No collection in this view"
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'r', header: 'Reference', render: (r: Row) => r.reference },
              { id: 'k', header: 'Type', render: (r: Row) => KIND[r.kind] },
              {
                id: 'p',
                header: 'Original planned date',
                render: (r: Row) =>
                  r.planned_on ? (
                    <span>
                      {r.planned_on}
                      <span className="block text-caption text-foreground-muted">
                        {BASIS[r.planned_on_basis]}
                      </span>
                    </span>
                  ) : (
                    'Not available'
                  ),
              },
              {
                id: 'c',
                header: 'Contractual due date',
                render: (r: Row) => r.contractual_due_on ?? '—',
              },
              {
                id: 'e',
                header: 'Revised expected date',
                render: (r: Row) => (
                  <span>
                    {r.expected_on ?? '—'}
                    {r.revisions.length > 0 && (
                      <button
                        className="ml-1 text-caption text-brand hover:underline"
                        onClick={() => setOpen(open === r.id ? null : r.id)}
                        aria-expanded={open === r.id}
                      >
                        Revised {r.revisions.length}×
                      </button>
                    )}
                    {open === r.id && (
                      <ul className="mt-1 text-caption text-foreground-muted">
                        {r.revisions.map((v) => (
                          <li key={v.at}>
                            {new Date(v.at).toLocaleDateString('en-IN')}: expected {v.expected_on} —{' '}
                            {v.reason}
                          </li>
                        ))}
                      </ul>
                    )}
                  </span>
                ),
              },
              {
                id: 'rc',
                header: 'Received on',
                render: (r: Row) => r.actual_received_on ?? '—',
              },
              {
                id: 'bc',
                header: 'Bank cleared on',
                render: (r: Row) => r.bank_cleared_on ?? '—',
              },
              {
                id: 'o',
                header: 'Days overdue',
                render: (r: Row) => (r.kind === 'demand' ? r.overdue_days : '—'),
              },
              {
                id: 'b',
                header: 'Days behind plan',
                render: (r: Row) => (r.kind === 'plan_projection' ? r.behind_plan_days : '—'),
              },
              {
                id: 's',
                header: 'Status',
                render: (r: Row) => (
                  <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].text}</Badge>
                ),
              },
              { id: 'a', header: 'Amount', render: (r: Row) => <Money value={r.amount} /> },
              { id: 'm', header: 'Remaining', render: (r: Row) => <Money value={r.remaining} /> },
            ]}
          />
        )}
      </Rc432Boundary>
    </Panel>
  )
}
