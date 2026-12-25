import { Badge, Card, DataTable } from '@shared/components'
import { forecasts, fromPaise, toPaise, type rc4_2 } from '@shared/api/planning'
import { variancePercent } from './varianceModel'
import { QueryBoundary, displayMoney, monthLabel, useRc2Query } from '@shared/planning'

/**
 * The collections this forecast expected, month by month, beside the customer payments really recorded since its
 * date (the backend's forecast comparison). A historical forecast is compared with everything since its cutoff; a
 * rolling one only with months that are over. The forecast itself is never changed by this.
 */
export function ForecastVsActual({
  projectId,
  forecastId,
}: {
  projectId: string
  forecastId: string
}) {
  const q = useRc2Query(`forecast-vs-actual:${projectId}:${forecastId}`, () =>
    forecasts.compare(projectId, forecastId),
  )
  return (
    <Card padded={false}>
      <div className="px-4 pt-3">
        <h3 className="text-label font-medium">Forecast against actual collections</h3>
        <p className="text-caption text-foreground-muted">
          What was expected, and what customers really paid, month by month. The forecast does not
          change when payments arrive.
        </p>
      </div>
      <QueryBoundary query={q} what="The comparison" operations={['rc42CompareForecast']}>
        {(c: rc4_2.Rc42Comparison) => (
          <>
            <p className="px-4 pt-2 text-caption">
              <Badge tone={c.kind === 'historical' ? 'warning' : 'neutral'}>
                {c.kind === 'historical' ? 'Historical' : 'Rolling'}: as of {c.as_of}
              </Badge>{' '}
              {c.note}
            </p>
            <DataTable
              embedded
              rowKey={(m) => m.month}
              rows={c.months}
              columns={[
                { id: 'm', header: 'Month', render: (m) => monthLabel(`${m.month}-01`) },
                { id: 'f', header: 'Forecast', render: (m) => displayMoney(m.forecast) },
                { id: 'a', header: 'Actual', render: (m) => displayMoney(m.actual) },
                { id: 'd', header: 'Difference', render: (m) => displayMoney(m.difference) },
                {
                  id: 'p',
                  header: 'Difference %',
                  render: (m) => variancePercent(m.forecast, m.difference) ?? '—',
                },
              ]}
            />
            <p className="px-4 py-2 text-caption text-foreground-muted">
              Total forecast{' '}
              {displayMoney(fromPaise(c.months.reduce((a, m) => a + toPaise(m.forecast), 0n)))} ·
              actual {displayMoney(fromPaise(c.months.reduce((a, m) => a + toPaise(m.actual), 0n)))}
              . Each payment behind an actual figure is on Customer payments.
            </p>
          </>
        )}
      </QueryBoundary>
    </Card>
  )
}
