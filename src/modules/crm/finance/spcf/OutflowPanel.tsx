import { useRef, useState } from 'react'
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  Input,
  StatTile,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, isStaleVersion, outflows, rc3_1 } from '@shared/api/planning'
import { QueryBoundary, displayMoney, usePlanningCan, useRc2Query } from '@shared/planning'

const label = (s: string) => s.replaceAll('_', ' ')
const CATS = [
  'actual',
  'scheduled',
  'approved',
  'certified',
  'committed',
  'overdue',
  'planned',
] as const

/**
 * Outflows the forecast reads from the ERP, by stage and source, and which feeds are missing. Each
 * rupee is counted once, at the furthest stage it reached. A missing feed makes the forecast
 * incomplete; it is never read as zero.
 */
export default function OutflowPanel({
  projectId,
  forecastId,
}: {
  projectId: string
  forecastId: string
}) {
  const q = useRc2Query(`outflows:${projectId}:${forecastId}`, () =>
    outflows.summary(projectId, forecastId),
  )
  return (
    <section aria-labelledby="out-h" className="flex flex-col gap-3">
      <h2 id="out-h" className="text-subheading">
        Outflows from the ERP
      </h2>
      <QueryBoundary query={q} what="Outflows" operations={['getOutflowSummary']}>
        {(d) => (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={d.completeness === 'complete' ? 'success' : 'warning'}>
                {d.completeness}
              </Badge>
              <Badge tone={d.measures.reconciles ? 'success' : 'danger'}>
                {d.measures.reconciles
                  ? 'Opening + inflow − outflow = closing'
                  : 'Does not reconcile'}
              </Badge>
              {d.shortage.first_breach && (
                <Badge tone="danger">Shortage from {d.shortage.first_breach}</Badge>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatTile
                label="Actual outflow"
                value={displayMoney(d.measures.actual_out)}
                note="Cleared cash"
              />
              <StatTile
                label="Committed"
                value={displayMoney(d.measures.committed_out)}
                note="Certified, approved, scheduled, overdue"
              />
              <StatTile
                label="Projected"
                value={displayMoney(d.measures.projected_out)}
                note="Estimates, not commitments"
              />
              <StatTile
                label="Not yet dated"
                value={displayMoney(d.measures.unscheduled_out)}
                note="Outside every period"
              />
            </div>
            <Card padded={false}>
              <DataTable
                embedded
                rowKey={(s) => `${s.source_type}:${s.stage}`}
                rows={d.sources}
                emptyMessage="No outflows are read from the ERP for this forecast."
                columns={[
                  { id: 's', header: 'Source', render: (s) => label(s.source_type) },
                  { id: 'st', header: 'Stage', render: (s) => label(s.stage) },
                  ...CATS.map((c) => ({
                    id: c,
                    header: c,
                    render: (s: rc3_1.OutflowSource) => displayMoney(s.in_range[c]),
                  })),
                  { id: 'u', header: 'Undated', render: (s) => displayMoney(s.unscheduled) },
                ]}
              />
            </Card>
            {d.feeds.filter((f) => f.status !== 'current').length > 0 && (
              <Card>
                <h3 className="text-label font-medium">Feeds that are not complete</h3>
                <ul className="mt-1 flex flex-col gap-1 text-body">
                  {d.feeds
                    .filter((f) => f.status !== 'current')
                    .map((f) => (
                      <li key={f.source}>
                        <Badge tone={f.status === 'missing' ? 'danger' : 'warning'}>
                          {f.status}
                        </Badge>{' '}
                        {label(f.source)}
                        {f.reason ? ` — ${f.reason}` : ''}
                      </li>
                    ))}
                </ul>
              </Card>
            )}
          </>
        )}
      </QueryBoundary>
      <SettingsCard projectId={projectId} />
    </section>
  )
}

function SettingsCard({ projectId }: { projectId: string }) {
  const toast = useToast()
  const can = usePlanningCan(projectId)
  const keys = useRef(new IntentKeys())
  const q = useRc2Query(`forecast-settings:${projectId}`, () => outflows.settings(projectId))
  const [days, setDays] = useState<string | null>(null)
  const [pct, setPct] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  return (
    <QueryBoundary query={q} what="Forecast settings" operations={['getForecastSettings']}>
      {(s) => {
        const d =
          days ?? (s.contractor_payment_days === null ? '' : String(s.contractor_payment_days))
        const p = pct ?? s.restricted_cash_percent
        const problems = [
          d !== '' && !/^\d{1,3}$/.test(d) && 'Payment days is a whole number up to 999.',
          !/^(100(\.0+)?|\d{1,2}(\.\d{1,2})?)$/.test(p) &&
            'Restricted cash is a percentage from 0 to 100.',
        ].filter(Boolean) as string[]
        const body: rc3_1.ForecastSettingsPatch = {
          expected_version: s.version,
          restricted_cash_percent: p,
          ...(d === ''
            ? { clear_contractor_payment_days: true }
            : { contractor_payment_days: Number(d) }),
        }
        const save = async () => {
          setError(null)
          try {
            await outflows.updateSettings(projectId, keys.current.keyFor('settings', body), body)
            keys.current.settle('settings')
            toast('Forecast settings saved. Recalculate to apply them.')
            setDays(null)
            setPct(null)
            q.reload()
          } catch (e) {
            setError(
              isStaleVersion(e)
                ? 'Someone else changed these settings. Reload and try again.'
                : errorMessage(e),
            )
          }
        }
        return (
          <Card>
            <h3 className="text-label font-medium">Forecast settings</h3>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <FormField label="Contractor payment days (blank = unpaid bills stay undated)">
                <Input
                  inputMode="numeric"
                  value={d}
                  disabled={!can('forecast:edit')}
                  onChange={(e) => setDays(e.target.value.trim())}
                />
              </FormField>
              <FormField label="Restricted cash (%)">
                <Input
                  inputMode="decimal"
                  value={p}
                  disabled={!can('forecast:edit')}
                  onChange={(e) => setPct(e.target.value.trim())}
                />
              </FormField>
              <div className="flex items-end">
                <Button
                  variant="primary"
                  disabled={
                    !can('forecast:edit') || problems.length > 0 || (days === null && pct === null)
                  }
                  onClick={save}
                >
                  Save settings
                </Button>
              </div>
            </div>
            {problems[0] && <p className="mt-2 text-caption text-danger">{problems[0]}</p>}
            {error && (
              <p role="alert" className="mt-2 text-danger">
                {error}
              </p>
            )}
          </Card>
        )
      }}
    </QueryBoundary>
  )
}
