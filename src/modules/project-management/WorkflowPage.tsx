import { useState } from 'react'
import { useAsync } from '@shared/api/useAsync'
import { Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import { loadAllRows, loadEmployeeOptions } from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import { LEVELS, slaText, WORKFLOWS, type Register } from '@modules/admin/foundation/registers'
import RequestsPanel from './RequestsPanel'
import { loadWorkflowSummary } from './workflowApi'

const TABS: readonly { id: string; label: string; spec?: Register }[] = [
  { id: 'workflows', label: 'Workflow register', spec: WORKFLOWS },
  { id: 'levels', label: 'Approval levels', spec: LEVELS },
  { id: 'requests', label: 'Requests & approvals' },
]

type WorkflowPageProps = {
  projectId: string
  /** Called after something changed, so the sidebar's dot can follow. */
  onChanged: () => void
}

/** How each kind of request is approved, by which roles, and the requests put through them. */
export default function WorkflowPage({ projectId, onChanged }: WorkflowPageProps) {
  const [tab, setTab] = useState('workflows')
  const [version, setVersion] = useState(0)
  const summary = useAsync(`workflow-summary:${projectId}:${version}`, () =>
    loadWorkflowSummary(projectId),
  )
  const roles = useAsync(`workflow-roles:${projectId}:${version}`, () =>
    loadAllRows(projectId, 'team-roles'),
  )
  const workflows = useAsync(`workflow-rows:${projectId}:${version}`, () =>
    loadAllRows(projectId, WORKFLOWS.path),
  )
  const employees = useAsync('workflow-employees', loadEmployeeOptions)
  const data = summary.data
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]
  const changed = () => {
    setVersion((v) => v + 1)
    onChanged()
  }

  return (
    <FoundationFrame
      title="Workflow & Approvals"
      description="Approval matrix, routing & escalation rules"
      status={data?.status}
      figures={
        data && [
          {
            label: 'Approval workflows',
            value: String(data.workflows),
            note: 'Configurable processes',
          },
          { label: 'Configured', value: String(data.active_workflows), note: 'Active routes' },
          { label: 'Draft', value: String(data.draft_workflows), note: 'Requires approval' },
          {
            label: 'Escalation SLA',
            value: data.escalation_sla_hours === null ? '—' : slaText(data.escalation_sla_hours),
            note: 'Shortest wait before escalation',
          },
        ]
      }
      note="Each level is a role of the project team, so a workflow keeps working when the person in the role changes. Nobody decides their own request. A workflow needs an active level, and a person with a login in its role, before a request can use it."
    >
      <Tabs
        variant="line"
        label="Workflow & Approvals sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={active.id}
        onChange={setTab}
      />
      {active.spec ? (
        <RegisterTable
          key={active.id}
          projectId={projectId}
          spec={active.spec}
          ctx={{
            parcels: [],
            approvals: [],
            roles: roles.data ?? [],
            workflows: workflows.data ?? [],
            employees: employees.data ?? [],
          }}
          onChanged={changed}
        />
      ) : (
        <RequestsPanel
          projectId={projectId}
          // The activation is asked for from Readiness & Activation, which checks the gates first.
          workflows={(workflows.data ?? []).filter(
            (w) => w.status === 'active' && w.subject_type !== 'project_activation',
          )}
          canManage
          onChanged={changed}
        />
      )}
    </FoundationFrame>
  )
}
