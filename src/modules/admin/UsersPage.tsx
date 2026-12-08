import { useEffect, useMemo, useState } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { useCan, useIsOrgAdmin } from '@shared/auth/useCan'
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Chip,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  useToast,
} from '@shared/components'
import { fmtDayTime } from '@shared/utils/format'
import { roleOptionLabel, type AccessCatalogue, type ModuleId, type ModuleRoles } from './api'
import { permissionLabel } from './config'
import {
  accessCatalogue,
  adminUsers,
  inviteUser,
  deleteUser,
  loadCatalogue,
  loadUsers,
  resendInvitation,
  revokeInvitation,
  updateUser,
  type AdminUser,
  type UserChange,
  type UserStatus,
} from './users'

const STATUSES: readonly ('All' | UserStatus)[] = ['All', 'Active', 'Invited', 'Suspended']
const TONE = { Active: 'success', Invited: 'info', Suspended: 'danger' } as const
const NO_ACCESS = 'No access'
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type CatalogueModule = AccessCatalogue['modules'][number]

/** Pre-defined roles first, then custom ones, each in the catalogue's order. */
const orderedRoles = (module: CatalogueModule) => [
  ...module.roles.filter((r) => !r.custom),
  ...module.roles.filter((r) => r.custom),
]

/** The role's label in a module, the key itself if the catalogue does not know it, or "No access". */
const roleLabel = (module: CatalogueModule, key: string | undefined): string =>
  key ? (module.roles.find((r) => r.key === key)?.label ?? key) : NO_ACCESS

/**
 * "Org admin" plus one role dropdown per module enabled for the company: the pre-defined roles, then
 * the custom ones (marked "(custom)"). Under each dropdown, what the chosen role is for and the
 * permissions it holds (read-only here; custom roles are edited on the Roles page).
 */
function AccessFields({
  modules,
  roles,
  onRoles,
  orgAdmin,
  onOrgAdmin,
}: {
  modules: readonly CatalogueModule[]
  roles: ModuleRoles
  onRoles: (next: ModuleRoles) => void
  orgAdmin: boolean
  onOrgAdmin: (next: boolean) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Checkbox
          label="Org admin"
          checked={orgAdmin}
          onChange={(e) => onOrgAdmin(e.target.checked)}
        />
        <p className="mt-1 text-caption text-foreground-muted">
          Manages users, the audit log and branding. It does not open any module by itself.
        </p>
      </div>
      {modules.length === 0 && (
        <p className="text-caption text-foreground-muted">
          Your company has no modules yet, so there are no module roles to give.
        </p>
      )}
      {modules.map((m) => {
        const chosen = m.roles.find((r) => r.key === roles[m.id])
        return (
          <div key={m.id} className="flex flex-col gap-2">
            <FormField label={`${m.label} role`}>
              <Select
                aria-label={`${m.label} role`}
                options={[NO_ACCESS, ...orderedRoles(m).map(roleOptionLabel)]}
                value={chosen ? roleOptionLabel(chosen) : NO_ACCESS}
                onChange={(e) => {
                  const next = { ...roles }
                  const role = m.roles.find((r) => roleOptionLabel(r) === e.target.value)
                  if (role) next[m.id] = role.key
                  else delete next[m.id]
                  onRoles(next)
                }}
              />
            </FormField>
            {chosen && (
              <div className="rounded-control border border-line bg-canvas p-3">
                {chosen.description && (
                  <p className="text-caption text-foreground-body">{chosen.description}</p>
                )}
                <p className="mt-2 text-label font-medium text-foreground-muted uppercase">
                  What this role can do
                </p>
                <ul
                  aria-label={`${chosen.label} permissions`}
                  className="thin-scroll mt-1 flex max-h-[140px] flex-col gap-[2px] overflow-y-auto text-caption text-foreground-body"
                >
                  {chosen.permissions.map((p) => (
                    <li key={p}>{permissionLabel(p)}</li>
                  ))}
                  {chosen.permissions.length === 0 && <li>No permissions</li>}
                </ul>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** What an invitation to one module or project is for. */
const invitationTarget = (scope: string): string =>
  ({ crm: 'CRM access only', hrms: 'HRMS access only', project: 'One project only' })[scope] ??
  'Limited access'

function InviteModal({
  open,
  modules,
  onClose,
  onInvite,
}: {
  open: boolean
  modules: readonly CatalogueModule[]
  onClose: () => void
  onInvite: (email: string, name: string, orgAdmin: boolean, roles: ModuleRoles) => void
}) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [orgAdmin, setOrgAdmin] = useState(false)
  const [roles, setRoles] = useState<ModuleRoles>({})
  const valid = EMAIL.test(email.trim())
  const reset = () => {
    setEmail('')
    setName('')
    setOrgAdmin(false)
    setRoles({})
  }
  return (
    <Modal open={open} title="Invite a person" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <FormField label="Name (optional)">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <FormField label="Email">
          <Input
            type="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </FormField>
        <AccessFields
          modules={modules}
          roles={roles}
          onRoles={setRoles}
          orgAdmin={orgAdmin}
          onOrgAdmin={setOrgAdmin}
        />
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
              onInvite(email, name, orgAdmin, roles)
              reset()
            }}
          >
            Send invitation
          </Button>
        </div>
      </div>
    </Modal>
  )
}

/** Change a person's module roles and org admin, suspend / reactivate them, or delete them. */
function EditModal({
  user,
  modules,
  onClose,
  onSave,
  onDelete,
}: {
  user: AdminUser
  modules: readonly CatalogueModule[]
  onClose: () => void
  onSave: (change: UserChange) => void
  onDelete: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [orgAdmin, setOrgAdmin] = useState(user.isOrgAdmin)
  const [roles, setRoles] = useState<ModuleRoles>(user.moduleRoles)

  // Send only what changed: `null` takes a module away, a key left out stays as it is.
  const change: UserChange = {}
  if (orgAdmin !== user.isOrgAdmin) change.isOrgAdmin = orgAdmin
  const moduleRoles: Partial<Record<ModuleId, string | null>> = {}
  for (const m of modules) {
    if ((roles[m.id] ?? null) !== (user.moduleRoles[m.id] ?? null)) {
      moduleRoles[m.id] = roles[m.id] ?? null
    }
  }
  if (Object.keys(moduleRoles).length > 0) change.moduleRoles = moduleRoles
  const dirty = Object.keys(change).length > 0

  if (confirmDelete) {
    return (
      <Modal open title={`Delete ${user.name}?`} subtitle={user.email} onClose={onClose}>
        <div className="flex flex-col gap-4">
          <p className="text-body text-foreground-ink">
            They lose access at once and can no longer sign in to this organization. What they did
            stays in the audit log. This cannot be undone; to keep their account but stop access,
            suspend them instead.
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirmDelete(false)}>Back</Button>
            <Button variant="danger" onClick={onDelete}>
              Delete user
            </Button>
          </div>
        </div>
      </Modal>
    )
  }

  return (
    <Modal open title={`Edit ${user.name}`} subtitle={user.email} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <AccessFields
          modules={modules}
          roles={roles}
          onRoles={setRoles}
          orgAdmin={orgAdmin}
          onOrgAdmin={setOrgAdmin}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {user.status === 'Suspended' ? (
              <Button onClick={() => onSave({ status: 'active' })}>Reactivate</Button>
            ) : (
              <Button onClick={() => onSave({ status: 'suspended' })}>Suspend</Button>
            )}
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </div>
          <div className="flex gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!dirty} onClick={() => onSave(change)}>
              Save changes
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

/**
 * Users & access: everyone in the organization and their pending invitations, with the role each
 * holds in every module enabled for the company. Roles themselves are made on the Roles page.
 */
export default function UsersPage() {
  const toast = useToast()
  const users = adminUsers.use()
  const { modules } = accessCatalogue.use()
  const orgAdmin = useIsOrgAdmin()
  const canInvite = useCan('users:invite') || orgAdmin
  const canManage = useCan('users:manage') || orgAdmin
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<(typeof STATUSES)[number]>('All')
  const [inviting, setInviting] = useState(false)
  const [editing, setEditing] = useState<AdminUser | null>(null)

  useEffect(() => {
    loadUsers().catch(() => toast('Could not load users'))
    loadCatalogue().catch(() => toast('Could not load the module roles'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Run an admin action; the server decides whether it is allowed and says why if not. */
  const run = (action: () => Promise<void>, done?: string) =>
    action().then(
      () => done && toast(done),
      (error: unknown) => toast(error instanceof Error ? error.message : 'Something went wrong'),
    )

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return users.filter((u) => {
      if (needle && !`${u.name} ${u.email}`.toLowerCase().includes(needle)) return false
      return status === 'All' || u.status === status
    })
  }, [users, q, status])

  const rowActions = (u: AdminUser) => {
    if (u.kind === 'invitation') {
      if (!canInvite) return null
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
    if (!canManage) return null
    return (
      <Button aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
        Edit
      </Button>
    )
  }

  const headers = ['User', 'Status', ...modules.map((m) => m.label), 'Last active', '']

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Admin"
        title="Users & access"
        subtitle={`${users.length} people. Each person gets one pre-defined role in every module your company has. Changes are recorded in the audit log.`}
        actions={
          canInvite ? (
            <Button variant="primary" onClick={() => setInviting(true)}>
              <UserPlus size={14} className="mr-2" /> Invite person
            </Button>
          ) : undefined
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
                {headers.map((h, i) => (
                  <th key={`${h}-${i}`} className="border-b border-line px-4 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={`${u.kind}-${u.id}`} className="border-b border-line">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} size={34} className="bg-pale text-brand" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-subheading">{u.name}</span>
                          {u.isOrgAdmin && <Badge tone="dark">Org admin</Badge>}
                        </div>
                        <div className="truncate text-caption text-foreground-muted">{u.email}</div>
                        {u.scopedTo && (
                          // An invitation to one module or project (from those screens).
                          <div className="text-caption text-foreground-muted">
                            {invitationTarget(u.scopedTo)}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={TONE[u.status]}>{u.status}</Badge>
                  </td>
                  {modules.map((m) => {
                    const label = roleLabel(m, u.moduleRoles[m.id])
                    return (
                      <td
                        key={m.id}
                        className={
                          label === NO_ACCESS
                            ? 'px-4 py-3 whitespace-nowrap text-foreground-muted'
                            : 'px-4 py-3 whitespace-nowrap'
                        }
                      >
                        {label}
                      </td>
                    )
                  })}
                  <td className="px-4 py-3 whitespace-nowrap text-foreground-muted">
                    {u.kind === 'invitation'
                      ? 'Invited'
                      : u.lastActive
                        ? fmtDayTime(u.lastActive)
                        : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right">{rowActions(u)}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={headers.length}
                    className="px-4 py-10 text-center text-foreground-muted"
                  >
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
        modules={modules}
        onClose={() => setInviting(false)}
        onInvite={(email, name, isOrgAdmin, moduleRoles) => {
          setInviting(false)
          void run(() => inviteUser({ email, name, isOrgAdmin, moduleRoles }), 'Invitation sent')
        }}
      />
      {editing && (
        <EditModal
          key={editing.id}
          user={editing}
          modules={modules}
          onClose={() => setEditing(null)}
          onSave={(change) => {
            const user = editing
            setEditing(null)
            const done =
              change.status === 'suspended'
                ? `${user.name} suspended`
                : change.status === 'active'
                  ? `${user.name} reactivated`
                  : 'Access updated'
            void run(() => updateUser(user, change), done)
          }}
          onDelete={() => {
            const user = editing
            setEditing(null)
            void run(() => deleteUser(user.id), `${user.name} deleted`)
          }}
        />
      )}
    </div>
  )
}
