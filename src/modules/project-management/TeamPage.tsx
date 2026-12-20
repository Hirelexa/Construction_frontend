import { useState } from 'react'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { Card, Tabs } from '@shared/components'
import FoundationFrame from '@modules/admin/foundation/FoundationFrame'
import {
  loadAllRows,
  loadEmployeeOptions,
  type FoundationSummary,
} from '@modules/admin/foundation/foundationApi'
import RegisterTable from '@modules/admin/foundation/RegisterTable'
import {
  TEAM_MEMBERS,
  TEAM_RESPONSIBILITIES,
  TEAM_ROLES,
  type Register,
} from '@modules/admin/foundation/registers'

const TABS: readonly { id: string; label: string; spec: Register }[] = [
  { id: 'roster', label: 'Team roster', spec: TEAM_MEMBERS },
  { id: 'matrix', label: 'Responsibility matrix', spec: TEAM_RESPONSIBILITIES },
  { id: 'roles', label: 'Project roles', spec: TEAM_ROLES },
]

type TeamPageProps = {
  projectId: string
  summary: FoundationSummary | undefined
  onChanged: () => void
}

/** Who holds which role on the project, and who is responsible for what. */
export default function TeamPage({ projectId, summary, onChanged }: TeamPageProps) {
  const [tab, setTab] = useState('roster')
  const [version, setVersion] = useState(0)
  const roles = useAsync(`team-roles:${projectId}:${version}`, () =>
    loadAllRows(projectId, TEAM_ROLES.path),
  )
  const members = useAsync(`team-members:${projectId}:${version}`, () =>
    loadAllRows(projectId, TEAM_MEMBERS.path),
  )
  const employees = useAsync('team-employees', loadEmployeeOptions)
  const data = summary?.team
  const active = TABS.find((t) => t.id === tab) ?? TABS[0]

  return (
    <FoundationFrame
      title="Project Team"
      description="Project roles, allocation and the responsibility matrix"
      status={data?.status}
      figures={
        data && [
          {
            label: 'Assigned members',
            value: String(data.active_members),
            note:
              data.over_allocated > 0
                ? `${data.over_allocated} allocated over 100%`
                : 'Project stakeholders',
          },
          {
            label: 'Responsibilities',
            value: String(data.responsibilities),
            note: 'Functional areas',
          },
          {
            label: 'Vacant roles',
            value: String(data.vacant_roles.length),
            note:
              data.vacant_roles.length > 0
                ? `Awaiting allocation: ${data.vacant_roles.join(', ')}`
                : 'Awaiting allocation',
          },
          {
            label: 'Review',
            value:
              data.responsibilities === 0 || data.pending_responsibilities > 0
                ? 'Pending'
                : 'Complete',
            note: 'Responsibility baseline',
          },
        ]
      }
      note="Each person comes from the HRMS, which keeps the employee record. Responsibilities point at roles, not people, so approvals and readiness keep working when the person changes."
    >
      {roles.data && roles.data.length === 0 && (
        <Card>
          <p className="text-body">
            Start with the <strong>Project roles</strong> tab: add the roles the project needs
            (Project director, Project manager, Finance manager…). Then assign people to them and
            fill the responsibility matrix.
          </p>
        </Card>
      )}
      {employees.error !== undefined && !employees.data && (
        <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-body text-danger">
          The list of employees could not be loaded, so nobody can be assigned yet. The people on a
          team come from the HRMS (it must be switched on for the organization).{' '}
          {errorMessage(employees.error)}
        </p>
      )}
      {employees.data && employees.data.length === 0 && (
        <Card>
          <p className="text-body">
            There are no active employees in the HRMS yet. Add the project’s people there first;
            they can then be assigned to a role here.
          </p>
        </Card>
      )}
      <Tabs
        variant="line"
        label="Project Team sections"
        items={TABS.map(({ id, label }) => ({ id, label }))}
        active={active.id}
        onChange={setTab}
      />
      <RegisterTable
        key={active.id}
        projectId={projectId}
        spec={active.spec}
        ctx={{
          parcels: [],
          approvals: [],
          roles: roles.data ?? [],
          members: members.data ?? [],
          employees: employees.data ?? [],
        }}
        onChanged={() => {
          setVersion((v) => v + 1)
          onChanged()
        }}
      />
    </FoundationFrame>
  )
}
