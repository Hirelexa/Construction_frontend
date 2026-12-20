import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { loadAllRows, type Row } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { labelOf, number, type Option, type Register } from '@modules/admin/foundation/registers'
import { loadPlanningSummary } from '../planningSummary'
import CommercialRulesTab from './CommercialRulesTab'
import { chargeTypes, loadConfigs, loadTowers, loadUnits, type GridUnit } from './commercialApi'
import MortgagesTab from './MortgagesTab'

const TABS = [
  { id: 'rules', label: 'Commercial configuration' },
  { id: 'allocations', label: 'Ownership allocation' },
  { id: 'mortgages', label: 'Mortgage register' },
] as const

const OWNER_TYPE: readonly Option[] = [
  ['developer', 'Developer'],
  ['landowner', 'Landowner'],
  ['other', 'Other'],
]
const ALLOCATION_STATUS: readonly Option[] = [
  ['approved', 'Approved'],
  ['under_review', 'Under review'],
  ['draft', 'Draft'],
]
const METHOD: readonly Option[] = [
  ['area_share', 'Area share'],
  ['unit_count', 'Unit count'],
  ['revenue_share', 'Revenue share'],
]
const YES_NO: readonly Option[] = [
  ['true', 'Yes'],
  ['false', 'No'],
]

const str = (row: Row, key: string): string => {
  const value = row[key]
  return value === null || value === undefined ? '' : String(value)
}

/** The flats of each owner type, from the inventory's allocation of each flat. */
function unitsByOwner(units: readonly GridUnit[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const unit of units) {
    if (unit.allocation) counts[unit.allocation] = (counts[unit.allocation] ?? 0) + 1
  }
  return counts
}

/** The total share of each owner type, from the ownership allocations. */
function shareByOwner(rows: readonly Row[]): Record<string, number> {
  const shares: Record<string, number> = {}
  for (const row of rows) {
    const type = str(row, 'owner_type')
    shares[type] = (shares[type] ?? 0) + Number(row.share_percent ?? 0)
  }
  return shares
}

/**
 * The flats an allocation covers: the server's count when it gives one, otherwise the flats of its
 * owner type, split between that type's allocations by their shares.
 */
function allocationUnits(
  row: Row,
  counts: Record<string, number>,
  shares: Record<string, number>,
): number {
  const served = Number(row.unit_count ?? 0)
  if (served > 0) return served
  const type = str(row, 'owner_type')
  const total = counts[type] ?? 0
  const typeShare = shares[type] ?? 0
  return typeShare > 0 ? Math.round((total * Number(row.share_percent ?? 0)) / typeShare) : 0
}

function allocationsSpec(counts: Record<string, number>, shares: Record<string, number>): Register {
  return {
    path: 'ownership-allocations',
    title: 'Ownership allocation',
    add: 'Add allocation',
    noun: 'allocation',
    columns: [
      { label: 'Allocation', text: (r) => str(r, 'name'), sub: (r) => str(r, 'code') },
      { label: 'Owner type', text: (r) => labelOf(OWNER_TYPE, str(r, 'owner_type')) },
      {
        label: 'Share',
        text: (r) => `${number(str(r, 'share_percent'))}%`,
        sub: (r) => labelOf(METHOD, str(r, 'allocation_method')),
      },
      { label: 'Units', text: (r) => number(String(allocationUnits(r, counts, shares))) },
      {
        label: 'Status',
        text: (r) => labelOf(ALLOCATION_STATUS, str(r, 'status')),
        status: (r) => str(r, 'status'),
      },
    ],
    fields: [
      { key: 'name', label: 'Allocation name', type: 'text', required: true, max: 120 },
      {
        key: 'owner_type',
        label: 'Owner type',
        type: 'select',
        options: OWNER_TYPE,
        required: true,
      },
      {
        key: 'share_percent',
        label: 'Share (%)',
        type: 'number',
        required: true,
        unit: '%',
        help: 'All allocations together must add up to 100% before they can be approved.',
      },
      { key: 'agreement_reference', label: 'Agreement reference', type: 'text', max: 60 },
      {
        key: 'eligible_for_developer_sales',
        label: 'Eligibility for developer sales',
        type: 'select',
        options: YES_NO,
        required: true,
      },
      {
        key: 'allocation_method',
        label: 'Allocation method',
        type: 'select',
        options: METHOD,
        required: true,
      },
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: ALLOCATION_STATUS,
        required: true,
      },
    ],
    statuses: ALLOCATION_STATUS,
    defaults: {
      owner_type: 'developer',
      eligible_for_developer_sales: 'false',
      allocation_method: 'area_share',
      status: 'draft',
    },
  }
}

const percent = (value: number | undefined): string => `${number(String(value ?? 0))}% allocation`

/** Ownership, pricing, charges and mortgage restrictions of one project. */
export default function CommercialMortgagePage({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<string>('rules')
  const [version, setVersion] = useState(0)
  const key = `${projectId}:${version}`
  const summary = useAsync(`planning-summary:${key}`, () => loadPlanningSummary(projectId))
  const configs = useAsync(`commercial-rules:${key}`, () => loadConfigs(projectId))
  const allocations = useAsync(`ownership-allocations:${key}`, () =>
    loadAllRows(projectId, 'ownership-allocations'),
  )
  const mortgages = useAsync(`mortgages:${key}`, () => loadAllRows(projectId, 'mortgages'))
  const units = useAsync(`commercial-units:${key}`, () => loadUnits(projectId))
  const towers = useAsync(`commercial-towers:${projectId}`, () => loadTowers(projectId))
  const changed = () => setVersion((v) => v + 1)

  const unitList = units.data ?? []
  const towerList = towers.data ?? []
  const counts = unitsByOwner(unitList)
  const shares = shareByOwner(allocations.data ?? [])
  const blocked = units.data
    ? unitList.filter((u) => u.is_mortgaged).length
    : (mortgages.data ?? [])
        .filter((m) => m.status === 'active' || m.status === 'release_pending')
        .reduce((sum, m) => sum + Number(m.unit_count ?? 0), 0)
  const ready = configs.data && allocations.data && mortgages.data

  return (
    <FoundationFrame
      tips
      title="Commercial & Mortgage"
      description="Ownership, pricing, charges & mortgage restrictions"
      status={summary.data?.commercial_mortgage.status}
      figures={
        ready && [
          {
            label: 'Developer units',
            value: number(String(counts.developer ?? 0)),
            note: percent(shares.developer),
          },
          {
            label: 'Landowner units',
            value: number(String(counts.landowner ?? 0)),
            note: percent(shares.landowner),
          },
          { label: 'Mortgage blocks', value: number(String(blocked)), note: 'Restricted sale' },
          {
            label: 'Charge types',
            value: String(chargeTypes(configs.data ?? [])),
            note: 'Commercial schedule',
          },
        ]
      }
      note="Commercial ownership and mortgage restrictions are legal/commercial attributes, separate from the physical inventory. Restricted units must be blocked from sales until release is approved."
    >
      <Tabs
        variant="line"
        label="Commercial & Mortgage sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={tab}
        onChange={setTab}
      />
      {tab === 'rules' && (
        <CommercialRulesTab
          projectId={projectId}
          configs={configs}
          towers={new Map(towerList.map((t) => [t.id, t.name]))}
          onChanged={changed}
        />
      )}
      {tab === 'allocations' && (
        <RegisterTable
          projectId={projectId}
          spec={allocationsSpec(counts, shares)}
          ctx={{ parcels: [], approvals: [] }}
          onChanged={changed}
        />
      )}
      {tab === 'mortgages' && (
        <MortgagesTab
          projectId={projectId}
          mortgages={mortgages}
          units={unitList}
          towers={towerList}
          onChanged={changed}
        />
      )}
    </FoundationFrame>
  )
}
