import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Badge, Button, DataTable, FormField } from '@shared/components'
import { fpna, type rc4_3 } from '@shared/api/planning'
import { NamedSelect, QueryBoundary, useRc2Query } from '@shared/planning'
import { useSession } from '@shared/auth/session'
import { useFpna } from '../fpnaState'
import { LookupField } from '../LookupField'
import ActionDialog from '../../spcf/ActionDialog'
import { Panel } from '../ui'

/**
 * S27 Department access (RC4.3). A department limit is one row: a person, a department, and optionally one
 * project. A person with no row is NOT limited (today's behaviour); a person whose rows are all for other
 * projects sees nothing on this one; a person holding the all-departments grant is never limited. What the
 * limit means for a screen is decided by the server, and this screen shows only what the server says: your own
 * limit (the authoritative answer) and the rows of the people you look up. It does not work out anyone else's
 * effective access from the grants of their role, because the backend does not publish that.
 */
export default function DepartmentAccess() {
  const { projectId, projectName, can, limit } = useFpna()
  const me = useSession()
  const manage = can('fpna_setup:manage')
  const [person, setPerson] = useState('')
  const [personName, setPersonName] = useState('')
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<rc4_3.Rc43Scope | null>(null)
  const rows = useRc2Query(`fpna-dept-scopes:${projectId}:${person}`, () =>
    fpna.scope.list(projectId, person ? { user_id: person } : {}),
  )
  const people = useRc2Query(`fpna-dept-people:${projectId}`, () =>
    fpna.lookups(projectId, { kind: 'user', limit: 100 }),
  )
  const departments = useRc2Query(`fpna-dept-names:${projectId}`, () =>
    fpna.lookups(projectId, { kind: 'department', limit: 100 }),
  )
  const nameOfPerson = (id: string) =>
    people.status === 'ready'
      ? (people.data.items.find((o) => o.id === id)?.label ?? 'A colleague')
      : 'A colleague'
  const nameOfDepartment = (id: string) =>
    departments.status === 'ready'
      ? (departments.data.items.find((o) => o.id === id)?.label ?? 'A department')
      : 'A department'
  const myId = me?.id ?? ''
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Your own access on this project">
        <p className="text-body">
          {limit.limited ? (
            <>
              You are <span className="font-medium">limited</span> to{' '}
              {limit.departments.map((d) => d.name).join(', ')}.
            </>
          ) : limit.all_departments_grant ? (
            <>
              <Badge tone="warning">All departments</Badge> You hold the all-departments grant: a
              department limit never applies to you.
            </>
          ) : (
            <>
              <Badge tone="warning">Not limited</Badge> No department limit is set for you, so you
              see every department on this project.
            </>
          )}
        </p>
      </Panel>
      <Panel
        title="Department limits"
        actions={
          manage ? (
            <Button size="sm" variant="primary" onClick={() => setAdding(true)}>
              <Plus size={14} aria-hidden="true" /> Add a limit
            </Button>
          ) : undefined
        }
      >
        <div className="mb-3 max-w-md">
          <LookupField
            kind="user"
            label="Look up a person"
            value={person}
            onChange={(id, name) => {
              setPerson(id)
              setPersonName(name ?? '')
            }}
          />
          {person && (
            <button
              className="mt-1 text-caption text-brand hover:underline"
              onClick={() => setPerson('')}
            >
              Show everyone
            </button>
          )}
        </div>
        <p className="mb-3 text-caption text-foreground-muted">
          A person with no row here is not limited. A limit narrows a person to the departments
          listed; if several rows exist for one person, all of them apply. A row for one project
          limits the person on that project only.
        </p>
        <QueryBoundary
          query={rows}
          what="Department limits"
          operations={['rc43ListDepartmentScopes']}
          isEmpty={(d) => d.items.length === 0}
          emptyTitle={
            person
              ? `${personName || 'This person'} has no department limit`
              : 'No department limits are set'
          }
          emptyHint="Without a limit a person sees every department they otherwise have access to. The all-departments grant also overrides any limit."
        >
          {(d) => (
            <DataTable
              embedded
              rowKey={(r) => r.id}
              rows={d.items}
              columns={[
                {
                  id: 'p',
                  header: 'Person',
                  render: (r: rc4_3.Rc43Scope) => nameOfPerson(r.user_id),
                },
                {
                  id: 'd',
                  header: 'Limited to department',
                  render: (r: rc4_3.Rc43Scope) => nameOfDepartment(r.department_id),
                },
                {
                  id: 'j',
                  header: 'On project',
                  render: (r: rc4_3.Rc43Scope) => (r.project_id ? projectName : 'Every project'),
                },
                {
                  id: 's',
                  header: 'Status',
                  render: (r: rc4_3.Rc43Scope) => (
                    <Badge tone="info">
                      {r.project_id === null || r.project_id === projectId
                        ? 'Applies here'
                        : 'Another project'}
                    </Badge>
                  ),
                },
                ...(manage
                  ? [
                      {
                        id: 'x',
                        header: '',
                        render: (r: rc4_3.Rc43Scope) =>
                          r.user_id === myId ? (
                            <span className="text-caption text-foreground-muted">
                              Your own limit is changed by someone else
                            </span>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => setRemoving(r)}>
                              <Trash2 size={14} aria-hidden="true" /> Remove
                            </Button>
                          ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </QueryBoundary>
        {person && rows.status === 'ready' && (
          <p className="mt-3 text-body" aria-label="What this means for the person">
            {rows.data.items.length === 0 ? (
              <>
                <Badge tone="warning">Not limited</Badge> {personName || 'This person'} has no row,
                so no department limit applies to them. If their role holds the all-departments
                grant they are never limited either.
              </>
            ) : (
              <>
                Limited on this project to{' '}
                {[
                  ...new Set(
                    rows.data.items
                      .filter((r) => r.project_id === null || r.project_id === projectId)
                      .map((r) => nameOfDepartment(r.department_id)),
                  ),
                ].join(', ') ||
                  'nothing: every row is for another project, so they see nothing here'}
                . The server closes screens that combine departments (forecasts, bank, debt,
                revenue, transfers, closes, audit) to a limited person.
              </>
            )}
          </p>
        )}
        {!manage && (
          <p className="mt-3 text-caption text-foreground-muted">
            Setting or removing a limit needs the financial setup grant.
          </p>
        )}
      </Panel>
      {adding && (
        <AddLimit
          myId={myId}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false)
            rows.reload()
          }}
        />
      )}
      {removing && (
        <ActionDialog
          title="Remove this limit"
          subtitle="The person is no longer limited by this row. If it was their only row, they see every department again."
          intent={`dept-scope-remove-${removing.id}`}
          body={{ id: removing.id }}
          danger
          confirmLabel="Remove"
          run={(key) => fpna.scope.remove(projectId, key, removing.id)}
          onClose={() => setRemoving(null)}
          onDone={() => {
            setRemoving(null)
            rows.reload()
          }}
        >
          <p className="text-body">
            {nameOfPerson(removing.user_id)} · {nameOfDepartment(removing.department_id)} ·{' '}
            {removing.project_id ? projectName : 'every project'}
          </p>
        </ActionDialog>
      )}
    </div>
  )
}

function AddLimit({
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
  const [where, setWhere] = useState<'all' | 'here'>('all')
  const self = user !== '' && user === myId
  const body: rc4_3.Rc43ScopeInput = {
    user_id: user,
    department_id: department,
    project_id: where === 'here' ? projectId : null,
  }
  return (
    <ActionDialog
      title="Add a department limit"
      subtitle="The person will see and prepare only the departments they are limited to."
      intent={`dept-scope-add-${user}-${department}-${where}`}
      body={body}
      canConfirm={Boolean(user && department) && !self}
      run={(key) => fpna.scope.create(projectId, key, body)}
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
            { id: 'all', label: 'Every project' },
            { id: 'here', label: `Only ${projectName}` },
          ]}
          value={where}
          onChange={(v) => setWhere(v as 'all' | 'here')}
        />
      </FormField>
      {self && (
        <p role="alert" className="text-body text-danger">
          You cannot change your own financial access.
        </p>
      )}
      <p className="text-caption text-foreground-muted">
        Adding a limit narrows a person; it never gives access. Someone holding the all-departments
        grant is not narrowed by it.
      </p>
    </ActionDialog>
  )
}
