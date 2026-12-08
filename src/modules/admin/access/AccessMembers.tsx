import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  FormField,
  Modal,
  Pagination,
  Select,
  useToast,
} from '@shared/components'
import { adminUsers, loadUsers } from '../users'
import {
  isMissingEndpoint,
  loadAccessMembers,
  loadAccessRoles,
  removeAccess,
  setAccessRole,
  setAccessStatus,
  type AccessMember,
  type AccessRole,
  type AccessScope,
  type AccessStatus,
} from './accessApi'

const TONE = { active: 'success', suspended: 'warning', revoked: 'danger' } as const
const LABEL: Record<AccessStatus, string> = {
  active: 'Active',
  suspended: 'Paused',
  revoked: 'Revoked',
}

/**
 * The people who have access to one scope (a business module, or one project) with the role each
 * holds there, and a form to give someone else access. Every change goes to the server, which
 * decides whether it is allowed and says why if not. Give it a `key` that changes with the scope,
 * so a new scope starts from a clean slate.
 */
export default function AccessMembers({
  scope,
  noun,
  canManage,
  showRoles = true,
}: {
  scope: AccessScope
  /** What the access is to, for the page text: "CRM", "Cedar". */
  noun: string
  canManage: boolean
  /** Hide the read-only list of roles when the page shows them itself (and lets you edit them). */
  showRoles?: boolean
}) {
  const toast = useToast()
  const people = adminUsers.use()
  const [roles, setRoles] = useState<AccessRole[]>([])
  const [members, setMembers] = useState<AccessMember[] | null>(null)
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState(20)
  const [total, setTotal] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const [personLabel, setPersonLabel] = useState('')
  const [roleName, setRoleName] = useState('')
  const [busy, setBusy] = useState(false)
  // A role picked in a row's list waits here until the admin confirms it.
  const [pending, setPending] = useState<{ member: AccessMember; role: AccessRole } | null>(null)

  const scopeKey = scope.kind === 'module' ? `module:${scope.module}` : `project:${scope.projectId}`

  /** Ask the server who has access now; answers are applied only while this scope is on screen. */
  const fetchAccess = useCallback(
    () =>
      Promise.all([loadAccessRoles(scope), loadAccessMembers(scope, rows, (page - 1) * rows)]).then(
        ([nextRoles, nextMembers]) => {
          setRoles(nextRoles)
          setMembers(nextMembers.items)
          setTotal(nextMembers.total)
          if (page > 1 && (page - 1) * rows >= nextMembers.total) {
            setPage(Math.max(1, Math.ceil(nextMembers.total / rows)))
          }
          setProblem(null)
        },
        (error: unknown) => {
          setMembers([])
          setTotal(0)
          setProblem(
            isMissingEndpoint(error)
              ? `The server does not list who has access to ${noun} yet.`
              : error instanceof Error
                ? error.message
                : 'Could not load access',
          )
        },
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeKey, page, rows],
  )

  useEffect(() => {
    fetchAccess().catch(() => undefined)
  }, [fetchAccess])

  useEffect(() => {
    loadUsers().catch(() => undefined)
  }, [scopeKey])

  /** Run a change, then show what the server has now. */
  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await action()
      toast(done)
      await fetchAccess()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const addable = useMemo(() => {
    const have = new Set((members ?? []).map((m) => m.userId))
    return people.filter((u) => u.kind === 'user' && u.status === 'Active' && !have.has(u.id))
  }, [people, members])
  const labelOf = (u: { name: string; email: string }) => `${u.name} (${u.email})`
  const person = addable.find((u) => labelOf(u) === personLabel)
  const role = roles.find((r) => r.name === roleName) ?? roles[0]
  const roleNames = roles.map((r) => r.name)

  return (
    <div className="flex flex-col gap-4">
      {problem && (
        <p role="alert" className="rounded-control border border-line bg-surface p-3 text-body">
          {problem}
        </p>
      )}

      <Card padded={false} className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['Person', `Role in ${noun}`, 'Access', ''].map((h) => (
                  <th key={h} className="border-b border-line px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(members ?? []).map((m) => (
                <tr key={m.userId} className="border-b border-line">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={m.name} size={34} className="bg-pale text-brand" />
                      <div className="min-w-0">
                        <div className="truncate text-subheading">{m.name}</div>
                        <div className="truncate text-caption text-foreground-muted">{m.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="w-[190px]">
                      <Select
                        aria-label={`Role of ${m.name} in ${noun}`}
                        disabled={!canManage || busy || roles.length === 0}
                        options={
                          roles.some((r) => r.id === m.roleId)
                            ? roleNames
                            : [m.roleName || 'Unassigned', ...roleNames]
                        }
                        value={roles.find((r) => r.id === m.roleId)?.name ?? m.roleName}
                        onChange={(e) => {
                          // Nothing changes until the admin confirms it in the dialog below.
                          const next = roles.find((r) => r.name === e.target.value)
                          if (next && next.id !== m.roleId) setPending({ member: m, role: next })
                        }}
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={TONE[m.status]}>{LABEL[m.status]}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && (
                      <div className="flex justify-end gap-2">
                        {m.status === 'active' ? (
                          <Button
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => setAccessStatus(scope, m.userId, 'suspended'),
                                `${m.name} paused`,
                              )
                            }
                          >
                            Pause
                          </Button>
                        ) : (
                          <Button
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => setAccessStatus(scope, m.userId, 'active'),
                                `${m.name} restored`,
                              )
                            }
                          >
                            Restore
                          </Button>
                        )}
                        <Button
                          disabled={busy || m.status === 'revoked'}
                          aria-label={`Remove ${m.name} from ${noun}`}
                          onClick={() =>
                            run(() => removeAccess(scope, m.userId), `${m.name} removed`)
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {members !== null && members.length === 0 && !problem && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-foreground-muted">
                    Nobody has access to {noun} yet
                  </td>
                </tr>
              )}
              {members === null && (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-foreground-muted">
                    Loading…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <Modal
        open={pending !== null}
        title="Change role?"
        onClose={() => setPending(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button onClick={() => setPending(null)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => {
                if (!pending) return
                const { member, role: next } = pending
                setPending(null)
                void run(
                  () => setAccessRole(scope, member.userId, next.id),
                  `${member.name} is now ${next.name}`,
                )
              }}
            >
              Change role
            </Button>
          </div>
        }
      >
        {pending && (
          <p className="text-body">
            Change <strong>{pending.member.name}</strong>&apos;s role in {noun} from{' '}
            <strong>{pending.member.roleName || 'Unassigned'}</strong> to{' '}
            <strong>{pending.role.name}</strong>? What they can do in {noun} changes on their next
            request.
          </p>
        )}
      </Modal>

      {total > 0 && (
        <Pagination
          page={page}
          rows={rows}
          total={total}
          onPage={setPage}
          onRows={(nextRows) => {
            setRows(nextRows)
            setPage(1)
          }}
        />
      )}

      {showRoles && (
        <Card>
          <h2 className="mb-1 text-subheading">Roles in {noun}</h2>
          <p className="mb-3 text-caption text-foreground-muted">
            What each role can do here. These are the roles you can give people above.
          </p>
          {roles.length === 0 ? (
            <p className="text-body text-foreground-muted">No roles to show.</p>
          ) : (
            <ul aria-label={`Roles in ${noun}`} className="flex flex-col gap-2">
              {roles.map((r) => (
                <li
                  key={r.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-control border border-line px-3 py-2"
                >
                  <span className="text-subheading">{r.name}</span>
                  {r.isDefault && <Badge tone="info">Built in</Badge>}
                  <span className="min-w-0 flex-1 text-caption text-foreground-muted">
                    {r.description || 'No description'}
                  </span>
                  <Badge tone="neutral">
                    {r.permissions.length}{' '}
                    {r.permissions.length === 1 ? 'permission' : 'permissions'}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {canManage && (
        <Card>
          <h2 className="mb-3 text-subheading">Give someone access to {noun}</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-[300px]">
              <FormField label="Person">
                <Select
                  aria-label={`Person to add to ${noun}`}
                  placeholder="Choose a person"
                  options={addable.map(labelOf)}
                  value={personLabel}
                  onChange={(e) => setPersonLabel(e.target.value)}
                />
              </FormField>
            </div>
            <div className="w-[200px]">
              <FormField label="Role">
                <Select
                  aria-label={`Role for the new ${noun} member`}
                  options={roleNames}
                  value={role?.name ?? ''}
                  onChange={(e) => setRoleName(e.target.value)}
                />
              </FormField>
            </div>
            <Button
              variant="primary"
              disabled={!person || !role || busy}
              onClick={() => {
                if (!person || !role) return
                setPersonLabel('')
                void run(() => setAccessRole(scope, person.id, role.id), `${person.name} added`)
              }}
            >
              Give access
            </Button>
          </div>
          <p className="mt-3 text-caption text-foreground-muted">
            Only people already in this organization are listed. To bring in someone new, invite
            them from Users and choose where they get access.
          </p>
        </Card>
      )}
    </div>
  )
}
