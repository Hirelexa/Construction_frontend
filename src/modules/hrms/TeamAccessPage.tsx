import { useCallback, useEffect, useState } from 'react'
import {
  Avatar,
  Badge,
  Button,
  Card,
  FormField,
  Input,
  PageHeader,
  Select,
  useToast,
} from '@shared/components'
import ConfirmRoleChange, { type PendingRoleChange } from '@modules/admin/access/ConfirmRoleChange'
import ModuleRolesPanel from '@modules/admin/access/ModuleRolesPanel'
import SiteAssignmentsPanel from './SiteAssignmentsPanel'
import { TableShimmer } from './TableShimmer'
import { authedFetch } from '@shared/auth/authedFetch'
import { walkPages } from '@shared/api/pagination'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import {
  loadAccessMembers,
  loadAccessRoles,
  removeAccess,
  setAccessRole,
  setAccessStatus,
  type AccessMember,
  type AccessRole,
  type AccessScope,
} from '@modules/admin/access/accessApi'

const SCOPE: AccessScope = { kind: 'module', module: 'hrms' }
const TONE = { active: 'success', suspended: 'warning', revoked: 'danger' } as const
const LABEL = { active: 'Active', suspended: 'Paused', revoked: 'Revoked' } as const
/** Only the organization's Administrator may give this role; the server refuses it to the HR head. */
const ADMINISTRATOR = 'Administrator'
/** A contractor is invited from the Contractors page, which also picks the company they act for. */
const CONTRACTOR = 'Contractor'

/**
 * Who can open HRMS and the HRMS role each person holds. This is the module head's page (the HR
 * Manager): it manages HRMS people only, never CRM or the organization. The server enforces that;
 * the page just does not offer what it would refuse.
 */
export default function TeamAccessPage() {
  const toast = useToast()
  const canManage = useCan('hrms:access_manage')
  const orgAdmin = useSession()?.isSystemRole === true
  const [roles, setRoles] = useState<AccessRole[]>([])
  const [members, setMembers] = useState<AccessMember[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [roleName, setRoleName] = useState('')
  const [pending, setPending] = useState<PendingRoleChange | null>(null)

  const refresh = useCallback(
    () =>
      Promise.all([
        loadAccessRoles(SCOPE),
        walkPages((limit, offset) => loadAccessMembers(SCOPE, limit, offset)),
      ]).then(
        ([nextRoles, page]) => {
          setRoles(nextRoles)
          setMembers(page.items)
          setProblem(null)
        },
        (error: unknown) => {
          setMembers([])
          setProblem(error instanceof Error ? error.message : 'Could not load access')
        },
      ),
    [],
  )

  useEffect(() => {
    refresh().catch(() => undefined)
  }, [refresh])

  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true)
    try {
      await action()
      toast(done)
      await refresh()
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  // The organization's Administrator may give every HRMS role; the HR Manager every role but
  // Administrator (the server refuses it to them).
  const giveable = roles.filter((r) => orgAdmin || r.name !== ADMINISTRATOR)
  const inviteable = giveable.filter((r) => r.name !== CONTRACTOR)
  const chosen = inviteable.find((r) => r.name === roleName) ?? inviteable[0]
  const valid = email.includes('@') && chosen !== undefined

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="HRMS"
        title="Team access"
        subtitle="Choose who can open HRMS and what they can do there. This covers HRMS only."
      />
      {problem && (
        <p role="alert" className="rounded-control border border-line bg-surface p-3 text-body">
          {problem}
        </p>
      )}
      {members === null ? (
        <TableShimmer
          label="Loading team access"
          columns={[
            { id: 'person', header: 'Person', width: 200, variant: 'double' },
            { id: 'role', header: 'Role in HRMS', width: 160 },
            { id: 'access', header: 'Access', width: 100, variant: 'pill' },
            { id: 'actions', header: '', width: 120 },
          ]}
          rows={4}
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="thin-scroll overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-body">
              <thead>
                <tr className="text-label uppercase text-foreground-muted">
                  {['Person', 'Role in HRMS', 'Access', ''].map((h) => (
                    <th key={h} className="border-b border-line px-4 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const locked = !orgAdmin && m.roleName === ADMINISTRATOR
                  return (
                    <tr key={m.userId} className="border-b border-line">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.name} size={34} className="bg-pale text-brand" />
                          <div className="min-w-0">
                            <div className="truncate text-subheading">{m.name}</div>
                            <div className="truncate text-caption text-foreground-muted">
                              {m.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="w-[190px]">
                          <Select
                            aria-label={`Role of ${m.name} in HRMS`}
                            disabled={!canManage || busy || locked}
                            options={locked ? [m.roleName] : giveable.map((r) => r.name)}
                            value={m.roleName}
                            onChange={(e) => {
                              // Nothing changes until it is confirmed in the dialog.
                              const next = giveable.find((r) => r.name === e.target.value)
                              if (next && next.name !== m.roleName)
                                setPending({
                                  person: m.name,
                                  from: m.roleName,
                                  to: next.name,
                                  where: 'HRMS',
                                  apply: () =>
                                    void run(
                                      () => setAccessRole(SCOPE, m.userId, next.id),
                                      `${m.name} is now ${next.name}`,
                                    ),
                                })
                            }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={TONE[m.status]}>{LABEL[m.status]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage && !locked && (
                          <div className="flex justify-end gap-2">
                            <Button
                              disabled={busy}
                              onClick={() =>
                                run(
                                  () =>
                                    setAccessStatus(
                                      SCOPE,
                                      m.userId,
                                      m.status === 'active' ? 'suspended' : 'active',
                                    ),
                                  m.status === 'active' ? `${m.name} paused` : `${m.name} restored`,
                                )
                              }
                            >
                              {m.status === 'active' ? 'Pause' : 'Restore'}
                            </Button>
                            <Button
                              disabled={busy}
                              aria-label={`Remove ${m.name} from HRMS`}
                              onClick={() =>
                                run(() => removeAccess(SCOPE, m.userId), `${m.name} removed`)
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {members.length === 0 && !problem && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-foreground-muted">
                      Nobody has access to HRMS yet
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {canManage && (
        <Card>
          <h2 className="mb-3 text-subheading">Invite someone to HRMS</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-[260px]">
              <FormField label="Email">
                <Input
                  type="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </FormField>
            </div>
            <div className="w-[200px]">
              <FormField label="Name (optional)">
                <Input value={name} onChange={(e) => setName(e.target.value)} />
              </FormField>
            </div>
            <div className="w-[200px]">
              <FormField label="Role">
                <Select
                  aria-label="Role for the invitation"
                  options={inviteable.map((r) => r.name)}
                  value={chosen?.name ?? ''}
                  onChange={(e) => setRoleName(e.target.value)}
                />
              </FormField>
            </div>
            <Button
              variant="primary"
              disabled={!valid || busy}
              onClick={() => {
                if (!chosen) return
                void run(async () => {
                  await authedFetch('/admin/invitations', {
                    method: 'POST',
                    body: {
                      email: email.trim(),
                      name: name.trim() || undefined,
                      target_type: 'module',
                      target_module_id: 'hrms',
                      module_role_id: chosen.id,
                    },
                  })
                  setEmail('')
                  setName('')
                }, 'Invitation sent')
              }}
            >
              Send invitation
            </Button>
          </div>
          <p className="mt-3 text-caption text-foreground-muted">
            They get an email with a link to set a password and can open HRMS only. To bring in a
            contractor&apos;s staff, invite them from the Contractors page.
          </p>
        </Card>
      )}

      <ConfirmRoleChange pending={pending} busy={busy} onClose={() => setPending(null)} />

      {canManage && <SiteAssignmentsPanel />}

      <ModuleRolesPanel module="hrms" roles={roles} canManage={canManage} onChanged={refresh} />
    </div>
  )
}
