import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Badge, Button, DataTable, FormField, Textarea } from '@shared/components'
import { fpna, type rc4_3, type rc4_3_1 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary } from '@shared/planning'
import { useSession } from '@shared/auth/session'
import { useRc2Query } from '../fpnaQuery'
import { accessModeOf, useFpna, type AccessMode } from '../fpnaState'
import { LookupField } from '../LookupField'
import { useUserNames } from '../lookupApi'
import { CLOSED_TO_LIMITED, SCREENS } from '../screens'
import ActionDialog from '../../spcf/ActionDialog'
import { Panel } from '../ui'
import { AccessRequests, EmployeeRegister } from '../EmployeeRegister'
import { approvalRequired } from '../rc432Model'

const when = (iso: string) => new Date(iso).toLocaleString('en-IN')

const MODE: Record<AccessMode, { tone: 'warning' | 'info' | 'danger'; title: string }> = {
  all: { tone: 'warning', title: 'All departments' },
  departments: { tone: 'info', title: 'Assigned departments only' },
  none: { tone: 'danger', title: 'No department assigned' },
}

/**
 * S27 Department access (RC4.3, default-deny from RC4.3.1). A person has exactly one state on a project: every
 * department (a role grant that no screen here changes), only the departments assigned to them, or nothing
 * departmental. Removing someone's last assignment leaves them with nothing, never with everything. Another
 * person's access comes from the server's effective-access answer, not from the name of their role.
 */
export default function DepartmentAccess() {
  const { projectId, can, limit } = useFpna()
  const me = useSession()
  const myId = me?.id ?? ''
  const resolve = useUserNames()
  // An administrator reads the people lookup, so someone who appears in no record still has a name.
  const peopleList = useRc2Query(`fpna-dept-people:${projectId}`, () =>
    fpna.lookups(projectId, { kind: 'user', limit: 100 }),
  )
  const userName = (id: string | null | undefined) => {
    const n =
      peopleList.status === 'ready'
        ? peopleList.data.items.find((o) => o.id === id)?.label
        : undefined
    return n ?? resolve(id)
  }
  const manage = can('fpna_setup:manage')
  const [person, setPerson] = useState('')
  const [personName, setPersonName] = useState('')
  const [adding, setAdding] = useState(false)
  const rows = useRc2Query(`fpna-dept-scopes:${projectId}`, () => fpna.scope.list(projectId))
  const changes = useRc2Query(`fpna-dept-changes:${projectId}`, () =>
    fpna.scope.changes(projectId, { limit: 100 }),
  )
  const departments = useRc2Query(`fpna-dept-names:${projectId}`, () =>
    fpna.lookups(projectId, { kind: 'department', limit: 100 }),
  )
  const nameOfDepartment = (id: string | null) =>
    id && departments.status === 'ready'
      ? (departments.data.items.find((o) => o.id === id)?.label ?? 'A department')
      : 'A department'
  const lastChange = useMemo(() => {
    const m = new Map<string, string>()
    if (changes.status === 'ready')
      for (const c of changes.data.items)
        if (c.user_id && (m.get(c.user_id) ?? '') < c.at) m.set(c.user_id, c.at)
    return m
  }, [changes])
  const people = useMemo(() => {
    const m = new Map<string, rc4_3.Rc43Scope[]>()
    if (rows.status === 'ready')
      for (const r of rows.data.items) m.set(r.user_id, [...(m.get(r.user_id) ?? []), r])
    return [...m.entries()].map(([user, list]) => ({ user, list }))
  }, [rows])
  const mine = accessModeOf(limit)
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Your own access on this project">
        <p className="text-body">
          <Badge tone={MODE[mine].tone}>{MODE[mine].title}</Badge>{' '}
          {mine === 'all'
            ? 'Your role holds the all-departments grant. It is a role grant: nothing on this screen narrows or changes it.'
            : mine === 'departments'
              ? `You see and prepare only ${limit.departments.map((d) => d.name).join(', ')}.`
              : 'No department is assigned to you on this project.'}
        </p>
      </Panel>
      <EmployeeRegister
        onSelect={(id, n) => {
          setPerson(id)
          setPersonName(n)
        }}
      />
      <AccessRequests />
      <Panel
        title="People with a department assigned"
        actions={
          manage ? (
            <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
              <Plus size={14} aria-hidden="true" /> Assign a department
            </Button>
          ) : undefined
        }
      >
        <p className="mb-3 text-caption text-foreground-muted">
          A person sees a department only when it is assigned to them here, or when their role holds
          the all-departments grant. Someone with neither sees no departmental financial data. A row
          for one project applies on that project only.
        </p>
        <QueryBoundary
          query={rows}
          what="Department assignments"
          operations={['rc43ListDepartmentScopes']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No department is assigned to anyone"
          emptyHint="People whose role holds the all-departments grant still see every department. Everyone else sees nothing departmental."
        >
          {() => (
            <DataTable
              embedded
              rowKey={(r) => r.user}
              rows={people}
              columns={[
                {
                  id: 'p',
                  header: 'Employee',
                  render: (r: { user: string }) => userName(r.user),
                },
                {
                  id: 'd',
                  header: 'Departments assigned',
                  render: (r: { list: rc4_3.Rc43Scope[] }) =>
                    [...new Set(r.list.map((s) => nameOfDepartment(s.department_id)))].join(', '),
                },
                {
                  id: 'j',
                  header: 'Applies to',
                  render: (r: { list: rc4_3.Rc43Scope[] }) =>
                    r.list.every((s) => s.project_id === null)
                      ? 'Every project'
                      : r.list.some((s) => s.project_id === projectId)
                        ? 'This project'
                        : 'Other projects only',
                },
                {
                  id: 'm',
                  header: 'Last access change',
                  render: (r: { user: string }) =>
                    lastChange.has(r.user) ? when(lastChange.get(r.user)!) : 'Not recorded',
                },
                {
                  id: 'x',
                  header: '',
                  render: (r: { user: string }) => (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setPerson(r.user)
                        setPersonName(userName(r.user))
                      }}
                    >
                      Effective access
                    </Button>
                  ),
                },
              ]}
            />
          )}
        </QueryBoundary>
        <p className="mt-3 text-caption text-foreground-muted">
          The API returns people and departments by name only. It does not return employee codes,
          other roles or the projects a person is assigned to beyond the rows above.
        </p>
      </Panel>
      <Panel title="Check a person's effective access">
        <div className="max-w-md">
          <LookupField
            kind="user"
            label="Look up a person"
            value={person}
            onChange={(id, name) => {
              setPerson(id)
              setPersonName(name ?? '')
            }}
          />
        </div>
        {peopleList.status === 'denied' && (
          <p role="status" className="mt-2 text-caption text-foreground-muted">
            Your role cannot search people, so search finds no one. Use Effective access beside a
            person in the register above, or ask an administrator to assign a department.
          </p>
        )}
        {person ? (
          <Effective
            key={person}
            user={person}
            name={personName || userName(person)}
            manage={manage}
            myId={myId}
            nameOfDepartment={nameOfDepartment}
            userName={userName}
          />
        ) : (
          <p className="mt-3 text-caption text-foreground-muted">
            Choose a person to see what the server applies to them on this project.
          </p>
        )}
      </Panel>
      {adding && (
        <Assign
          myId={myId}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            rows.reload()
            changes.reload()
          }}
        />
      )}
    </div>
  )
}

function Effective({
  user,
  name,
  manage,
  myId,
  nameOfDepartment,
  userName,
}: {
  user: string
  name: string
  manage: boolean
  myId: string
  nameOfDepartment: (id: string | null) => string
  userName: (id: string | null | undefined) => string
}) {
  const { projectId, projectName } = useFpna()
  const access = useRc2Query(`fpna-dept-effective:${projectId}:${user}`, () =>
    fpna.scope.effective(projectId, user),
  )
  const history = useRc2Query(`fpna-dept-person-changes:${projectId}:${user}`, () =>
    fpna.scope.changes(projectId, { user_id: user, limit: 50 }),
  )
  const [removing, setRemoving] = useState<rc4_3_1.Rc431Assignment | null>(null)
  return (
    <div className="mt-3 flex flex-col gap-4" aria-label={`Effective access of ${name}`}>
      <QueryBoundary
        query={access}
        what="Effective access"
        operations={['rc431GetEffectiveAccess']}
      >
        {(a) => {
          const mode = a.mode
          const closed = SCREENS.filter((s) => CLOSED_TO_LIMITED.has(s.id))
          const open = SCREENS.filter((s) => !CLOSED_TO_LIMITED.has(s.id))
          return (
            <>
              <p className="text-body">
                <span className="font-medium">{name}</span>{' '}
                <Badge tone={MODE[mode].tone}>{MODE[mode].title}</Badge>{' '}
                {user === myId && <span className="text-caption">(you)</span>}
              </p>
              <p className="text-body text-foreground-muted">{a.note}</p>
              {mode === 'all' && (
                <p role="alert" className="rounded-control bg-warning-soft px-3 py-2 text-body">
                  <span className="font-medium">All-departments access.</span> This person sees
                  every department and the screens that combine departments. It comes from their
                  role, so assigning or removing a department here does not change it.
                </p>
              )}
              {mode === 'none' && (
                <p role="status" className="rounded-control bg-danger-soft px-3 py-2 text-body">
                  This person sees nothing departmental on {projectName}: lists are empty and direct
                  links are refused. They are not unrestricted.
                </p>
              )}
              <div>
                <h3 className="text-body font-medium">Assignments</h3>
                {a.assignments.length === 0 ? (
                  <p className="text-body text-foreground-muted">No department is assigned.</p>
                ) : (
                  <DataTable
                    embedded
                    rowKey={(r) => r.scope_id}
                    rows={a.assignments}
                    columns={[
                      {
                        id: 'd',
                        header: 'Department',
                        render: (r: rc4_3_1.Rc431Assignment) => r.department_name,
                      },
                      {
                        id: 'p',
                        header: 'Project',
                        render: (r: rc4_3_1.Rc431Assignment) =>
                          r.project_id === null
                            ? 'Every project'
                            : r.project_id === projectId
                              ? projectName
                              : 'Another project',
                      },
                      ...(manage
                        ? [
                            {
                              id: 'x',
                              header: '',
                              render: (r: rc4_3_1.Rc431Assignment) =>
                                user === myId ? (
                                  <span className="text-caption text-foreground-muted">
                                    Your own access is changed by someone else
                                  </span>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setRemoving(r)}
                                  >
                                    <Trash2 size={14} aria-hidden="true" /> Remove
                                  </Button>
                                ),
                            },
                          ]
                        : []),
                    ]}
                  />
                )}
              </div>
              <div>
                <h3 className="text-body font-medium">Financial areas on this project</h3>
                {mode === 'none' ? (
                  <p className="text-body text-foreground-muted">None.</p>
                ) : (
                  <>
                    <p className="text-body">
                      <span className="font-medium">Departments:</span>{' '}
                      {mode === 'all'
                        ? 'every department'
                        : a.departments.map((d) => d.name).join(', ')}
                    </p>
                    <p className="text-body">
                      <span className="font-medium">Open:</span>{' '}
                      {(mode === 'all' ? SCREENS : open).map((s) => s.title).join(', ')}
                    </p>
                    {mode !== 'all' && (
                      <p className="text-body">
                        <span className="font-medium">Closed:</span>{' '}
                        {closed.map((s) => s.title).join(', ')}
                      </p>
                    )}
                    <p className="text-caption text-foreground-muted">
                      Which screens a person can open also depends on the financial permissions of
                      their role.
                    </p>
                  </>
                )}
              </div>
              {removing && (
                <ActionDialog
                  title="Remove this department assignment"
                  subtitle={
                    a.assignments.length === 1
                      ? 'This is the last assignment: the person will have no departmental access at all.'
                      : 'The person keeps their other assignments.'
                  }
                  intent={`dept-scope-remove-${removing.scope_id}`}
                  body={{ id: removing.scope_id }}
                  danger
                  confirmLabel="Remove"
                  run={(key) => fpna.scope.remove(projectId, key, removing.scope_id)}
                  onClose={() => setRemoving(null)}
                  onDone={() => {
                    setRemoving(null)
                    access.reload()
                    history.reload()
                  }}
                >
                  <p className="text-body">
                    {name} · {removing.department_name} ·{' '}
                    {removing.project_id ? projectName : 'every project'}
                  </p>
                </ActionDialog>
              )}
            </>
          )
        }}
      </QueryBoundary>
      <div>
        <h3 className="text-body font-medium">Access change history</h3>
        <QueryBoundary
          query={history}
          what="Access change history"
          operations={['rc431ListAccessChanges']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle="No access change is recorded for this person"
        >
          {(d) => (
            <DataTable
              embedded
              rowKey={(c) => c.id}
              rows={d.items}
              columns={[
                { id: 'a', header: 'When', render: (c: rc4_3_1.Rc431Change) => when(c.at) },
                {
                  id: 'w',
                  header: 'Change',
                  render: (c: rc4_3_1.Rc431Change) => (
                    <Badge tone={c.action === 'granted' ? 'success' : 'neutral'}>
                      {c.action === 'granted' ? 'Assigned' : 'Removed'}
                    </Badge>
                  ),
                },
                {
                  id: 'd',
                  header: 'Department',
                  render: (c: rc4_3_1.Rc431Change) => nameOfDepartment(c.department_id),
                },
                {
                  id: 'p',
                  header: 'Project',
                  render: (c: rc4_3_1.Rc431Change) =>
                    c.project_id === null
                      ? 'Every project'
                      : c.project_id === projectId
                        ? projectName
                        : 'Another project',
                },
                {
                  id: 'b',
                  header: 'By',
                  render: (c: rc4_3_1.Rc431Change) => userName(c.actor_id),
                },
              ]}
            />
          )}
        </QueryBoundary>
      </div>
    </div>
  )
}

function Assign({
  myId,
  onClose,
  onDone,
}: {
  myId: string
  onClose: () => void
  onDone: () => void
}) {
  const { projectId, projectName } = useFpna()
  const [user, setUser] = useState('')
  const [department, setDepartment] = useState('')
  const [where, setWhere] = useState<'all' | 'here'>('here')
  const [reason, setReason] = useState('')
  const self = user !== '' && user === myId
  const body: rc4_3.Rc43ScopeInput = {
    user_id: user,
    department_id: department,
    project_id: where === 'here' ? projectId : null,
  }
  return (
    <ActionDialog
      title="Assign a department"
      subtitle="The person will see and prepare only the departments assigned to them."
      intent={`dept-scope-add-${user}-${department}-${where}`}
      body={body}
      canConfirm={
        Boolean(user && department) && !self && (where === 'here' || reason.trim().length >= 3)
      }
      confirmLabel={where === 'all' ? 'Assign, or send for approval' : 'Confirm'}
      run={async (key) => {
        try {
          return await fpna.scope.create(projectId, key, body)
        } catch (e) {
          // An organization-wide row needs a second person: it becomes a request that a different person decides.
          if (!approvalRequired(e)) throw e
          return fpna.directory.request(projectId, `${key}-req`, {
            user_id: user,
            department_id: department,
            project_id: null,
            reason: reason.trim() || 'Organization-wide access',
          })
        }
      }}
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
        value={department}
        onChange={(id) => setDepartment(id)}
      />
      <FormField label="Applies to">
        <NamedSelect
          options={[
            { id: 'here', label: `Only ${projectName}` },
            { id: 'all', label: 'Every project' },
          ]}
          value={where}
          onChange={(v) => setWhere(v as 'all' | 'here')}
        />
      </FormField>
      {where === 'all' && (
        <FormField label="Reason (an organization-wide change waits for a second person)" required>
          <Textarea maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FormField>
      )}
      {self && (
        <p role="alert" className="text-body text-danger">
          You cannot change your own financial access.
        </p>
      )}
      <p className="text-caption text-foreground-muted">
        An assignment opens a department to the person. It does not give them the screens that
        combine departments; those need the all-departments grant on their role, which no screen
        here sets.
      </p>
    </ActionDialog>
  )
}
