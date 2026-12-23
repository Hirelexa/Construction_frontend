import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Select, Tabs, useToast } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { loadPlanningSummary } from '../planningSummary'
import BudgetTable from './BudgetTable'
import { BUDGET_VERSIONS, budgetLinesRegister, versionLabel } from './budgetRegisters'
import {
  COST_CODES,
  SCENARIOS,
  VERSIONS,
  loadAll,
  loadDefaults,
  seedStandardLines,
} from './feasibilityApi'
import { scenarioKpis } from './kpis'
import ScenarioCalculator from './ScenarioCalculator'
import { InlineShimmer, SectionShimmer } from '@shared/components/LoadingShimmer'

const TABS = [
  { id: 'lines', label: 'Budget estimates' },
  { id: 'versions', label: 'Budget versions' },
] as const

const ALL_VERSIONS = 'All versions'

/** Feasibility scenarios, the cost estimate by category, and the budget versions and baselines. */
export default function FeasibilityBudgetPage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const [tab, setTab] = useState<string>('lines')
  const [changes, setChanges] = useState(0)
  const [versionId, setVersionId] = useState('')
  const [seeding, setSeeding] = useState(false)
  const summary = useAsync(`planning-summary:${projectId}:${changes}`, () =>
    loadPlanningSummary(projectId),
  )
  const scenarios = useAsync(`feasibility-scenarios:${projectId}:${changes}`, () =>
    loadAll(projectId, SCENARIOS),
  )
  const versions = useAsync(`budget-versions-all:${projectId}:${changes}`, () =>
    loadAll(projectId, VERSIONS),
  )
  const costCodes = useAsync(`cost-codes-all:${projectId}`, () => loadAll(projectId, COST_CODES))
  const defaults = useAsync(`feasibility-defaults:${projectId}:${changes}`, () =>
    loadDefaults(projectId),
  )
  const versionRows = versions.data ?? []
  const primary = scenarios.data?.find((s) => s.is_primary === true)
  const calculatorReady =
    (scenarios.data !== undefined || scenarios.error !== undefined) &&
    (defaults.data !== undefined || defaults.error !== undefined)
  const changed = () => setChanges((c) => c + 1)
  const seedTarget = versionId || defaults.data?.budget_version_id || ''
  const seedVersion = versionRows.find((v) => v.id === seedTarget)

  const seed = async () => {
    if (!seedTarget) return
    setSeeding(true)
    try {
      const result = await seedStandardLines(projectId, seedTarget)
      toast(
        `${result.created} standard ${result.created === 1 ? 'category' : 'categories'} added` +
          (result.skipped ? `, ${result.skipped} already there` : ''),
      )
      changed()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setSeeding(false)
    }
  }

  const versionFilter = (
    <Select
      className="max-w-[220px]"
      aria-label="Filter by budget version"
      options={[ALL_VERSIONS, ...versionRows.map(versionLabel)]}
      value={
        versionId
          ? versionLabel(versionRows.find((v) => v.id === versionId) ?? { id: '' })
          : ALL_VERSIONS
      }
      onChange={(e) =>
        setVersionId(versionRows.find((v) => versionLabel(v) === e.target.value)?.id ?? '')
      }
    />
  )
  const seedButton = (
    <Button
      size="sm"
      disabled={!seedTarget || seeding}
      title={
        seedVersion
          ? `Adds the 13 standard cost categories to ${versionLabel(seedVersion)}`
          : 'Add a budget version first'
      }
      onClick={() => void seed()}
    >
      {seeding ? (
        <InlineShimmer label="Loading standard categories" className="h-4 w-28" />
      ) : (
        'Load standard categories'
      )}
    </Button>
  )

  return (
    <FoundationFrame
      tips
      title="Feasibility & Budget"
      description="Feasibility scenarios, cost estimate & baseline"
      status={summary.data?.feasibility_budget.status}
      figures={scenarios.data ? scenarioKpis(primary, versionRows) : undefined}
      note="Approved budgets are consumed by Finance and Procurement; actual commitments and costs flow back to project reporting. The scenario calculator is illustrative."
    >
      {calculatorReady ? (
        <ScenarioCalculator
          key={`${primary?.id ?? 'new'}:${String(primary?.updated_at ?? '')}`}
          projectId={projectId}
          primary={primary}
          defaults={defaults.data}
          onSaved={changed}
        />
      ) : (
        <SectionShimmer label="Loading feasibility scenario" rows={3} />
      )}
      <Tabs
        variant="line"
        label="Feasibility & Budget sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={tab}
        onChange={setTab}
      />
      {tab === 'lines' ? (
        <BudgetTable
          key="lines"
          projectId={projectId}
          spec={budgetLinesRegister(versionRows, costCodes.data ?? [])}
          versionId={versionId}
          refresh={changes}
          tools={
            <>
              {versionFilter}
              {seedButton}
            </>
          }
          onChanged={changed}
        />
      ) : (
        <BudgetTable
          key="versions"
          projectId={projectId}
          spec={BUDGET_VERSIONS}
          refresh={changes}
          onChanged={changed}
        />
      )}
    </FoundationFrame>
  )
}
