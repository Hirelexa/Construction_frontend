import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { Avatar, Badge, Button, Card, Chip, PageHeader, Select, useToast } from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import ConfirmRoleChange, { type PendingRoleChange } from './access/ConfirmRoleChange'
import InviteModal from './access/InviteModal'
import { siteConfig } from './config'
import {
  adminUsers,
  inviteUser,
  resendInvitation,
  revokeInvitation,
  setUserRole,
  setUserStatus,
  type AdminUser,
  type UserStatus,
} from './users'
import { useAdminRoles, useAdminUsers } from './useAdminData'

const STATUSES: readonly ('All' | UserStatus)[] = ['All', 'Active', 'Invited', 'Suspended']
const TONE = { Active: 'success', Invited: 'info', Suspended: 'danger' } as const
const UNASSIGNED = 'Unassigned'

/** What an invitation without an organization role is for, from the name the server gives it. */
const invitationTarget = (scope: string): string =>
  ({ crm: 'CRM access only', hrms: 'HRMS access only', project: 'One project only' })[scope] ??
  'Limited access'

export default function UsersPage() {
  const toast = useToast()
  const users = adminUsers.use()
  const { roles } = siteConfig.use()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('All roles')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('All')
  const [inviting, setInviting] = useState(false)
  const [pending, setPending] = useState<PendingRoleChange | null>(null)

  const loadedUsers = useAdminUsers()
  useAdminRoles()
  const usersFailed = loadedUsers.error !== undefined
  useEffect(() => {
    if (usersFailed) toast('Could not load users')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usersFailed])

  /** Run an admin action; the server decides whether it is allowed and says why if not. */
  const run = (action: () => Promise<void>, done?: string) =>
    action().then(
      () => done && toast(done),
      (error: unknown) => toast(error instanceof Error ? error.message : 'Something went wrong'),
    )

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? UNASSIGNED
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return users.filter((u) => {
      if (needle && !`${u.name} ${u.email}`.toLowerCase().includes(needle)) return false
      if (role !== 'All roles' && roleName(u.roleId) !== role) return false
      return status === 'All' || u.status === status
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, roles, q, role, status])

  const rowActions = (u: AdminUser) => {
    if (u.kind === 'invitation') {
      return (
        <div className="flex justify-end gap-2">
          <Button onClick={() => run(() => resendInvitation(u.id), 'Invitation sent again')}>
            Resend
          </Button>
          <Button onClick={() => run(() => revokeInvitation(u.id), 'Invitation revoked')}>
            Revoke
          </Button>
        </div>
      )
    }
    if (u.status === 'Active') {
      return <Button onClick={() => run(() => setUserStatus(u, 'Suspended'))}>Suspend</Button>
    }
    if (u.status === 'Suspended') {
      return <Button onClick={() => run(() => setUserStatus(u, 'Active'))}>Reactivate</Button>
    }
    return null
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Users"
        subtitle={`${users.length} people across ${roles.length} roles. Changes here are recorded in the audit log.`}
        actions={
          <Button variant="primary" onClick={() => setInviting(true)}>
            <UserPlus size={14} className="mr-2" /> Invite person
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search size={14} className="absolute top-[12px] left-3 text-foreground-muted" />
          <input
            aria-label="Search users"
            placeholder="Name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-[38px] w-[240px] rounded-control border border-line-input bg-surface pr-3 pl-8 text-input outline-none focus:border-brand"
          />
        </label>
        <div className="w-[160px]">
          <Select
            aria-label="Filter by role"
            options={['All roles', ...roles.map((r) => r.name)]}
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </div>
        {STATUSES.map((s) => (
          <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
            {s}
          </Chip>
        ))}
      </div>

      <Card padded={false} className="overflow-hidden">
        <div className="thin-scroll overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-body">
            <thead>
              <tr className="text-label uppercase text-foreground-muted">
                {['User', 'Role', 'Status', 'Projects', 'Last active', ''].map((h) => (
                  <th key={h} className="border-b border-line px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => {
                const current = roleName(u.roleId)
                const names = roles.map((r) => r.name)
                return (
                  <tr key={`${u.kind}-${u.id}`} className="border-b border-line">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={u.name} size={34} className="bg-pale text-brand" />
                        <div className="min-w-0">
                          <div className="truncate text-subheading">{u.name}</div>
                          <div className="truncate text-caption text-foreground-muted">
                            {u.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {u.scopedTo ? (
                        // An invitation to one module or project has no organization role.
                        <span className="text-body">{invitationTarget(u.scopedTo)}</span>
                      ) : (
                        <div className="w-[190px]">
                          <Select
                            aria-label={`Role for ${u.name}`}
                            disabled={u.kind === 'invitation'}
                            options={current === UNASSIGNED ? [UNASSIGNED, ...names] : names}
                            value={current}
                            onChange={(e) => {
                              // Nothing changes until it is confirmed in the dialog.
                              const next = roles.find((r) => r.name === e.target.value)
                              if (next && next.id !== u.roleId)
                                setPending({
                                  person: u.name,
                                  from: current,
                                  to: next.name,
                                  where: 'the organization',
                                  apply: () =>
                                    void run(() => setUserRole(u, next.id), 'Role changed'),
                                })
                            }}
                          />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={TONE[u.status]}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{u.projects}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground-muted">
                      {u.lastActive ? fmtDayTime(u.lastActive) : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-right">{rowActions(u)}</td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-foreground-muted">
                    No users match
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-caption text-foreground-muted">
        {filtered.length} of {users.length} users
      </p>

      <ConfirmRoleChange pending={pending} onClose={() => setPending(null)} />

      <InviteModal
        open={inviting}
        onClose={() => setInviting(false)}
        onInvite={(email, name, grant) => {
          setInviting(false)
          void run(() => inviteUser(email, name, grant), 'Invitation sent')
        }}
      />
    </div>
  )
}
