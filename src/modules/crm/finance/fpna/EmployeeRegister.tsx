import { useState } from 'react'
import { Badge, Button, DataTable, FormField, Input, Textarea } from '@shared/components'
import { fpna, type rc4_3_2 } from '@shared/api/planning'
import { NamedSelect } from '@shared/planning'
import ActionDialog from '../spcf/ActionDialog'
import { useRc2Query } from './fpnaQuery'
import { useFpna } from './fpnaState'
import { LookupField } from './LookupField'
import { useUserNames } from './lookupApi'
import Rc432Boundary from './Rc432Boundary'
import { Panel } from './ui'

type Person = rc4_3_2.Rc432Person
type Req = rc4_3_2.Rc432AccessRequest
const MODE: Record<
  Person['effective_mode'],
  { tone: 'warning' | 'info' | 'danger'; text: string }
> = {
  all: { tone: 'warning', text: 'All departments' },
  departments: { tone: 'info', text: 'Assigned departments' },
  none: { tone: 'danger', text: 'No department' },
}

/**
 * The authorized employee register for access management: only what the access lookup returns (name, code, department,
 * designation, financial roles, assigned projects, effective scope, access status). It is a lookup for administering access and
 * shows nothing else about a person.
 */
export function EmployeeRegister({ onSelect }: { onSelect: (id: string, name: string) => void }) {
  const { projectId } = useFpna()
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')
  const q = useRc2Query(`fpna-people:${projectId}:${search}:${department}`, () =>
    fpna.directory.people(projectId, {
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(department ? { department_id: department } : {}),
      limit: 50,
    }),
  )
  return (
    <Panel title="Employee register">
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <FormField label="Search by name or employee code">
          <Input value={search} onChange={(e) => setSearch(e.target.value)} />
        </FormField>
        <LookupField
          kind="department"
          label="Department"
          value={department}
          onChange={(id) => setDepartment(id)}
        />
      </div>
      <Rc432Boundary
        query={q}
        what="The employee register"
        operations={['rc432SearchPeople']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle="No employee matches"
        emptyHint="Only people you are authorized to administer are listed."
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(p) => p.user_id}
            rows={d.items}
            columns={[
              { id: 'c', header: 'Employee code', render: (p: Person) => p.employee_code ?? '—' },
              { id: 'n', header: 'Name', render: (p: Person) => p.display_name },
              { id: 'd', header: 'Department', render: (p: Person) => p.department?.name ?? '—' },
              { id: 'g', header: 'Designation', render: (p: Person) => p.designation ?? '—' },
              {
                id: 'r',
                header: 'Financial roles',
                render: (p: Person) =>
                  p.financial_roles.length ? p.financial_roles.join(', ') : '—',
              },
              {
                id: 'p',
                header: 'Assigned projects',
                render: (p: Person) =>
                  p.assigned_projects.length
                    ? p.assigned_projects.map((x) => x.name).join(', ')
                    : '—',
              },
              {
                id: 'm',
                header: 'Effective scope',
                render: (p: Person) => (
                  <Badge tone={MODE[p.effective_mode].tone}>{MODE[p.effective_mode].text}</Badge>
                ),
              },
              { id: 's', header: 'Access status', render: (p: Person) => p.access_status },
              {
                id: 'x',
                header: '',
                render: (p: Person) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onSelect(p.user_id, p.display_name)}
                  >
                    Effective access
                  </Button>
                ),
              },
            ]}
          />
        )}
      </Rc432Boundary>
    </Panel>
  )
}

/**
 * Requests for department access. A request for organization-wide access (every project) is decided by a different person from the
 * one who asked: the server lists Approve only for someone else, and the screen offers exactly what it lists.
 */
export function AccessRequests() {
  const { projectId, can } = useFpna()
  const manage = can('fpna_setup:manage')
  const name = useUserNames()
  const [status, setStatus] = useState('pending')
  const [asking, setAsking] = useState(false)
  const [deciding, setDeciding] = useState<{ r: Req; action: Req['actions'][number] } | null>(null)
  const q = useRc2Query(`fpna-access-requests:${projectId}:${status}`, () =>
    fpna.directory.requests(projectId, { ...(status ? { status } : {}), limit: 50 }),
  )
  return (
    <Panel
      title="Access requests"
      actions={
        manage ? (
          <Button size="sm" variant="primary" onClick={() => setAsking(true)}>
            Request access
          </Button>
        ) : undefined
      }
    >
      <p className="mb-3 text-caption text-foreground-muted">
        An organization-wide change is not applied until a different person approves it. Nobody
        approves a request they made or one that gives themselves access.
      </p>
      <div className="mb-3 max-w-xs">
        <FormField label="Status">
          <NamedSelect
            options={[
              { id: 'pending', label: 'Pending' },
              { id: 'approved', label: 'Approved' },
              { id: 'rejected', label: 'Rejected' },
              { id: 'cancelled', label: 'Cancelled' },
              { id: '', label: 'All' },
            ]}
            value={status}
            onChange={setStatus}
          />
        </FormField>
      </div>
      <Rc432Boundary
        query={q}
        what="Access requests"
        operations={['rc432ListAccessRequests']}
        isEmpty={(d) => d.items.length === 0}
        emptyTitle={status === 'pending' ? 'No access request is waiting' : 'No access request'}
      >
        {(d) => (
          <DataTable
            embedded
            rowKey={(r) => r.id}
            rows={d.items}
            columns={[
              { id: 'u', header: 'Person', render: (r: Req) => r.user_name },
              { id: 'd', header: 'Department', render: (r: Req) => r.department_name },
              {
                id: 's',
                header: 'Scope',
                render: (r: Req) =>
                  r.scope === 'organization' ? 'Organization-wide' : 'One project',
              },
              { id: 'b', header: 'Requested by', render: (r: Req) => name(r.requested_by) },
              {
                id: 'w',
                header: 'When',
                render: (r: Req) => new Date(r.requested_at).toLocaleString('en-IN'),
              },
              { id: 'r', header: 'Reason', render: (r: Req) => r.reason },
              {
                id: 't',
                header: 'Status',
                render: (r: Req) => (
                  <Badge
                    tone={
                      r.status === 'approved'
                        ? 'success'
                        : r.status === 'pending'
                          ? 'warning'
                          : 'neutral'
                    }
                  >
                    {r.status}
                  </Badge>
                ),
              },
              {
                id: 'a',
                header: '',
                render: (r: Req) => (
                  <div className="flex flex-wrap gap-1">
                    {r.actions.map((a) => (
                      <Button
                        key={a}
                        size="sm"
                        variant="outline"
                        onClick={() => setDeciding({ r, action: a })}
                      >
                        {a === 'approve' ? 'Approve' : a === 'reject' ? 'Reject' : 'Cancel'}
                      </Button>
                    ))}
                    {r.status === 'pending' && r.actions.length === 0 && (
                      <span className="text-caption text-foreground-muted">
                        Waiting for another person
                      </span>
                    )}
                  </div>
                ),
              },
            ]}
          />
        )}
      </Rc432Boundary>
      {asking && (
        <Ask
          onClose={() => setAsking(false)}
          onDone={() => {
            setAsking(false)
            q.reload()
          }}
        />
      )}
      {deciding && (
        <Decide
          r={deciding.r}
          action={deciding.action}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null)
            q.reload()
          }}
        />
      )}
    </Panel>
  )
}

function Ask({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { projectId, projectName } = useFpna()
  const [user, setUser] = useState('')
  const [dept, setDept] = useState('')
  const [scope, setScope] = useState<'project' | 'organization'>('project')
  const [reason, setReason] = useState('')
  const body: rc4_3_2.Rc432AccessRequestInput = {
    user_id: user,
    department_id: dept,
    project_id: scope === 'project' ? projectId : null,
    reason: reason.trim(),
  }
  return (
    <ActionDialog
      title="Request department access"
      subtitle="The request waits for a different person to decide it."
      intent={`access-request-${user}-${dept}-${scope}`}
      body={body}
      canConfirm={Boolean(user && dept) && reason.trim().length >= 3}
      confirmLabel="Send the request"
      run={(key) => fpna.directory.request(projectId, key, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <LookupField
        kind="user"
        label="Person"
        required
        value={user}
        onChange={(id) => setUser(id)}
      />
      <LookupField
        kind="department"
        label="Department"
        required
        value={dept}
        onChange={(id) => setDept(id)}
      />
      <FormField label="Applies to">
        <NamedSelect
          options={[
            { id: 'project', label: `Only ${projectName}` },
            { id: 'organization', label: 'Every project (organization-wide)' },
          ]}
          value={scope}
          onChange={(v) => setScope(v as typeof scope)}
        />
      </FormField>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}

function Decide({
  r,
  action,
  onClose,
  onDone,
}: {
  r: Req
  action: Req['actions'][number]
  onClose: () => void
  onDone: () => void
}) {
  const { projectId } = useFpna()
  const [reason, setReason] = useState('')
  const body: rc4_3_2.Rc432AccessDecision = {
    action,
    expected_version: r.version,
    reason: reason.trim(),
  }
  return (
    <ActionDialog
      title={
        action === 'approve'
          ? 'Approve this access request'
          : action === 'reject'
            ? 'Reject this access request'
            : 'Cancel this access request'
      }
      subtitle={action === 'approve' ? 'The person gets the access from this moment.' : undefined}
      intent={`access-${action}-${r.id}-${r.version}`}
      body={body}
      danger={action !== 'approve'}
      canConfirm={reason.trim().length >= 3}
      run={(key) => fpna.directory.decide(projectId, key, r.id, body)}
      onClose={onClose}
      onDone={onDone}
    >
      <p className="text-body">
        {r.user_name} · {r.department_name} ·{' '}
        {r.scope === 'organization' ? 'organization-wide' : 'one project'}
      </p>
      <FormField label="Reason" required>
        <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </ActionDialog>
  )
}
