import { useState } from 'react'
import { Plus } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  FormField,
  Input,
  Modal,
  Textarea,
} from '@shared/components'
import { useSession, type ModuleId } from '@shared/auth/session'
import { useToast } from '@shared/components'
import { createModuleRole, deleteModuleRole, updateModuleRole, type AccessRole } from './accessApi'

/** Held by the organization's Administrator only: a role with it makes its holders heads. */
const HEAD_PERMISSION = 'hrms:access_manage'
const ADMINISTRATOR = 'Administrator'

const label = (permission: string): string => {
  const words = permission.split(':')[1]?.replaceAll('_', ' ') ?? permission
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * The roles of one module: the built-in ones, and the custom ones the module head or an
 * Administrator makes, edits and deletes here. The server decides what is allowed (a head can only
 * use permissions they hold themselves); the checklist just does not offer what would be refused.
 */
export default function ModuleRolesPanel({
  module,
  roles,
  canManage,
  onChanged,
}: {
  module: ModuleId
  roles: AccessRole[]
  canManage: boolean
  onChanged: () => Promise<unknown>
}) {
  const toast = useToast()
  const user = useSession()
  const [editing, setEditing] = useState<AccessRole | 'new' | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const isAdministrator = user?.isSystemRole === true || user?.roleLabel === ADMINISTRATOR
  const offered = (user?.modulePermissions?.[module] ?? []).filter(
    (p) => isAdministrator || p !== HEAD_PERMISSION,
  )

  const finish = async (done: string) => {
    toast(done)
    setEditing(null)
    setDeleting(null)
    await onChanged()
  }

  return (
    <Card>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-subheading">Roles in {module.toUpperCase()}</h2>
        {canManage && (
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus size={14} className="mr-2" /> New role
          </Button>
        )}
      </div>
      <p className="mb-3 text-caption text-foreground-muted">
        Built-in roles stay as they are. Make your own for jobs that do not fit one of them.
      </p>
      <ul aria-label={`Roles in ${module.toUpperCase()}`} className="flex flex-col gap-2">
        {roles.map((r) => {
          const custom = !r.isDefault && r.name !== ADMINISTRATOR
          return (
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
                {r.permissions.length} {r.permissions.length === 1 ? 'permission' : 'permissions'}
              </Badge>
              {canManage && custom && (
                <div className="flex gap-2">
                  <Button aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>
                    Edit
                  </Button>
                  {deleting === r.id ? (
                    <Button
                      variant="primary"
                      aria-label={`Confirm delete ${r.name}`}
                      onClick={() =>
                        deleteModuleRole(r.id).then(
                          () => finish(`${r.name} deleted`),
                          (error: unknown) => {
                            setDeleting(null)
                            toast(error instanceof Error ? error.message : 'Could not delete')
                          },
                        )
                      }
                    >
                      Confirm delete
                    </Button>
                  ) : (
                    <Button aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r.id)}>
                      Delete
                    </Button>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Modal
        open={editing !== null}
        title={editing === 'new' ? 'New role' : 'Edit role'}
        onClose={() => setEditing(null)}
      >
        {editing !== null && (
          <RoleForm
            key={editing === 'new' ? 'new' : editing.id}
            role={editing === 'new' ? null : editing}
            offered={offered}
            onCancel={() => setEditing(null)}
            onSave={async (body) => {
              if (editing === 'new') await createModuleRole(module, body)
              else await updateModuleRole(editing.id, body)
              await finish(editing === 'new' ? `${body.name} created` : `${body.name} saved`)
            }}
          />
        )}
      </Modal>
    </Card>
  )
}

function RoleForm({
  role,
  offered,
  onCancel,
  onSave,
}: {
  role: AccessRole | null
  offered: string[]
  onCancel: () => void
  onSave: (body: { name: string; description: string; permissions: string[] }) => Promise<void>
}) {
  const [name, setName] = useState(role?.name ?? '')
  const [description, setDescription] = useState(role?.description ?? '')
  const [chosen, setChosen] = useState<Set<string>>(new Set(role?.permissions ?? []))
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  // Permissions the role already holds stay listed even if this person could not add them anew.
  const options = [...new Set([...offered, ...(role?.permissions ?? [])])].sort()
  const valid = name.trim().length > 0 && chosen.size > 0

  return (
    <div className="flex flex-col gap-3">
      <FormField label="Role name" required>
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
      </FormField>
      <FormField label="What is this role for? (optional)">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
        />
      </FormField>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-label font-medium text-foreground-body">
          Permissions ({chosen.size} chosen)
        </legend>
        <div className="thin-scroll grid max-h-[260px] grid-cols-1 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-2">
          {options.map((p) => (
            <Checkbox
              key={p}
              label={label(p)}
              checked={chosen.has(p)}
              onChange={(e) =>
                setChosen((prev) => {
                  const next = new Set(prev)
                  if (e.target.checked) next.add(p)
                  else next.delete(p)
                  return next
                })
              }
            />
          ))}
        </div>
        <p className="text-caption text-foreground-muted">
          You can only choose permissions you hold yourself.
        </p>
      </fieldset>
      {problem && (
        <p role="alert" className="text-caption text-danger">
          {problem}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!valid || saving}
          onClick={() => {
            setSaving(true)
            setProblem(null)
            onSave({
              name: name.trim(),
              description: description.trim(),
              permissions: [...chosen].sort(),
            }).catch((error: unknown) => {
              setProblem(error instanceof Error ? error.message : 'Could not save the role')
              setSaving(false)
            })
          }}
        >
          Save role
        </Button>
      </div>
    </div>
  )
}
