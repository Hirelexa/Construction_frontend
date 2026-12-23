import { useEffect, useState } from 'react'
import { newestForecasts } from '../newestForecasts'
import { fpna } from '@shared/api/planning'
import { QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { ForecastView } from '../ForecastView'
import RunPanel from '../RunPanel'
import { useForecastRun } from '../useForecastRun'
import ExceptionPanel from '../ExceptionPanel'
import { Panel } from '../ui'

/**
 * S17 Rolling cash flow. On return it shows the latest successful run (labelled with when it was
 * generated), not an empty page; a new run is a job that finishes only when a worker processes it.
 */
export default function Forecast() {
  const { projectId, scope, range } = useFpna()
  const [fresh, setFresh] = useState('')
  const run = useForecastRun(projectId)
  const latest = useRc2Query(`fpna-forecast-latest:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 1),
  )
  const reloadLatest = latest.reload
  // Coming back to the tab reads the list again, so a forecast calculated meanwhile (by this person
  // elsewhere, or by the server) is noticed.
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && reloadLatest()
    document.addEventListener('visibilitychange', again)
    window.addEventListener('focus', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
      window.removeEventListener('focus', again)
    }
  }, [reloadLatest])
  const newest = latest.data?.items[0]?.id ?? ''
  const shownId = fresh || newest
  const one = useRc2Query(
    `fpna-forecast:${projectId}:${shownId}`,
    () => fpna.forecasts.get(projectId, shownId),
    Boolean(shownId),
  )
  return (
    <div className="flex flex-col gap-4">
      <RunPanel
        run={run}
        onDone={(id) => {
          setFresh(id)
          latest.reload()
        }}
      />
      {fresh && newest && newest !== fresh && (
        <p role="status" className="rounded-control bg-pale px-3 py-2 text-body">
          A newer forecast has been calculated.{' '}
          <button className="text-brand hover:underline" onClick={() => setFresh('')}>
            Show it
          </button>
        </p>
      )}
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
          {(f) => <ForecastView forecast={f} runs={[run.state]} />}
        </QueryBoundary>
      )}
      <Panel title="Forecast exceptions">
        <ExceptionPanel kind="forecast" start={range.start} end={range.end} />
      </Panel>
    </div>
  )
}
