import { useState } from 'react'
import { Badge, Card, DataTable, FormField, Input, PageHeader, StatTile } from '@shared/components'
import { cashReconciliation } from '@shared/api/planning'
import { localIso, tomorrowIso } from '@shared/utils/format'
import {
  PickerField,
  ProjectBoundary,
  QueryBoundary,
  bankAccountOptions,
  displayMoney,
  useRc2Query,
  useSpcfProject,
} from '@shared/planning'

const daysAgo = (n: number) => localIso(new Date(Date.now() - n * 86_400_000))

/**
 * Why the legacy cash-flow report and the forecast's actual cash differ. The legacy report counts
 * every recorded receipt as cash; the forecast counts only cleared ones. Each difference is listed
 * with which of the two counts it, so nothing is left as an unexplained figure.
 */
export default function CashReconciliationPage() {
  const project = useSpcfProject()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Cash reconciliation"
        subtitle="Recorded receipts against cleared cash: what each report counts, and what is left unexplained."
      />
      <ProjectBoundary project={project}>{(id) => <Body projectId={id} />}</ProjectBoundary>
    </div>
  )
}

function Body({ projectId }: { projectId: string }) {
  const [from, setFrom] = useState(daysAgo(90))
  const [to, setTo] = useState(tomorrowIso())
  const [account, setAccount] = useState('')
  const valid = Boolean(from && to && to > from)
  const q = useRc2Query(
    `cash-rec:${projectId}:${from}:${to}:${account}`,
    () =>
      cashReconciliation(projectId, {
        date_from: from,
        date_to: to,
        ...(account ? { opening_source_id: account } : {}),
      }),
    valid,
  )
  return (
    <>
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField label="From (inclusive)">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </FormField>
          <FormField label="To (exclusive)">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </FormField>
          <PickerField
            label="Opening bank account"
            value={account}
            onChange={setAccount}
            load={bankAccountOptions(projectId)}
            placeholder="Optional"
          />
        </div>
        {!valid && (
          <p role="alert" className="mt-2 text-caption text-danger">
            The end date must be after the start date.
          </p>
        )}
      </Card>
      {valid && (
        <QueryBoundary query={q} what="Cash reconciliation" operations={['cashReconciliation']}>
          {(d) => (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <StatTile
                  label="Legacy cash inflow"
                  value={displayMoney(d.legacy_cash_inflow, d.currency)}
                  note="Every recorded receipt"
                />
                <StatTile
                  label="Forecast actual inflow"
                  value={displayMoney(d.forecast_actual_inflow, d.currency)}
                  note="Cleared receipts only"
                />
                <StatTile label="Difference" value={displayMoney(d.difference, d.currency)} />
                <StatTile
                  label="Unexplained"
                  value={displayMoney(d.unexplained, d.currency)}
                  note={d.unexplained === '0.00' ? 'Fully explained' : 'Needs review'}
                />
              </div>
              <Card padded={false}>
                <h3 className="px-4 pt-3 text-label font-medium">What explains the difference</h3>
                <DataTable
                  embedded
                  rowKey={(e) => e.key}
                  rows={d.explained}
                  emptyMessage="Nothing to explain: the two reports agree."
                  columns={[
                    { id: 'l', header: 'Item', render: (e) => e.label },
                    {
                      id: 'a',
                      header: 'Amount',
                      render: (e) => displayMoney(e.amount, d.currency),
                    },
                    {
                      id: 'leg',
                      header: 'Legacy report',
                      render: (e) => (
                        <Badge tone={e.counted_by_legacy ? 'info' : 'neutral'}>
                          {e.counted_by_legacy ? 'Counts it' : 'Does not'}
                        </Badge>
                      ),
                    },
                    {
                      id: 'fc',
                      header: 'Forecast',
                      render: (e) => (
                        <Badge tone={e.counted_by_forecast ? 'info' : 'neutral'}>
                          {e.counted_by_forecast ? 'Counts it' : 'Does not'}
                        </Badge>
                      ),
                    },
                  ]}
                />
              </Card>
              <Card padded={false}>
                <h3 className="px-4 pt-3 text-label font-medium">Measures</h3>
                <DataTable
                  embedded
                  rowKey={(m) => m.key}
                  rows={d.measures}
                  columns={[
                    { id: 'l', header: 'Measure', render: (m) => m.label },
                    {
                      id: 'a',
                      header: 'Amount',
                      render: (m) => displayMoney(m.amount, d.currency),
                    },
                    { id: 'n', header: 'Note', render: (m) => m.note ?? '—' },
                  ]}
                />
              </Card>
              {d.issues.map((i, n) => (
                <p
                  key={n}
                  role="status"
                  className="rounded-control bg-warning-soft px-3 py-2 text-caption"
                >
                  {i.message}
                </p>
              ))}
            </>
          )}
        </QueryBoundary>
      )}
    </>
  )
}
