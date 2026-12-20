import type { Figure } from '@modules/admin/foundation/FoundationFrame'
import type { Row } from '@modules/admin/foundation/foundationApi'
import { fmtCr, fmtMargin, rupeesToCrore, scenarioFigures } from './calculator'

/** The KPI figures of the primary scenario, or dashes before one is saved. */
export function scenarioKpis(primary: Row | undefined, versions: readonly Row[]): Figure[] {
  if (!primary) {
    return [
      { label: 'Estimated revenue', value: '—', note: 'No scenario saved yet' },
      { label: 'Estimated project cost', value: '—', note: 'Preliminary estimate' },
      { label: 'Estimated profit', value: '—', note: 'Before other adjustments' },
      { label: 'Margin', value: '—', note: 'Revenue less project cost' },
    ]
  }
  const f = scenarioFigures(
    primary.saleable_area_sqft,
    primary.expected_rate,
    rupeesToCrore(primary.estimated_cost),
  )
  const version = versions.find((v) => v.id === primary.budget_version_id)
  return [
    { label: 'Estimated revenue', value: fmtCr(f.revenueCr), note: String(primary.name ?? '') },
    {
      label: 'Estimated project cost',
      value: fmtCr(f.costCr),
      note: version?.name ? String(version.name) : 'Preliminary estimate',
    },
    { label: 'Estimated profit', value: fmtCr(f.profitCr), note: 'Before other adjustments' },
    { label: 'Margin', value: fmtMargin(f.marginPercent), note: 'Revenue less project cost' },
  ]
}
