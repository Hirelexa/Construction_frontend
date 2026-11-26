import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Chip,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  useToast,
} from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { loadSiteConfig, siteConfig } from './config'
import {
  adminUsers,
  inviteUser,
  loadUsers,
  resendInvitation,
  revokeInvitation,
  setUserRole,
  setUserStatus,
  type AdminUser,
  type UserStatus,
} from './users'

const STATUSES: readonly ('All' | UserStatus)[] = ['All', 'Active', 'Invited', 'Suspended']
const TONE = { Active: 'success', Invited: 'info', Suspended: 'danger' } as const
const UNASSIGNED = 'Unassigned'

function InviteModal({
  open,
  roles,
  onClose,
  onInvite,
}: {
  open: boolean
  roles: { id: string; name: string }[]
  onClose: () => void
  onInvite: (email: string, roleId: string, name: string) => void
}) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [roleName, setRoleName] = useState('')
  const role = roles.find((r) => r.name === roleName) ?? roles[roles.length - 1]
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && !!role
  return (
    <Modal open={open} title="Invite a person" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <FormField label="Email">
          <Input
            type="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <FormField label="Name (optional)">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Role">
          <Select
            aria-label="Role for the invitation"
            options={roles.map((r) => r.name)}
            value={role?.name ?? ''}
            onChange={(e) => setRoleName(e.target.value)}
          />
        </FormField>
        <p className="text-caption text-foreground-muted">
          They get an email with a link to set a password. The link works once and expires in 7
          days.
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => {
              onInvite(email, role.id, name)
              setEmail('')
              setName('')
            }}
          >
            Send invitation
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default function UsersPage() {
  const toast = useToast()
  const users = adminUsers.use()
  const { roles } = siteConfig.use()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('All roles')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('All')
  const [inviting, setInviting] = useState(false)

  useEffect(() => {
    loadUsers().catch(() => toast('Could not load users'))
    loadSiteConfig().catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
        eyebrow="Admin"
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
                      <div className="w-[190px]">
                        <Select
                          aria-label={`Role for ${u.name}`}
                          disabled={u.kind === 'invitation'}
                          options={current === UNASSIGNED ? [UNASSIGNED, ...names] : names}
                          value={current}
                          onChange={(e) => {
                            const next = roles.find((r) => r.name === e.target.value)
                            if (next) void run(() => setUserRole(u, next.id), 'Role changed')
                          }}
                        />
                      </div>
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

      <InviteModal
        open={inviting}
        roles={roles}
        onClose={() => setInviting(false)}
        onInvite={(email, roleId, name) => {
          setInviting(false)
          void run(() => inviteUser(email, roleId, name), 'Invitation sent')
        }}
      />
    </div>
  )
}
