import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { findProjectId } from '@shared/api/projects'
import { useAsync } from '@shared/api/useAsync'
import { Card, EmptyState, PageHeader, Tabs, type HeaderKpi } from '@shared/components'
import { useCan } from '@shared/auth/useCan'
import { useProject } from '@shared/project/project'
import ApprovalsQueueTab from './ApprovalsQueueTab'
import BillingTab from './BillingTab'
import CertificatesTab from './CertificatesTab'
import {
  listApprovalsQueue,
  listTemplates,
  listTowerSchedule,
  listUnitMilestones,
  loadTowers,
} from './milestonesApi'
import TemplatesTab from './TemplatesTab'
import TowerMilestonesTab from './TowerMilestonesTab'
import UnitMilestonesTab from './UnitMilestonesTab'

type Props = {
  projectId?: string
  projectName?: string
}

type TabId = 'templates' | 'tower' | 'unit' | 'approvals' | 'billing' | 'certificates'

/**
 * Milestones Workspace (S19, S20):
 * - Configurable Tower & Unit milestone templates with variable slab checkpoints & 5 trigger types
 * - Tower schedule & Unit schedule 3-date tracking (Baseline / Forecast / Actual)
 * - Verification & Approval Queue that stamps Actual date and emits `milestone.approved` to Outbox
 */
export default function MilestonesModule({ projectId: propProjectId, projectName }: Props) {
  const project = useProject()
  const activeName = projectName ?? project.name
  const resolved = useAsync(
    propProjectId ? `fixed:${propProjectId}` : `project:${activeName}`,
    () => (propProjectId ? Promise.resolve(propProjectId) : findProjectId(activeName)),
  )

  if (resolved.error) {
    return (
      <EmptyState
        title="Could not load project milestones"
        description={errorMessage(resolved.error)}
      />
    )
  }
  if (!resolved.data) {
    return (
      <Card>
        <p role="status" className="text-body text-foreground-muted">
          Loading milestones…
        </p>
      </Card>
    )
  }

  return (
    <MilestonesWorkspace key={resolved.data} projectId={resolved.data} projectName={activeName} />
  )
}

function MilestonesWorkspace({
  projectId,
  projectName,
}: {
  projectId: string
  projectName: string
}) {
  const canBill = useCan('finance:invoice')
  const canCerts = useCan('certification:view')
  const [search] = useSearchParams()
  const [tab, setTab] = useState<TabId>(() =>
    search.get('tab') === 'billing' && canBill
      ? 'billing'
      : search.get('tab') === 'certificates' && canCerts
        ? 'certificates'
        : 'templates',
  )
  const [selectedTowerId, setSelectedTowerId] = useState('')
  const [approvalFilter, setApprovalFilter] = useState('submitted')
  const [tick, setTick] = useState(0)

  const refresh = () => setTick((t) => t + 1)

  const towersRes = useAsync(`ms-structure:${projectId}:${tick}`, () => loadTowers(projectId))
  const towers = towersRes.data ?? []
  const activeTowerId = selectedTowerId || towers[0]?.id || ''

  const templates = useAsync(`ms-templates:${projectId}:${tick}`, () => listTemplates(projectId))
  const towerReport = useAsync(`ms-tower:${projectId}:${activeTowerId}:${tick}`, () =>
    activeTowerId ? listTowerSchedule(projectId, activeTowerId) : Promise.resolve(null),
  )
  const unitRows = useAsync(`ms-units:${projectId}:${selectedTowerId}:${tick}`, () =>
    listUnitMilestones(projectId, selectedTowerId || undefined),
  )
  // The approvals queue is filled by other people: always ask again.
  const queueRows = useAsync(
    `ms-approvals:${projectId}:${approvalFilter}:${tick}`,
    () => listApprovalsQueue(projectId, approvalFilter || undefined),
    { freshFor: 0 },
  )

  const submittedCount = approvalFilter === 'submitted' ? (queueRows.data?.length ?? 0) : undefined

  const kpis: HeaderKpi[] = [
    {
      label: 'Templates',
      value: String(templates.data?.length ?? 0),
    },
    {
      label: 'Tower progress',
      value: towerReport.data ? `${towerReport.data.progress.percent}%` : '—',
      progress: towerReport.data?.progress.percent,
    },
    {
      label: 'Unit stages',
      value: String(unitRows.data?.length ?? 0),
    },
    {
      label: 'Awaiting review',
      value:
        submittedCount !== undefined ? String(submittedCount) : String(queueRows.data?.length ?? 0),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`Construction · ${projectName}`}
        title="Construction Milestones & Approvals"
        subtitle="Configure slab-aware schedules, track Baseline vs Revised Forecast vs Actual dates, and verify evidence before triggering demand notices."
        kpis={kpis}
      />

      <Tabs
        label="Milestones sections"
        variant="line"
        active={tab}
        onChange={(next) => setTab(next as TabId)}
        items={[
          { id: 'templates', label: 'Templates', count: templates.data?.length },
          { id: 'tower', label: 'Tower schedule' },
          { id: 'unit', label: 'Unit milestones', count: unitRows.data?.length },
          { id: 'approvals', label: 'Approvals queue', count: submittedCount },
          ...(canBill ? [{ id: 'billing', label: 'Billing' }] : []),
          ...(canCerts ? [{ id: 'certificates', label: 'Certificates' }] : []),
        ]}
      />

      {tab === 'templates' && (
        <TemplatesTab
          projectId={projectId}
          templates={templates.data ?? []}
          towers={towers}
          onRefresh={refresh}
          onApplied={(tid) => {
            setSelectedTowerId(tid)
            setTab('tower')
          }}
        />
      )}

      {tab === 'tower' && (
        <TowerMilestonesTab
          projectId={projectId}
          towers={towers}
          towerId={activeTowerId}
          onTowerChange={setSelectedTowerId}
          report={towerReport.data ?? null}
          onRefresh={refresh}
        />
      )}

      {tab === 'unit' && (
        <UnitMilestonesTab
          projectId={projectId}
          towers={towers}
          towerId={selectedTowerId}
          onTowerChange={setSelectedTowerId}
          items={unitRows.data ?? []}
          onRefresh={refresh}
        />
      )}

      {tab === 'billing' && canBill && <BillingTab projectId={projectId} />}
      {tab === 'certificates' && canCerts && <CertificatesTab projectId={projectId} />}

      {tab === 'approvals' && (
        <ApprovalsQueueTab
          projectId={projectId}
          items={queueRows.data ?? []}
          statusFilter={approvalFilter}
          onFilterChange={setApprovalFilter}
          onRefresh={refresh}
        />
      )}
    </div>
  )
}
