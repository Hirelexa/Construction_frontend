import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { Button, Card, FormField, Input, useToast } from '@shared/components'
import type { Row } from '@modules/admin/foundation/foundationApi'
import { croreToRupees, fmtCr, fmtMargin, rupeesToCrore, scenarioFigures } from './calculator'
import { saveScenario, type FeasibilityDefaults } from './feasibilityApi'

const DECIMAL = /^\d+(\.\d{1,2})?$/

/** `400000.00` as `400000`, so the box shows what a person would type. */
const plain = (value: unknown): string => {
  const parsed = Number(value)
  return value === null || value === undefined || !Number.isFinite(parsed) ? '' : String(parsed)
}

type ScenarioCalculatorProps = {
  projectId: string
  /** The saved primary scenario, which Save replaces; none adds one. */
  primary: Row | undefined
  defaults: FeasibilityDefaults | undefined
  onSaved: () => void
}

/** Area × expected selling rate less estimated project cost, worked out as you type. */
export default function ScenarioCalculator({
  projectId,
  primary,
  defaults,
  onSaved,
}: ScenarioCalculatorProps) {
  const toast = useToast()
  const source = primary ?? defaults
  const [area, setArea] = useState(() => plain(source?.saleable_area_sqft))
  const [rate, setRate] = useState(() => plain(source?.expected_rate))
  const [cost, setCost] = useState(() =>
    source ? String(Number(rupeesToCrore(source.estimated_cost).toFixed(2))) : '',
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const figures = scenarioFigures(area, rate, cost)

  const save = async () => {
    const bad = [
      ['saleable area', area],
      ['expected rate', rate],
      ['estimated cost', cost],
    ].find(([, value]) => !DECIMAL.test(value.trim()))
    if (bad) {
      setProblem(`Enter the ${bad[0]} as a number, with up to two decimals.`)
      return
    }
    setBusy(true)
    setProblem('')
    try {
      await saveScenario(projectId, primary?.id ?? null, {
        name: typeof primary?.name === 'string' ? primary.name : 'Base scenario',
        saleable_area_sqft: area.trim(),
        expected_rate: rate.trim(),
        estimated_cost: croreToRupees(cost),
        budget_version_id:
          (primary ? (primary.budget_version_id as string | null) : defaults?.budget_version_id) ??
          null,
        is_primary: true,
        notes: typeof primary?.notes === 'string' ? primary.notes : null,
      })
      toast('Scenario saved')
      onSaved()
    } catch (e) {
      setProblem(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const outputs = [
    { label: 'Revenue', value: fmtCr(figures.revenueCr) },
    { label: 'Est. cost', value: fmtCr(figures.costCr) },
    { label: 'Est. profit', value: fmtCr(figures.profitCr) },
    { label: 'Margin', value: fmtMargin(figures.marginPercent) },
  ]

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-subheading">Feasibility scenario calculator</h3>
          <p className="text-caption text-foreground-muted">
            Area × expected selling rate less estimated project cost
          </p>
        </div>
        <Button variant="primary" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save scenario'}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <FormField label="Saleable area (sq ft)">
          <Input inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} />
        </FormField>
        <FormField label="Expected rate (₹ / sq ft)">
          <Input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </FormField>
        <FormField label="Estimated cost (₹ Cr)">
          <Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </FormField>
      </div>
      <dl
        aria-label="Scenario result"
        aria-live="polite"
        className="grid grid-cols-2 gap-2 lg:grid-cols-4"
      >
        {outputs.map((o) => (
          <div key={o.label} className="rounded-control bg-canvas px-3 py-2">
            <dt className="text-caption text-foreground-muted">{o.label}</dt>
            <dd className="text-subheading">{o.value}</dd>
          </div>
        ))}
      </dl>
      {problem && (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {problem}
        </p>
      )}
    </Card>
  )
}
