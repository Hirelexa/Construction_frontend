import { useState } from 'react'
import { Button, FormField, Input } from '@shared/components'
import { moneyInput, type rc4 } from '@shared/api/planning'
import { useFpna } from './fpnaState'
import { LookupField } from './LookupField'
import type { useForecastRun } from './useForecastRun'
import { Panel } from './ui'

const PRESETS = [
  { id: 'twelve', label: '12 months, by month', months: 12, grain: 'month' as const },
  { id: 'thirteen', label: '13 weeks (previous weekly view)', months: 3, grain: 'week' as const },
  { id: 'daily', label: '30 days, by day', months: 1, grain: 'day' as const },
]

/**
 * Starts a forecast run (12 months by default; the 13-week weekly view is a preset) and follows the
 * job. Reserve and opening source are explicit inputs. "Operations only" leaves out new funding
 * while keeping existing debt service; it never erases financing already in the reconciled opening.
 */
export default function RunPanel({
  run,
  scenarioId,
  onDone,
  title = 'Run a forecast',
}: {
  run: ReturnType<typeof useForecastRun>
  scenarioId?: string
  onDone: (forecastId: string) => void
  title?: string
}) {
  const { scope, can, today } = useFpna()
  const [f, setF] = useState({
    preset: 'twelve',
    start: today,
    asOf: today,
    reserve: '0.00',
    opening: '',
    financing: true,
  })
  const p = PRESETS.find((x) => x.id === f.preset) ?? PRESETS[0]
  const reserve = moneyInput(f.reserve)
  const problems = [
    !f.opening && 'Choose the opening source (the reconciled bank account).',
    !reserve && 'Enter the reserve (zero if none).',
    !f.start && 'Choose the start date.',
    !f.asOf && 'Choose the as-of date.',
  ].filter(Boolean) as string[]
  const busy = run.state.phase === 'starting' || run.state.phase === 'waiting'
  const body: rc4.Rc4Run | null =
    problems.length === 0
      ? {
          scope,
          as_of: f.asOf,
          start: f.start,
          months: p.months,
          grain: p.grain,
          ...(scenarioId ? { scenario_id: scenarioId } : {}),
          opening_source_id: f.opening,
          reserve: reserve as string,
          include_financing: f.financing,
        }
      : null
  // Hand the result up once, when the run finishes.
  const [handed, setHanded] = useState('')
  if (run.state.phase === 'done' && handed !== run.state.forecastId) {
    setHanded(run.state.forecastId)
    onDone(run.state.forecastId)
  }
  return (
    <Panel title={title}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Horizon and grain">
          <select
            aria-label="Horizon and grain"
            className="h-[38px] w-full rounded-control border border-line-input bg-surface px-3 text-input"
            value={f.preset}
            onChange={(e) => setF({ ...f, preset: e.target.value })}
          >
            {PRESETS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="As of (the date the figures are taken)">
          <Input
            type="date"
            value={f.asOf}
            onChange={(e) => setF({ ...f, asOf: e.target.value })}
          />
        </FormField>
        <FormField label="Start">
          <Input
            type="date"
            value={f.start}
            onChange={(e) => setF({ ...f, start: e.target.value })}
          />
        </FormField>
        <FormField label="Reserve (₹)">
          <Input
            inputMode="decimal"
            value={f.reserve}
            onChange={(e) => setF({ ...f, reserve: e.target.value.trim() })}
          />
        </FormField>
        <LookupField
          kind="opening_source"
          label="Opening source"
          required
          value={f.opening}
          onChange={(id) => setF({ ...f, opening: id })}
        />
        <label className="flex items-end gap-2 pb-2 text-body">
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand"
            checked={f.financing}
            onChange={(e) => setF({ ...f, financing: e.target.checked })}
          />
          Include new funding
        </label>
      </div>
      {!f.financing && (
        <p className="mt-1 text-caption text-foreground-muted">
          Operations only: new borrowing is left out, existing debt service stays, and financing
          already in the opening balance is not erased.
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          disabled={!can('fpna_forecast:run') || !body || busy}
          title={can('fpna_forecast:run') ? undefined : 'Your role cannot run forecasts'}
          onClick={() => body && void run.start(body)}
        >
          {busy ? 'Running…' : 'Run forecast'}
        </Button>
        {run.state.phase === 'waiting' && (
          <span role="status" className="text-caption text-foreground-muted">
            Job {run.state.job.state}… (check {run.state.tries + 1})
          </span>
        )}
        {run.state.phase === 'gave-up' && (
          <span role="alert" className="text-caption text-warning">
            Still {run.state.job.state}. A worker must be running to finish it; the last successful
            forecast stays on screen.
          </span>
        )}
        {run.state.phase === 'failed' && (
          <span role="alert" className="text-caption text-danger">
            {run.state.message}
          </span>
        )}
        {run.state.phase === 'done' && (
          <span role="status" className="text-caption text-success">
            Finished.
          </span>
        )}
      </div>
    </Panel>
  )
}
