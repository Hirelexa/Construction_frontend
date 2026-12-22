import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Copy, Lock, Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  Text,
  Textarea,
  useToast,
} from '@shared/components'
import { cn } from '@shared/utils/cn'
import { usePermissionCatalogue } from './usePermissionCatalogue'
import {
  ALL_KEYS,
  MODULE_GROUPS,
  MODULES,
  countGranted,
  grantsFrom,
  loadSiteConfig,
  permissionKey,
  saveSiteConfig,
  siteConfig,
  type ModuleDef,
  type ModuleGroup,
  type Role,
  type SiteConfig,
} from './config'
import Switch from './Switch'
import { adminUsers, loadUsers } from './users'

const BLANK = 'Blank (no permissions)'

function AddRoleModal({
  open,
  onClose,
  roles,
  onCreate,
}: {
  open: boolean
  onClose: () => void
  roles: readonly Role[]
  onCreate: (name: string, description: string, copyFrom: Role | undefined) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [from, setFrom] = useState(BLANK)
  const trimmed = name.trim()
  const taken = roles.some((r) => r.name.toLowerCase() === trimmed.toLowerCase())
  const error = taken ? 'A role with this name already exists' : undefined

  const close = () => {
    setName('')
    setDescription('')
    setFrom(BLANK)
    onClose()
  }
  return (
    <Modal
      open={open}
      onClose={close}
      title="Add role"
      subtitle="Create a role, then choose what it can access."
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={!trimmed || taken}
            onClick={() => {
              onCreate(
                trimmed,
                description.trim(),
                roles.find((r) => r.name === from),
              )
              close()
            }}
          >
            Create role
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <FormField label="Role name" required error={error}>
          <Input
            autoFocus
            value={name}
            placeholder="e.g. Site engineer"
            onChange={(e) => setName(e.target.value)}
          />
        </FormField>
        <FormField label="Description">
          <Textarea
            value={description}
            placeholder="What is this role for?"
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <FormField label="Start from">
          <Select
            aria-label="Start from"
            options={[BLANK, ...roles.map((r) => r.name)]}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </FormField>
      </div>
    </Modal>
  )
}

function PermissionCard({
  module,
  role,
  catalogue,
  onToggle,
  onToggleAll,
}: {
  module: ModuleDef
  role: Role
  catalogue: ReturnType<typeof usePermissionCatalogue>
  onToggle: (key: string, next: boolean) => void
  onToggleAll: (module: ModuleDef, next: boolean) => void
}) {
  const keys = module.permissions.map((p) => permissionKey(module.id, p.id))
  const granted = keys.filter((k) => role.grants[k]).length
  const locked = Boolean(role.system)
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-heading">{module.label}</h3>
          <p className="text-caption text-foreground-muted">{module.summary}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={granted === 0 ? 'neutral' : 'info'}>
            {granted} of {keys.length}
          </Badge>
          <Switch
            label={`All ${module.label} permissions`}
            checked={granted === keys.length}
            disabled={locked}
            onChange={(next) => onToggleAll(module, next)}
          />
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-line border-t border-line">
        {module.permissions.map((p) => {
          const key = permissionKey(module.id, p.id)
          return (
            <li key={key} className="flex items-center justify-between gap-3 py-2">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-body text-foreground-ink">
                  {p.label}
                  {catalogue?.get(key)?.sensitive && (
                    <Badge
                      tone="warning"
                      title="Sensitive: keep the person who prepares apart from the person who approves"
                    >
                      Sensitive
                    </Badge>
                  )}
                </div>
                <div
                  className="text-caption text-foreground-muted"
                  title={catalogue?.get(key)?.description}
                >
                  {p.hint}
                </div>
              </div>
              <Switch
                label={`${module.label}: ${p.label}`}
                checked={Boolean(role.grants[key])}
                disabled={locked}
                onChange={(next) => onToggle(key, next)}
              />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export default function SiteConfigurationPage() {
  const toast = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawGroup = searchParams.get('group')
  const group: 'all' | ModuleGroup =
    rawGroup === 'crm' || rawGroup === 'hrms' || rawGroup === 'platform' ? rawGroup : 'all'
  const setGroup = (next: 'all' | ModuleGroup) => {
    const params = new URLSearchParams(searchParams)
    if (next === 'all') params.delete('group')
    else params.set('group', next)
    setSearchParams(params, { replace: true })
  }
  const catalogue = usePermissionCatalogue()
  const notOffered = catalogue ? [...catalogue.keys()].filter((k) => !ALL_KEYS.includes(k)) : []
  const saved = siteConfig.use()
  // Edits are kept apart from what the server holds, so a reload or a save shows the real state.
  const [edits, setEdits] = useState<SiteConfig | null>(null)
  const draft = edits ?? saved
  const setDraft = (next: SiteConfig | ((d: SiteConfig) => SiteConfig)) =>
    setEdits((prev) => (typeof next === 'function' ? next(prev ?? saved) : next))
  const [roleId, setRoleId] = useState(saved.roles[0]?.id ?? '')
  const [adding, setAdding] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    loadSiteConfig().catch(() => setLoadError('Could not load roles. Try again.'))
    loadUsers().catch(() => undefined)
  }, [])

  const users = adminUsers.use()
  const counts = useMemo(() => {
    const out: Record<string, number> = {}
    users.forEach((u) => (out[u.roleId] = (out[u.roleId] ?? 0) + 1))
    return out
  }, [users])

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])
  const role = draft.roles.find((r) => r.id === roleId) ?? draft.roles[0]

  // HRMS access comes only from HRMS roles (Module access → HRMS): HRMS switches on an
  // organization role would grant nothing and the role would never appear in HRMS, so they are
  // not offered here. Whatever a role already holds is kept as it is.
  const visibleModules = useMemo(
    () =>
      (group === 'all' ? MODULES : MODULES.filter((m) => m.group === group)).filter(
        (m) => m.group !== 'hrms',
      ),
    [group],
  )

  const patchRole = (id: string, fn: (r: Role) => Role) =>
    setDraft((d) => ({ ...d, roles: d.roles.map((r) => (r.id === id ? fn(r) : r)) }))
  const toggle = (key: string, next: boolean) =>
    patchRole(role.id, (r) => ({ ...r, grants: { ...r.grants, [key]: next } }))
  const toggleAll = (module: ModuleDef, next: boolean) =>
    patchRole(role.id, (r) => ({
      ...r,
      grants: {
        ...r.grants,
        ...Object.fromEntries(
          module.permissions.map((p) => [permissionKey(module.id, p.id), next]),
        ),
      },
    }))

  const addRole = (name: string, description: string, copyFrom: Role | undefined) => {
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`
    const grants = copyFrom ? { ...copyFrom.grants } : grantsFrom(() => false)
    setDraft((d) => ({ ...d, roles: [...d.roles, { id, name, description, grants }] }))
    setRoleId(id)
  }
  const duplicate = (source: Role) => addRole(`${source.name} copy`, source.description, source)
  const remove = (id: string) => {
    const rest = draft.roles.filter((r) => r.id !== id)
    setDraft({ ...draft, roles: rest })
    setRoleId(rest[0]?.id ?? '')
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Roles & permissions"
        subtitle="Create roles and switch each permission, or a whole module, on or off for a role. Changes apply once you save."
      />

      {loadError && (
        <p role="alert" className="text-body text-danger">
          {loadError}
        </p>
      )}

      {role && (
        <div className="grid items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <Card padded={false} className="overflow-hidden">
            <ul aria-label="Roles" className="divide-y divide-line">
              {draft.roles.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setRoleId(r.id)}
                    aria-current={r.id === role.id}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-hover',
                      r.id === role.id && 'bg-pale',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 text-subheading">
                        <span className="truncate">{r.name}</span>
                        {r.system && <Lock size={12} className="text-foreground-muted" />}
                      </span>
                      <span className="block text-caption text-foreground-muted">
                        {r.userCount ?? counts[r.id] ?? 0} members · {countGranted(r)} of{' '}
                        {ALL_KEYS.length}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="border-t border-line p-3">
              <Button className="w-full" onClick={() => setAdding(true)}>
                <Plus size={14} className="mr-2" /> Add role
              </Button>
            </div>
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {role.system ? (
                  <h2 className="flex items-center gap-2 text-heading">
                    {role.name} <Badge tone="dark">System role</Badge>
                  </h2>
                ) : (
                  <Input
                    aria-label="Role name"
                    value={role.name}
                    onChange={(e) => patchRole(role.id, (r) => ({ ...r, name: e.target.value }))}
                    className="max-w-[320px] font-semibold"
                  />
                )}
                <p className="mt-1 text-caption text-foreground-muted">
                  {role.description || 'No description'}
                </p>
                {role.system && (
                  <p className="mt-1 text-caption text-foreground-muted">
                    Locked: the administrator role always has every permission.
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <Button onClick={() => duplicate(role)}>
                  <Copy size={13} className="mr-2" /> Duplicate
                </Button>
                {!role.system && (
                  <Button onClick={() => remove(role.id)}>
                    <Trash2 size={13} className="mr-2" /> Delete
                  </Button>
                )}
              </div>
            </Card>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Module permission groups"
                className="flex flex-wrap gap-2"
              >
                {MODULE_GROUPS.map((item) => (
                  <Button
                    key={item.id}
                    size="sm"
                    role="tab"
                    aria-selected={group === item.id}
                    variant={group === item.id ? 'primary' : 'outline'}
                    onClick={() => setGroup(item.id)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              <Text variant="caption">
                {visibleModules.length} {visibleModules.length === 1 ? 'module' : 'modules'} shown
              </Text>
            </div>

            {visibleModules.length === 0 ? (
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Text variant="cardTitle">HRMS roles are set in Module access</Text>
                  <Badge tone="info">HRMS</Badge>
                </div>
                <Text variant="body">
                  HRMS has its own roles: the built-in HR Manager, Site Manager, Contractor and
                  Employee, plus any custom HRMS roles you create. Make and edit them in Module
                  access → HRMS. Those are the roles HRMS offers when you add an employee or invite
                  someone. The roles on this page are organization roles and do not give HRMS
                  access.
                </Text>
                <div className="flex flex-wrap gap-2">
                  <Link to="/admin/module-access?module=hrms">
                    <Button size="sm" variant="primary">
                      Open HRMS roles
                    </Button>
                  </Link>
                  <Button size="sm" onClick={() => setGroup('crm')}>
                    View CRM permissions
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {notOffered.length > 0 && (
                  <p
                    role="status"
                    className="rounded-control bg-warning-soft px-3 py-2 text-caption xl:col-span-2"
                  >
                    The server lists permissions this screen does not offer yet:{' '}
                    {notOffered.join(', ')}.
                  </p>
                )}
                {visibleModules.map((m) => (
                  <PermissionCard
                    key={m.id}
                    module={m}
                    role={role}
                    catalogue={catalogue}
                    onToggle={toggle}
                    onToggleAll={toggleAll}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <AddRoleModal
        open={adding}
        onClose={() => setAdding(false)}
        roles={draft.roles}
        onCreate={addRole}
      />

      {dirty && (
        <div
          role="region"
          aria-label="Unsaved changes"
          className="sticky bottom-4 z-20 ml-auto flex w-fit items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-lg"
        >
          <Badge tone="warning">Unsaved changes</Badge>
          <Button onClick={() => setDraft(saved)}>Discard</Button>
          <Button
            variant="primary"
            onClick={() => {
              saveSiteConfig(draft).then(
                () => {
                  setEdits(null)
                  toast('Site configuration saved')
                },
                (error: unknown) =>
                  toast(error instanceof Error ? error.message : 'Could not save the changes'),
              )
            }}
          >
            Save changes
          </Button>
        </div>
      )}
    </div>
  )
}
