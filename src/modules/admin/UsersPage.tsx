import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { Avatar, Badge, Button, Card, Chip, PageHeader, Select } from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { siteConfig } from './config'
import { adminUsers, setUserRole, setUserStatus, type UserStatus } from './users'

const STATUSES: readonly ('All' | UserStatus)[] = ['All', 'Active', 'Invited', 'Suspended']
const TONE = { Active: 'success', Invited: 'info', Suspended: 'danger' } as const
const UNASSIGNED = 'Unassigned'

export default function UsersPage() {
  const users = adminUsers.use()
  const { roles } = siteConfig.use()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('All roles')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('All')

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

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Admin"
        title="Users"
        subtitle={`${users.length} people across ${roles.length} roles. Changing a role here is recorded in the audit log.`}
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
        <div className="w-[190px]">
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
          <table className="w-full min-w-[820px] text-left text-body">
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
                  <tr key={u.id} className="border-b border-line">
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
                          options={current === UNASSIGNED ? [UNASSIGNED, ...names] : names}
                          value={current}
                          onChange={(e) => {
                            const next = roles.find((r) => r.name === e.target.value)
                            if (next) setUserRole(u, next.id, current, next.name)
                          }}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={TONE[u.status]}>{u.status}</Badge>
                    </td>
                    <td className="px-4 py-3">{u.projects}</td>
                    <td className="px-4 py-3 text-foreground-muted">
                      {u.lastActive ? fmtDayTime(u.lastActive) : 'Never'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.status === 'Active' && (
                        <Button onClick={() => setUserStatus(u, 'Suspended')}>Suspend</Button>
                      )}
                      {u.status === 'Suspended' && (
                        <Button onClick={() => setUserStatus(u, 'Active')}>Reactivate</Button>
                      )}
                    </td>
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
    </div>
  )
}
