import { useEffect, useState } from 'react'
import { Copy, Lock, Pencil, Plus, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan, useIsOrgAdmin } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  FormField,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
  useToast,
} from '@shared/components'
import type { AccessCatalogue, CatalogueRole, ModuleId } from './api'
import { permissionAreas, permissionLabel } from './config'
import {
  accessCatalogue,
  createCustomRole,
  deleteCustomRole,
  loadCatalogue,
  updateCustomRole,
  type CustomRoleInput,
} from './users'

type CatalogueModule = AccessCatalogue['modules'][number]

/** What the role dialog is doing: a new role (blank or copied) or a change to a custom one. */
type Draft =
  | { mode: 'create'; moduleId: ModuleId; initial: CustomRoleInput }
  | { mode: 'edit'; moduleId: ModuleId; role: CatalogueRole; initial: CustomRoleInput }

/** Every permission a module offers; an older server sends none, so fall back to its roles'. */
const moduleKeys = (m: CatalogueModule): string[] =>
  m.permissions ?? [...new Set(m.roles.flatMap((r) => r.permissions))]

const people = (n: number | undefined): string => (n === 1 ? '1 person' : `${n ?? 0} people`)

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((k) => b.includes(k))

/**
 * Roles: per enabled module, the pre-defined roles (locked) and the custom roles org admins made.
 * Reading needs users:invite or users:manage; making, changing and deleting needs roles:manage.
 */
export default function RolesPage() {
  const toast = useToast()
  const { modules } = accessCatalogue.use()
  const holdsRoles = useCan('roles:manage')
  const orgAdmin = useIsOrgAdmin()
  const canManage = holdsRoles || orgAdmin
  const [draft, setDraft] = useState<Draft | null>(null)
  const [deleting, setDeleting] = useState<CatalogueRole | null>(null)

  useEffect(() => {
    loadCatalogue().catch(() => toast('Could not load the roles'))
  }, [toast])

  const create = (moduleId: ModuleId, from?: CatalogueRole) =>
    setDraft({
      mode: 'create',
      moduleId,
      initial: from
        ? {
            label: `${from.label} (copy)`,
            description: from.description,
            permissions: from.permissions,
          }
        : { label: '', description: '', permissions: [] },
    })

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Administration"
        title="Roles"
        subtitle="The pre-defined roles of each module, and custom roles made for your company. Give them to people in Users & access."
      />
      {modules.length === 0 && (
        <p className="text-body text-foreground-muted">
          Your company has no modules yet, so there are no roles.
        </p>
      )}
      {modules.map((m) => (
        <Card key={m.id} padded={false}>
          <section aria-label={`${m.label} roles`}>
            <div className="flex items-center justify-between gap-3 border-b border-line p-card">
              <h2 className="text-heading">{m.label}</h2>
              {canManage && (
                <Button size="sm" onClick={() => create(m.id)}>
                  <Plus size={14} className="mr-1" /> New {m.label} role
                </Button>
              )}
            </div>
            <ul className="divide-y divide-line">
              {m.roles.map((role) => (
                <RoleRow
                  key={role.key}
                  role={role}
                  moduleLabel={m.label}
                  selfService={m.id === 'hrms'}
                  canManage={canManage}
                  onCopy={() => create(m.id, role)}
                  onEdit={() =>
                    setDraft({
                      mode: 'edit',
                      moduleId: m.id,
                      role,
                      initial: {
                        label: role.label,
                        description: role.description,
                        permissions: role.permissions,
                      },
                    })
                  }
                  onDelete={() => setDeleting(role)}
                />
              ))}
            </ul>
          </section>
        </Card>
      ))}

      {draft && (
        <RoleDialog
          // A new key per draft, so the form starts again from its initial values.
          key={draft.mode === 'edit' ? draft.role.key : `new:${draft.initial.label}`}
          draft={draft}
          modules={modules}
          onClose={() => setDraft(null)}
          onSaved={(label) => {
            setDraft(null)
            toast(draft.mode === 'edit' ? `${label} saved` : `${label} created`)
          }}
        />
      )}
      {deleting && (
        <DeleteDialog
          role={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            toast(`${deleting.label} deleted`)
            setDeleting(null)
          }}
        />
      )}
    </div>
  )
}

function RoleRow({
  role,
  moduleLabel,
  selfService,
  canManage,
  onCopy,
  onEdit,
  onDelete,
}: {
  role: CatalogueRole
  /** The module's name, for the "nothing granted" line. */
  moduleLabel: string
  /** HRMS: a role with no permissions still opens the person's own attendance and leave. */
  selfService: boolean
  canManage: boolean
  onCopy: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  return (
    <li className="flex flex-col gap-2 p-card" aria-label={role.label}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {!role.custom && (
              <Lock size={14} aria-label="Pre-defined" className="text-foreground-muted" />
            )}
            <span className="text-subheading">{role.label}</span>
            {role.custom && <Badge tone="info">Custom</Badge>}
            <span className="text-caption text-foreground-muted">{people(role.user_count)}</span>
          </div>
          {role.description && (
            <p className="mt-1 text-caption text-foreground-body">{role.description}</p>
          )}
        </div>
        {canManage && (
          <div className="flex shrink-0 gap-2">
            <Button size="sm" aria-label={`Copy ${role.label}`} onClick={onCopy}>
              <Copy size={14} className="mr-1" /> Copy
            </Button>
            {role.custom && (
              <>
                <Button size="sm" aria-label={`Edit ${role.label}`} onClick={onEdit}>
                  <Pencil size={14} className="mr-1" /> Edit
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  aria-label={`Delete ${role.label}`}
                  onClick={onDelete}
                >
                  <Trash2 size={14} className="mr-1" /> Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-caption font-medium text-brand">
          What this role can do ({role.permissions.length})
        </summary>
        <ul
          aria-label={`${role.label} permissions`}
          className="mt-1 flex flex-col gap-[2px] pl-4 text-caption text-foreground-body"
        >
          {role.permissions.map((p) => (
            <li key={p}>{permissionLabel(p)}</li>
          ))}
          {role.permissions.length === 0 && (
            <li>
              {selfService
                ? 'Only their own attendance and leave'
                : `Opens ${moduleLabel}, but cannot see or change anything in it`}
            </li>
          )}
        </ul>
      </details>
    </li>
  )
}

function RoleDialog({
  draft,
  modules,
  onClose,
  onSaved,
}: {
  draft: Draft
  modules: readonly CatalogueModule[]
  onClose: () => void
  onSaved: (label: string) => void
}) {
  const [moduleId, setModuleId] = useState<ModuleId>(draft.moduleId)
  const [label, setLabel] = useState(draft.initial.label)
  const [description, setDescription] = useState(draft.initial.description)
  const [chosen, setChosen] = useState<string[]>(draft.initial.permissions)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const module = modules.find((m) => m.id === moduleId)
  const keys = module ? moduleKeys(module) : []
  const permissions = keys.filter((k) => chosen.includes(k))
  const teamOnly = chosen.includes('hrms:team') && !chosen.includes('hrms:view')

  const change: Partial<CustomRoleInput> = {}
  if (draft.mode === 'edit') {
    if (label.trim() !== draft.initial.label) change.label = label.trim()
    if (description.trim() !== draft.initial.description.trim())
      change.description = description.trim()
    if (!sameSet(permissions, draft.initial.permissions)) change.permissions = permissions
  }
  const ready = label.trim() !== '' && (draft.mode === 'create' || Object.keys(change).length > 0)

  const toggle = (key: string, on: boolean) =>
    setChosen((now) => (on ? [...now, key] : now.filter((k) => k !== key)))

  const save = async () => {
    setBusy(true)
    setProblem(null)
    try {
      if (draft.mode === 'edit') {
        await updateCustomRole(draft.role.id ?? '', change)
      } else {
        await createCustomRole(moduleId, { label, description, permissions })
      }
      onSaved(label.trim())
    } catch (error) {
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title={draft.mode === 'edit' ? `Edit ${draft.role.label}` : 'New custom role'}
      onClose={onClose}
      closeOnBackdrop={!busy}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!ready || busy} onClick={() => void save()}>
            {draft.mode === 'edit' ? 'Save changes' : 'Create role'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {draft.mode === 'edit' ? (
          <p className="text-caption text-foreground-muted">Module: {module?.label ?? moduleId}</p>
        ) : (
          <FormField label="Module">
            <Select
              aria-label="Module"
              options={modules.map((m) => m.label)}
              value={module?.label ?? ''}
              onChange={(e) => {
                const next = modules.find((m) => m.label === e.target.value)
                if (next) setModuleId(next.id)
              }}
            />
          </FormField>
        )}
        <FormField label="Name" required>
          <Input aria-label="Role name" value={label} onChange={(e) => setLabel(e.target.value)} />
        </FormField>
        <FormField label="Description">
          <Textarea
            aria-label="Role description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
        <div className="flex flex-col gap-3">
          <p className="text-label font-medium text-foreground-muted uppercase">
            What this role can do
          </p>
          {permissionAreas(keys).map((area) => (
            <fieldset key={area.id} className="flex flex-col gap-1">
              <legend className="mb-1 text-subheading">{area.label}</legend>
              {area.permissions.map((p) => (
                <div key={p.key} className="flex flex-col">
                  <Checkbox
                    aria-label={`${area.label}: ${p.label}`}
                    label={p.label}
                    checked={chosen.includes(p.key)}
                    onChange={(e) => toggle(p.key, e.target.checked)}
                  />
                  {p.hint && (
                    <span className="pl-6 text-caption text-foreground-muted">{p.hint}</span>
                  )}
                </div>
              ))}
            </fieldset>
          ))}
          <p className="text-caption text-foreground-muted">
            Admin rights are not part of a role: give them with the Org admin checkbox in Users &
            access.
          </p>
        </div>
        {teamOnly && (
          <p
            role="status"
            className="rounded-control bg-info-soft px-3 py-2 text-caption text-info"
          >
            Own team only: this role sees only the people who report to the holder.
          </p>
        )}
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </div>
    </Modal>
  )
}

function DeleteDialog({
  role,
  onClose,
  onDeleted,
}: {
  role: CatalogueRole
  onClose: () => void
  onDeleted: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const remove = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await deleteCustomRole(role.id ?? '')
      onDeleted()
    } catch (error) {
      // 409 role_in_use: the server says who still holds it.
      setProblem(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title={`Delete ${role.label}?`}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>
            Delete role
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-body text-foreground-ink">
          The role is removed for good. A role still held by someone, or offered in a pending
          invitation, cannot be deleted.
        </p>
        {problem && (
          <p
            role="alert"
            className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
          >
            {problem}
          </p>
        )}
      </div>
    </Modal>
  )
}
