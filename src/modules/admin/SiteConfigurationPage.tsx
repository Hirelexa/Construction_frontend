import { useMemo, useState } from 'react'
import { Copy, Lock, Plus, Trash2 } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import { cn } from '@shared/utils/cn'
import {
  ALL_KEYS,
  MODULES,
  countGranted,
  grantsFrom,
  permissionKey,
  saveSiteConfig,
  siteConfig,
  type ModuleDef,
  type Role,
  type SiteConfig,
} from './config'
import Switch from './Switch'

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
  siteOn,
  onToggle,
  onToggleAll,
}: {
  module: ModuleDef
  role: Role
  siteOn: boolean
  onToggle: (key: string, next: boolean) => void
  onToggleAll: (module: ModuleDef, next: boolean) => void
}) {
  const keys = module.permissions.map((p) => permissionKey(module.id, p.id))
  const granted = keys.filter((k) => role.grants[k]).length
  const locked = role.system || !siteOn
  return (
    <Card className={cn('flex flex-col gap-3', !siteOn && 'opacity-60')}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-heading">{module.label}</h3>
          <p className="text-caption text-foreground-muted">{module.summary}</p>
        </div>
        <div className="flex items-center gap-2">
          {siteOn ? (
            <Badge tone={granted === 0 ? 'neutral' : 'info'}>
              {granted} of {keys.length}
            </Badge>
          ) : (
            <Badge tone="warning">Off site-wide</Badge>
          )}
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
                <div className="text-body text-foreground-ink">{p.label}</div>
                <div className="text-caption text-foreground-muted">{p.hint}</div>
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
  const saved = siteConfig.use()
  const [draft, setDraft] = useState<SiteConfig>(saved)
  const [tab, setTab] = useState<'roles' | 'modules'>('roles')
  const [roleId, setRoleId] = useState(saved.roles[0]?.id ?? '')
  const [adding, setAdding] = useState(false)

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])
  const role = draft.roles.find((r) => r.id === roleId) ?? draft.roles[0]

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
    setDraft((d) => ({ ...d, roles: [...d.roles, { id, name, description, members: 0, grants }] }))
    setRoleId(id)
    setTab('roles')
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
        eyebrow="Admin portal"
        title="Site configuration"
        subtitle="Create roles and switch each module and permission on or off. Changes apply once you save."
      />

      <Segmented
        label="Configuration section"
        value={tab}
        onChange={setTab}
        options={[
          { id: 'roles', label: 'Roles & permissions' },
          { id: 'modules', label: 'Modules' },
        ]}
      />

      {tab === 'modules' && (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {MODULES.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-subheading">{m.label}</div>
                  <div className="text-caption text-foreground-muted">{m.summary}</div>
                </div>
                <Switch
                  label={`${m.label} module`}
                  checked={draft.modules[m.id] !== false}
                  onChange={(next) =>
                    setDraft((d) => ({ ...d, modules: { ...d.modules, [m.id]: next } }))
                  }
                />
              </li>
            ))}
            {['AI calling', 'HRMS'].map((name) => (
              <li key={name} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-subheading">{name}</div>
                  <div className="text-caption text-foreground-muted">Not available yet</div>
                </div>
                <Badge>Coming soon</Badge>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-4 py-3 text-caption text-foreground-muted">
            A module that is off disappears for every role, whatever the role permissions say.
          </p>
        </Card>
      )}

      {tab === 'roles' && role && (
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
                        {r.members} members · {countGranted(r)} of {ALL_KEYS.length}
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

            <div className="grid gap-4 xl:grid-cols-2">
              {MODULES.map((m) => (
                <PermissionCard
                  key={m.id}
                  module={m}
                  role={role}
                  siteOn={draft.modules[m.id] !== false}
                  onToggle={toggle}
                  onToggleAll={toggleAll}
                />
              ))}
            </div>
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
              saveSiteConfig(draft)
              toast('Site configuration saved')
            }}
          >
            Save changes
          </Button>
        </div>
      )}
    </div>
  )
}
