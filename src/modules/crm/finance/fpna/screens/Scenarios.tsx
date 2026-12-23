import { useRef, useState } from 'react'
import { newestForecasts } from '../newestForecasts'
import { Plus, Trash2 } from 'lucide-react'
import { Badge, Button, Card, DataTable, FormField, Input, useToast } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { IntentKeys, fpna, moneyInput, type rc4 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, displayMoney } from '@shared/planning'
import { useRc2Query } from '../fpnaQuery'
import { useFpna } from '../fpnaState'
import { alignForecasts, financingTotal } from '../compareForecasts'
import { usePagedList } from '../usePagedList'
import RunPanel from '../RunPanel'
import { useForecastRun } from '../useForecastRun'
import { LoadMore, Money, Panel, StatusBadge } from '../ui'

const factor = (s: string) =>
  /^(0|[1-9]\d?)(\.\d{1,4})?$|^100(\.0+)?$/.test(s.trim()) ? s.trim() : null

/**
 * S18 Scenarios. A scenario is an immutable set of assumptions applied to a copy of a saved run: it
 * shifts expected timing and amounts, and it never changes a signed agreement, a cash transaction or
 * an approved plan. The base and the alternative are separate runs, compared period by period only
 * where the periods match.
 */
export default function Scenarios() {
  const { projectId, scope } = useFpna()
  const run = useForecastRun(projectId)
  const scenarios = usePagedList(`fpna-scenarios:${projectId}`, (cursor) =>
    fpna.scenarios.list(projectId, { limit: 20, cursor }),
  )
  const forecasts = useRc2Query(`fpna-scn-forecasts:${projectId}:${scope}`, () =>
    newestForecasts(projectId, { scope }, 50),
  )
  const [creating, setCreating] = useState(false)
  const [scenarioId, setScenarioId] = useState('')
  const [baseId, setBaseId] = useState('')
  const [altId, setAltId] = useState('')
  const fcs = forecasts.data?.items ?? []
  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Scenarios"
        actions={
          <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
            New scenario
          </Button>
        }
      >
        <QueryBoundary
          query={scenarios.query}
          what="Scenarios"
          operations={['rc4ListScenarios']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No scenarios yet"
        >
          {() => (
            <>
              <DataTable
                embedded
                rowKey={(s) => s.id}
                rows={scenarios.items}
                columns={[
                  {
                    id: 'n',
                    header: 'Scenario',
                    render: (s) => (
                      <button
                        className="text-left text-brand hover:underline"
                        onClick={() => setScenarioId(s.id)}
                      >
                        {s.data.name}
                      </button>
                    ),
                  },
                  { id: 's', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
                  {
                    id: 'c',
                    header: 'Collections delayed',
                    render: (s) => `${s.data.collection_delay_days} days`,
                  },
                  {
                    id: 'p',
                    header: 'Payables delayed',
                    render: (s) => `${s.data.payable_delay_days} days`,
                  },
                  {
                    id: 'a',
                    header: 'Sales × cost',
                    render: (s) => `${s.data.sales_factor} × ${s.data.cost_factor}`,
                  },
                  {
                    id: 'f',
                    header: 'Funding',
                    render: (s) =>
                      s.data.include_financing
                        ? `${s.data.financing_draws.length} hypothetical draw(s)`
                        : 'Operations only',
                  },
                ]}
              />
              <LoadMore list={scenarios} />
            </>
          )}
        </QueryBoundary>
        {creating && (
          <CreateScenario
            forecasts={fcs}
            onClose={() => setCreating(false)}
            onDone={() => {
              setCreating(false)
              scenarios.reload()
            }}
          />
        )}
      </Panel>

      {scenarioId && (
        <RunPanel
          run={run}
          scenarioId={scenarioId}
          title="Run the selected scenario as a separate forecast"
          onDone={(id) => {
            setAltId(id)
            forecasts.reload()
          }}
        />
      )}

      <Panel title="Compare two runs">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Base run">
            <NamedSelect
              options={fcs
                .filter((f) => !f.data.scenario_id)
                .map((f) => ({
                  id: f.id,
                  label: `Base · ${f.data.start} · ${f.data.months} months by ${f.data.grain}`,
                }))}
              placeholder="Choose the base"
              value={baseId}
              onChange={setBaseId}
            />
          </FormField>
          <FormField label="Alternative run">
            <NamedSelect
              options={fcs
                .filter((f) => f.data.scenario_id)
                .map((f) => ({
                  id: f.id,
                  label: `${scenarios.items.find((s) => s.id === f.data.scenario_id)?.data.name ?? 'Scenario'} · ${f.data.start}`,
                }))}
              placeholder="Choose the alternative"
              value={altId}
              onChange={setAltId}
            />
          </FormField>
        </div>
        {baseId && altId && <Compare baseId={baseId} altId={altId} />}
      </Panel>
    </div>
  )
}

function Compare({ baseId, altId }: { baseId: string; altId: string }) {
  const { projectId } = useFpna()
  const base = useRc2Query(`fpna-cmp:${projectId}:${baseId}`, () =>
    fpna.forecasts.get(projectId, baseId),
  )
  const alt = useRc2Query(`fpna-cmp:${projectId}:${altId}`, () =>
    fpna.forecasts.get(projectId, altId),
  )
  return (
    <QueryBoundary query={base} what="Base run" operations={['rc4GetForecast']}>
      {(b) => (
        <QueryBoundary query={alt} what="Alternative run" operations={['rc4GetForecast']}>
          {(a) => {
            const { aligned, unmatched } = alignForecasts(b, a)
            const comparable =
              b.data.scope === a.data.scope &&
              b.data.start === a.data.start &&
              b.data.months === a.data.months &&
              b.data.grain === a.data.grain
            return (
              <div className="mt-3 flex flex-col gap-3">
                {!comparable && (
                  <p
                    role="alert"
                    className="rounded-control bg-warning-soft px-3 py-2 text-caption"
                  >
                    These runs differ in scope, start, length or grain, so only periods that match
                    exactly are compared.
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-3">
                  <Card>
                    <p className="text-caption text-foreground-muted">First shortage</p>
                    <p>
                      Base {b.first_breach ?? 'none'} · Alternative {a.first_breach ?? 'none'}
                    </p>
                  </Card>
                  <Card>
                    <p className="text-caption text-foreground-muted">Peak funding gap</p>
                    <p>
                      Base {b.peak_gap ? displayMoney(b.peak_gap) : '—'} · Alternative{' '}
                      {a.peak_gap ? displayMoney(a.peak_gap) : '—'}
                    </p>
                  </Card>
                  <Card>
                    <p className="text-caption text-foreground-muted">Reliance on new borrowing</p>
                    <p>
                      Base {displayMoney(financingTotal(b))} · Alternative{' '}
                      {displayMoney(financingTotal(a))}
                    </p>
                  </Card>
                </div>
                <DataTable
                  embedded
                  rowKey={(r) => r.start}
                  rows={aligned}
                  emptyMessage="No matching periods to compare."
                  columns={[
                    { id: 'p', header: 'Period', render: (r) => r.start },
                    {
                      id: 'c',
                      header: 'Collections',
                      render: (r) => <Money value={r.collected} />,
                    },
                    {
                      id: 'f',
                      header: 'New funding',
                      render: (r) => <Money value={r.financing} />,
                    },
                    { id: 'x', header: 'Closing', render: (r) => <Money value={r.closing} /> },
                    { id: 'v', header: 'Available', render: (r) => <Money value={r.available} /> },
                    { id: 'g', header: 'Gap', render: (r) => <Money value={r.gap} /> },
                  ]}
                />
                {unmatched.length > 0 && (
                  <p className="text-caption text-foreground-muted">
                    Not compared (period only in one run): {unmatched.join(', ')}
                  </p>
                )}
                <Badge tone="info">Differences are alternative minus base</Badge>
              </div>
            )
          }}
        </QueryBoundary>
      )}
    </QueryBoundary>
  )
}

function CreateScenario({
  forecasts,
  onClose,
  onDone,
}: {
  forecasts: rc4.Rc4Forecast[]
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, today } = useFpna()
  const toast = useToast()
  const keys = useRef(new IntentKeys())
  const [f, setF] = useState({
    name: '',
    base: '',
    cdelay: '0',
    pdelay: '0',
    sales: '1',
    cost: '1',
    financing: false,
  })
  const [draws, setDraws] = useState<{ amount: string; on: string }[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cd = /^\d{1,3}$/.test(f.cdelay) ? Number(f.cdelay) : -1
  const pd = /^\d{1,3}$/.test(f.pdelay) ? Number(f.pdelay) : -1
  const sf = factor(f.sales)
  const cf = factor(f.cost)
  const dv = draws.map((d) => ({ amount: moneyInput(d.amount), on: d.on }))
  const problems = [
    f.name.trim().length < 2 && 'Name the scenario.',
    !f.base && 'Choose the saved run it starts from.',
    (cd < 0 || pd < 0) && 'Delays are whole days from 0 to 999.',
    (!sf || !cf) && 'Sales and cost factors are decimals such as 0.9 or 1.1.',
    f.financing &&
      dv.some((d) => !d.amount || !d.on) &&
      'Every hypothetical draw needs an amount and a date.',
  ].filter(Boolean) as string[]
  const save = async () => {
    if (problems.length) return
    const body: rc4.Rc4ScenarioInput = {
      name: f.name.trim(),
      base_forecast_id: f.base,
      collection_delay_days: cd,
      payable_delay_days: pd,
      sales_factor: sf as string,
      cost_factor: cf as string,
      include_financing: f.financing,
      financing_draws: f.financing ? dv.map((d) => ({ amount: d.amount as string, on: d.on })) : [],
    }
    setBusy(true)
    setError(null)
    try {
      await fpna.scenarios.create(projectId, keys.current.keyFor('create', body), body)
      toast('Scenario saved. It cannot be edited; create another to change an assumption.')
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="mt-3">
      <h3 className="text-label font-medium">New scenario (immutable once saved)</h3>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <FormField label="Name" required>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </FormField>
        <FormField label="Starts from run" required>
          <NamedSelect
            options={forecasts.map((x) => ({
              id: x.id,
              label: `${x.data.start} · ${x.data.months} months · ${new Date(x.generated_at).toLocaleDateString('en-IN')}`,
            }))}
            placeholder="Choose a saved run"
            value={f.base}
            onChange={(v) => setF({ ...f, base: v })}
          />
        </FormField>
        <FormField label="Collections delayed (days)">
          <Input
            inputMode="numeric"
            value={f.cdelay}
            onChange={(e) => setF({ ...f, cdelay: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Payables delayed (days)">
          <Input
            inputMode="numeric"
            value={f.pdelay}
            onChange={(e) => setF({ ...f, pdelay: e.target.value.trim() })}
          />
        </FormField>
        <FormField label="Sales factor">
          <Input
            inputMode="decimal"
            value={f.sales}
            onChange={(e) => setF({ ...f, sales: e.target.value })}
          />
        </FormField>
        <FormField label="Cost factor">
          <Input
            inputMode="decimal"
            value={f.cost}
            onChange={(e) => setF({ ...f, cost: e.target.value })}
          />
        </FormField>
      </div>
      <label className="mt-3 flex items-center gap-2 text-body">
        <input
          type="checkbox"
          className="h-4 w-4 accent-brand"
          checked={f.financing}
          onChange={(e) => setF({ ...f, financing: e.target.checked })}
        />
        Include hypothetical drawdowns (never posted)
      </label>
      {f.financing && (
        <div className="mt-2 flex flex-col gap-2">
          {draws.map((d, i) => (
            <div key={i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <FormField label={`Draw ${i + 1} (₹)`}>
                <Input
                  inputMode="decimal"
                  value={d.amount}
                  onChange={(e) =>
                    setDraws((x) =>
                      x.map((y, n) => (n === i ? { ...y, amount: e.target.value.trim() } : y)),
                    )
                  }
                />
              </FormField>
              <FormField label="On">
                <Input
                  type="date"
                  min={today}
                  value={d.on}
                  onChange={(e) =>
                    setDraws((x) => x.map((y, n) => (n === i ? { ...y, on: e.target.value } : y)))
                  }
                />
              </FormField>
              <Button
                size="sm"
                aria-label={`Remove draw ${i + 1}`}
                onClick={() => setDraws((x) => x.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button size="sm" onClick={() => setDraws((x) => [...x, { amount: '', on: today }])}>
              <Plus size={14} aria-hidden="true" /> Add a draw
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-danger">
          {error}
        </p>
      )}
      {problems[0] && <p className="mt-2 text-caption text-foreground-muted">{problems[0]}</p>}
      <div className="mt-3 flex gap-3">
        <Button variant="primary" disabled={busy || problems.length > 0} onClick={save}>
          {busy ? 'Saving…' : 'Save scenario'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </Card>
  )
}
