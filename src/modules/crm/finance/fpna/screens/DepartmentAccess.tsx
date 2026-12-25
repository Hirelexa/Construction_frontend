import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Checkbox,
  DataTable,
  FormField,
  Pagination,
  Textarea,
} from '@shared/components'
import { ApiError, errorMessage } from '@shared/api/client'
import { fpna, type rc4_3, type rc4_3_1, type rc4_final } from '@shared/api/planning'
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
import Rc432Boundary from '../Rc432Boundary'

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
  // RC4 final: the provider passes the whole scope/me answer, including the person's assignments.
  const assignments = limit.assignments ?? []
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Your own access on this project">
        <p className="text-body">
          <Badge tone={MODE[mine].tone}>{MODE[mine].title}</Badge>{' '}
          {mine === 'all'
            ? limit.all_departments_grant
              ? 'Your role holds the all-departments grant. It is a role grant: nothing on this screen narrows or changes it.'
              : 'The server does not limit you to departments on this project.'
            : mine === 'departments'
              ? `You see and prepare only ${limit.departments.map((d) => d.name).join(', ')}.`
              : 'No department is assigned to you on this project.'}
        </p>
        {/* The role grant is not an assignment: assignments are listed separately, whatever the grant says. */}
        <h3 className="mt-3 text-body font-medium">Departments assigned to you</h3>
        {assignments.length === 0 ? (
          <p className="text-body text-foreground-muted">
            {mine === 'all'
              ? 'None. You do not need one: your access comes from your role.'
              : 'No department is assigned to you.'}
          </p>
        ) : (
          <DataTable
            embedded
            rowKey={(a) => `${a.department_id}:${a.coverage}`}
            rows={assignments}
            columns={[
              {
                id: 'd',
                header: 'Department',
                render: (a: rc4_final.Rc43MyAssignment) => a.department_name,
              },
              {
                id: 'c',
                header: 'Applies to',
                render: (a: rc4_final.Rc43MyAssignment) =>
                  a.coverage === 'organization' ? 'Every project' : 'This project',
              },
            ]}
          />
        )}
      </Panel>
      {can('fpna_access:impact') && can('fpna_access:all_departments') && <AccessImpact />}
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

type ImpactRole = rc4_final.Rc432AccessImpactRole
const IMPACT: Record<ImpactRole['impact'], { tone: 'success' | 'info' | 'danger'; text: string }> =
  {
    keeps_all_departments: { tone: 'success', text: 'Keeps every department' },
    limited_to_assignments: { tone: 'info', text: 'Limited to assigned departments' },
    no_department_access: { tone: 'danger', text: 'Sees no department' },
  }
const ORIGIN: Record<ImpactRole['grant_origin'], string> = {
  migration: 'Given by the migration',
  independent: 'Given independently',
  none: 'No grant',
}
const yesNo = (b: boolean) => (b ? 'Yes' : 'No')

/**
 * D-11 access impact (RC4 final, rc432ListAccessImpact). Read-only: per CRM role with an FP&A permission, how many people
 * keep every department, how many are limited to their assignments and how many would see no department, and whether a
 * rollback of the all-departments migration removes the role's grant. The server returns role names and counts only, never
 * a person; every figure is shown as returned. Opened by fpna_access:impact together with the all-departments grant.
 */
function AccessImpact() {
  const { projectId } = useFpna()
  const [affected, setAffected] = useState(false)
  const [rows, setRows] = useState(20)
  const [page, setPage] = useState(1)
  const offset = (page - 1) * rows
  const q = useRc2Query(`fpna-access-impact:${projectId}:${affected}:${rows}:${offset}`, () =>
    fpna.accessImpact.list(projectId, {
      ...(affected ? { affected_only: true } : {}),
      limit: rows,
      offset,
    }),
  )
  // A refusal (403) or a rejected filter (422) is a note in place, like the rest of this screen; anything else, including
  // a route the server does not serve yet, goes through the usual boundary.
  const refusal =
    (q.status === 'denied' || q.status === 'error') &&
    q.error instanceof ApiError &&
    (q.error.status === 403 || q.error.status === 422)
      ? q.error
      : null
  return (
    <Panel title="Access impact">
      <p className="mb-3 text-caption text-foreground-muted">
        What the all-departments rule means for each role: who keeps every department, who is
        limited to the departments assigned to them, and who would see none. Only role names and
        counts are shown. Nothing here changes anyone&apos;s access.
      </p>
      <div className="mb-3">
        <Checkbox
          label="Only roles whose people are limited or see no department"
          checked={affected}
          onChange={(e) => {
            setAffected(e.target.checked)
            setPage(1)
          }}
        />
      </div>
      {refusal ? (
        <p role="status" className="rounded-control bg-warning-soft px-3 py-2 text-caption">
          {refusal.status === 403
            ? `Your role cannot read the access impact: ${errorMessage(refusal)}`
            : `The access impact could not be read: ${errorMessage(refusal)}`}
        </p>
      ) : (
        <Rc432Boundary query={q} what="Access impact" operations={['rc432ListAccessImpact']}>
          {(d) => (
            <>
              <dl className="mb-3 grid grid-cols-2 gap-2 text-caption sm:grid-cols-4 lg:grid-cols-7">
                {(
                  [
                    ['Roles', d.summary.roles],
                    ['People', d.summary.people],
                    ['Keep every department', d.summary.keep_all_departments],
                    ['Limited to assignments', d.summary.limited_to_assignments],
                    ['Without a department', d.summary.without_department],
                    ['Grants removed on rollback', d.summary.grants_removed_on_rollback],
                    ['Grants kept on rollback', d.summary.grants_kept_on_rollback],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-foreground-muted">{k}</dt>
                    <dd className="tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {d.summary.without_department > 0 && (
                <p role="alert" className="mb-3 rounded-control bg-danger-soft px-3 py-2 text-body">
                  {d.summary.without_department === 1
                    ? '1 person would see no department.'
                    : `${d.summary.without_department} people would see no department.`}{' '}
                  Assign them a department, or decide that their role keeps every department.
                </p>
              )}
              {d.items.length === 0 ? (
                <p className="text-body text-foreground-muted">
                  {affected ? 'No role is affected.' : 'No planning roles found.'}
                </p>
              ) : (
                <DataTable
                  embedded
                  rowKey={(r) => r.role_id}
                  rows={d.items}
                  columns={[
                    { id: 'n', header: 'Role', render: (r: ImpactRole) => r.role_name },
                    { id: 'p', header: 'People', render: (r: ImpactRole) => r.people },
                    {
                      id: 'f',
                      header: 'FP&A permissions',
                      width: 220,
                      render: (r: ImpactRole) =>
                        r.fpna_permissions.length ? r.fpna_permissions.join(', ') : '—',
                    },
                    {
                      id: 'g',
                      header: 'All-departments grant',
                      render: (r: ImpactRole) => yesNo(r.has_all_departments_grant),
                    },
                    {
                      id: 'm',
                      header: 'Migration rule grants it',
                      render: (r: ImpactRole) => yesNo(r.migration_rule_grants),
                    },
                    {
                      id: 'o',
                      header: 'Grant origin',
                      render: (r: ImpactRole) => ORIGIN[r.grant_origin] ?? r.grant_origin,
                    },
                    {
                      id: 'r',
                      header: 'Removed on rollback',
                      render: (r: ImpactRole) => yesNo(r.removed_on_rollback),
                    },
                    {
                      id: 'a',
                      header: 'People with an assignment',
                      render: (r: ImpactRole) => r.people_with_assignment,
                    },
                    {
                      id: 'w',
                      header: 'People without a department',
                      render: (r: ImpactRole) => r.people_without_department,
                    },
                    {
                      id: 'i',
                      header: 'Impact',
                      render: (r: ImpactRole) => (
                        <Badge tone={IMPACT[r.impact]?.tone ?? 'neutral'}>
                          {IMPACT[r.impact]?.text ?? r.impact}
                        </Badge>
                      ),
                    },
                  ]}
                />
              )}
              <div className="mt-3">
                <Pagination
                  page={page}
                  rows={rows}
                  total={d.total}
                  onPage={setPage}
                  onRows={(n) => {
                    setRows(Math.min(100, n))
                    setPage(1)
                  }}
                  rowOptions={[20, 50, 100]}
                />
              </div>
            </>
          )}
        </Rc432Boundary>
      )}
    </Panel>
  )
}
