import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { newestForecasts, newestOfRun } from '../newestForecasts'
import { fpna } from '@shared/api/planning'
import { QueryBoundary } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { ForecastView } from '../ForecastView'
import RunPanel from '../RunPanel'
import { useForecastRun } from '../useForecastRun'
import ExceptionPanel from '../ExceptionPanel'
import { Panel } from '../ui'

const lastRunKey = (projectId: string) => `fpna-last-run:${projectId}`
/** The forecast this person last ran in this browser tab (kept over a refresh); a per-viewer convenience only. */
const readLastRun = (projectId: string): string => {
  try {
    return window.sessionStorage.getItem(lastRunKey(projectId)) ?? ''
  } catch {
    return ''
  }
}
const writeLastRun = (projectId: string, id: string) => {
  try {
    window.sessionStorage.setItem(lastRunKey(projectId), id)
  } catch {
    /* storage unavailable: the run is simply not remembered over a refresh */
  }
}

/**
 * S17 Rolling cash flow. On return it shows the latest successful run (labelled with when it was
 * generated), not an empty page; a new run is a job that finishes only when a worker processes it.
 */
export default function Forecast() {
  const { projectId, scope, range } = useFpna()
  const [fresh, setFresh] = useState(() => readLastRun(projectId))
  const [freshFor, setFreshFor] = useState(projectId)
  if (freshFor !== projectId) {
    setFreshFor(projectId)
    setFresh(readLastRun(projectId))
  }
  const run = useForecastRun(projectId)
  // ?forecast=<id> opens exactly that saved forecast and keeps it: nothing newer replaces it.
  const [search, setSearch] = useSearchParams()
  const pinned = search.get('forecast') ?? ''
  const latest = useRc2Query(`fpna-forecast-latest:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 100),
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
  // The person's own run, so its parameters can be followed.
  const own = useRc2Query(
    `fpna-forecast:${projectId}:${fresh}`,
    () => fpna.forecasts.get(projectId, fresh),
    Boolean(fresh),
  )
  // After a run, the newest calculation with the same parameters is shown (the server refreshes it by itself when a
  // source changes); before any run, the newest calculation whoever started it.
  const shownId =
    (pinned || (own.status === 'ready' ? newestOfRun(latest.data?.items ?? [], own.data) : null)) ??
    (newest || fresh)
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
          writeLastRun(projectId, id)
          latest.reload()
        }}
      />
      {pinned && (
        <p className="rounded-control bg-pale px-3 py-2 text-body" role="status">
          You are looking at one saved forecast. Newer calculations do not replace it here.{' '}
          <button
            className="text-brand hover:underline"
            onClick={() => {
              search.delete('forecast')
              setSearch(search, { replace: true })
            }}
          >
            Follow the newest forecast instead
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
          {(f) => (
            <ForecastView
              forecast={f}
              runs={[run.state]}
              onNewer={pinned ? undefined : reloadLatest}
            />
          )}
        </QueryBoundary>
      )}
      <Panel title="Forecast exceptions">
        <ExceptionPanel kind="forecast" start={range.start} end={range.end} />
      </Panel>
    </div>
  )
}
