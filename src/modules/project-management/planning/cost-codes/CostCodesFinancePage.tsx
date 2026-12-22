import { useMemo, useState } from 'react'
import { ListTree } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Button, Card, EmptyState, Tabs, useToast } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { loadAllRows, loadGeneral } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { costCodeRegister, FINANCE_CONFIGURATIONS, mappingOf } from './costCodeRegisters'
import { loadExpenseHeads, loadPlanningSummary, seedStandardCostCodes } from './costCodesApi'
import { InlineShimmer } from '@shared/components/LoadingShimmer'

const TABS = [
  { id: 'cost-codes', label: 'Cost code hierarchy' },
  { id: 'finance-configurations', label: 'Finance configuration' },
] as const

type TabId = (typeof TABS)[number]['id']

/** The project's cost code hierarchy, its account mapping, and its finance settings. */
export default function CostCodesFinancePage({ projectId }: { projectId: string }) {
  const toast = useToast()
  const [tab, setTab] = useState<TabId>('cost-codes')
  const [version, setVersion] = useState(0)
  const [seeding, setSeeding] = useState(false)

  const summary = useAsync(`planning-summary:${projectId}:${version}`, () =>
    loadPlanningSummary(projectId),
  )
  const codes = useAsync(`cost-codes-all:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'cost-codes'),
  )
  const heads = useAsync(`expense-heads:${projectId}`, () =>
    loadExpenseHeads(projectId).catch(() => []),
  )
  const general = useAsync(`cost-codes-general:${projectId}`, () =>
    loadGeneral(projectId).catch(() => undefined),
  )

  const rows = codes.data
  const spec = useMemo(
    () =>
      costCodeRegister({
        codes: rows ?? [],
        heads: heads.data ?? [],
        projectCode: general.data?.code,
      }),
    [rows, heads.data, general.data?.code],
  )

  const figures = rows && [
    {
      label: 'Cost codes',
      value: String(rows.filter((r) => r.is_active !== false).length),
      note: 'Project hierarchy',
    },
    {
      label: 'Root categories',
      value: String(rows.filter((r) => !r.parent_id).length),
      note: 'Standard cost heads',
    },
    {
      label: 'Mapped codes',
      value: String(rows.filter((r) => mappingOf(r) === 'mapped').length),
      note: 'Finance / BOQ',
    },
    {
      label: 'Unmapped',
      value: String(rows.filter((r) => mappingOf(r) === 'pending').length),
      note: 'Awaiting mapping',
    },
  ]

  const changed = () => setVersion((v) => v + 1)

  const seed = async () => {
    setSeeding(true)
    try {
      const result = await seedStandardCostCodes(projectId)
      toast(
        result.created === 0
          ? 'The standard cost codes are already loaded'
          : `${result.created} standard cost ${result.created === 1 ? 'code' : 'codes'} loaded`,
      )
      changed()
    } catch (e) {
      toast(errorMessage(e))
    } finally {
      setSeeding(false)
    }
  }

  const seedButton = (variant: 'primary' | 'outline') => (
    <Button size="sm" variant={variant} disabled={seeding} onClick={() => void seed()}>
      {seeding ? (
        <InlineShimmer label="Loading standard cost codes" className="h-4 w-32" />
      ) : (
        'Load standard cost codes'
      )}
    </Button>
  )

  return (
    <FoundationFrame
      tips
      title="Cost Codes & Finance"
      description="Cost hierarchy, accounts & financial mapping"
      status={summary.data?.cost_codes_finance.status}
      figures={figures}
      note="A common project cost code structure connects BOQ, procurement, budget, actual costs and financial reporting."
    >
      <Tabs
        variant="line"
        label="Cost Codes & Finance sections"
        items={TABS}
        active={tab}
        onChange={(id) => setTab(id as TabId)}
      />
      {tab === 'cost-codes' && rows && rows.length === 0 && (
        <Card>
          <EmptyState
            icon={<ListTree size={20} />}
            title="No cost codes yet"
            description="Start from the standard cost heads (land, approvals, design, civil, MEP, finishing, external development, overheads, marketing) or add your own codes."
            action={seedButton('primary')}
          />
        </Card>
      )}
      {tab === 'cost-codes' && rows && rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-caption text-foreground-muted">
            Adds the standard codes that are missing; existing codes are kept.
          </span>
          {seedButton('outline')}
        </div>
      )}
      {tab === 'cost-codes' && codes.error !== undefined && !rows && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          Could not load the cost codes. {errorMessage(codes.error)}
        </p>
      )}
      <RegisterTable
        key={`${tab}:${version}`}
        projectId={projectId}
        spec={tab === 'cost-codes' ? spec : FINANCE_CONFIGURATIONS}
        ctx={{ parcels: [], approvals: [] }}
        onChanged={changed}
      />
    </FoundationFrame>
  )
}
