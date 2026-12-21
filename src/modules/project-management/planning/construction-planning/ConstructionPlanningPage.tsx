import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { loadAllRows, type Row } from '@modules/admin/foundation/foundationApi'
import { labelOf } from '@modules/admin/foundation/registers'
import { loadPlanningSummary } from '../planningSummary'
import ActivityRegister from './ActivityRegister'
import BaselineSequence from './BaselineSequence'
import {
  ACTIVITY_PATH,
  BASELINE_STATUS,
  COST_CODE_PATH,
  MILESTONE_PATH,
  WBS_PATH,
  loadBaselines,
} from './constructionApi'
import { milestoneRegister, wbsRegister } from './planningRegisters'

const TABS = [
  { id: 'wbs', label: 'Work breakdown structure' },
  { id: 'activities', label: 'Activity baseline' },
  { id: 'milestones', label: 'Milestones' },
] as const

type TabId = (typeof TABS)[number]['id']

const NO_CONTEXT = { parcels: [], approvals: [] }

/** A drop-down's rows: a register that cannot be read (or is empty) offers nothing to pick. */
const rowsOf = (projectId: string, path: string): Promise<Row[]> =>
  loadAllRows(projectId, path).catch(() => [])

/** Work breakdown, baseline activities & dependencies, milestones, and the schedule baseline. */
export default function ConstructionPlanningPage({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<TabId>('wbs')
  const [version, setVersion] = useState(0)
  const key = `${projectId}:${version}`
  const summary = useAsync(`planning-summary:${key}`, () => loadPlanningSummary(projectId))
  const packages = useAsync(`construction-wbs:${key}`, () => loadAllRows(projectId, WBS_PATH))
  const activities = useAsync(`construction-activities:${key}`, () =>
    loadAllRows(projectId, ACTIVITY_PATH),
  )
  const milestones = useAsync(`construction-milestones:${key}`, () =>
    loadAllRows(projectId, MILESTONE_PATH),
  )
  const costCodes = useAsync(`construction-cost-codes:${key}`, () =>
    rowsOf(projectId, COST_CODE_PATH),
  )
  const baselines = useAsync(`construction-baselines:${key}`, () => loadBaselines(projectId))
  const changed = () => setVersion((v) => v + 1)

  const latest = baselines.data?.[0]
  const count = (rows: Row[] | undefined): string => (rows ? String(rows.length) : '—')
  const ready = packages.data && activities.data && milestones.data && baselines.data

  return (
    <FoundationFrame
      tips
      title="Construction Planning & WBS"
      description="Work breakdown, baseline activities & dependencies"
      status={summary.data?.construction_planning.status}
      figures={
        ready
          ? [
              {
                label: 'WBS packages',
                value: count(packages.data),
                note: 'Project scope baseline',
              },
              { label: 'Activities', value: count(activities.data), note: 'Planned execution' },
              { label: 'Milestones', value: count(milestones.data), note: 'Key deliverables' },
              {
                label: 'Baseline',
                value: latest?.version ?? '—',
                note: latest ? labelOf(BASELINE_STATUS, latest.status) : 'Not created yet',
              },
            ]
          : undefined
      }
      note="Proposed planning baseline structure: link WBS packages to cost codes, activities, BOQ and milestones; dependencies must be checked before approval."
    >
      <BaselineSequence
        projectId={projectId}
        milestones={milestones.data ?? []}
        baselines={baselines.data ?? []}
        onChanged={changed}
      />
      <Tabs
        variant="line"
        label="Construction planning sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={tab}
        onChange={(id) => setTab(id as TabId)}
      />
      {tab === 'wbs' && (
        <RegisterTable
          key="wbs"
          projectId={projectId}
          spec={wbsRegister(packages.data ?? [], costCodes.data ?? [])}
          ctx={NO_CONTEXT}
          onChanged={changed}
        />
      )}
      {tab === 'activities' && (
        <ActivityRegister
          projectId={projectId}
          packages={packages.data ?? []}
          activities={activities.data ?? []}
          onChanged={changed}
        />
      )}
      {tab === 'milestones' && (
        <RegisterTable
          key="milestones"
          projectId={projectId}
          spec={milestoneRegister(activities.data ?? [])}
          ctx={NO_CONTEXT}
          onChanged={changed}
        />
      )}
    </FoundationFrame>
  )
}
