import { useState } from 'react'
import { fpna } from '@shared/api/planning'
import { QueryBoundary, useRc2Query } from '@shared/planning'
import { useFpna } from '../fpnaState'
import { ForecastView } from '../ForecastView'
import RunPanel from '../RunPanel'
import ExceptionPanel from '../ExceptionPanel'
import { Panel } from '../ui'

/**
 * S17 Rolling cash flow. On return it shows the latest successful run (labelled with when it was
 * generated), not an empty page; a new run is a job that finishes only when a worker processes it.
 */
export default function Forecast() {
  const { projectId, scope, range } = useFpna()
  const [fresh, setFresh] = useState('')
  const latest = useRc2Query(`fpna-forecast-latest:${projectId}:${scope}`, () =>
    fpna.forecasts.list(projectId, { scope, limit: 1 }),
  )
  const shownId = fresh || latest.data?.items[0]?.id || ''
  const one = useRc2Query(
    `fpna-forecast:${projectId}:${shownId}`,
    () => fpna.forecasts.get(projectId, shownId),
    Boolean(shownId),
  )
  return (
    <div className="flex flex-col gap-4">
      <RunPanel
        onDone={(id) => {
          setFresh(id)
          latest.reload()
        }}
      />
      {!shownId ? (
        <QueryBoundary
          query={latest}
          what="Forecasts"
          operations={['rc4ListForecasts']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No forecast has been calculated yet"
          emptyHint="Choose the opening source and run one."
        >
          {() => null}
        </QueryBoundary>
      ) : (
        <QueryBoundary query={one} what="Forecast" operations={['rc4GetForecast']}>
          {(f) => <ForecastView forecast={f} />}
        </QueryBoundary>
      )}
      <Panel title="Forecast exceptions">
        <ExceptionPanel kind="forecast" start={range.start} end={range.end} />
      </Panel>
    </div>
  )
}
