import { useEffect, useState } from 'react'
import { Button, FormField, Input, Modal, Segmented, Select } from '@shared/components'
import type { ModuleId } from '@shared/auth/session'
import { loadAllProjects, type ProjectDetail } from '@shared/projects/projectsApi'
import { siteConfig } from '../config'
import {
  CONTRACTOR_ROLE,
  loadAccessRoles,
  loadInviteContractors,
  type AccessRole,
  type AccessScope,
} from './accessApi'

export type InviteTarget =
  | { type: 'organization'; roleId: string }
  | { type: 'module'; module: ModuleId; roleId: string; contractorId?: string }
  | { type: 'project'; projectId: string; roleId: string }

type Kind = InviteTarget['type']

const KINDS: readonly { id: Kind; label: string }[] = [
  { id: 'organization', label: 'Organization' },
  { id: 'module', label: 'Module' },
  { id: 'project', label: 'Project' },
]
const MODULES: readonly { id: ModuleId; label: string }[] = [
  { id: 'crm', label: 'CRM' },
  { id: 'hrms', label: 'HRMS' },
]

const HINT: Record<Kind, string> = {
  organization: 'They join the organization with an organization role.',
  module: 'They join the organization with access to one module only, and the role you pick there.',
  project:
    'They join the organization with access to one project only, and the role you pick there.',
}

/**
 * Invite a person to the whole organization, to one business module, or to one project. The role
 * list follows the choice: organization roles, the module's roles, or the project's roles.
 */
export default function InviteModal({
  open,
  ...rest
}: {
  open: boolean
  /** Opens with this choice already made (for example from a project's member page). */
  initial?: Initial
  onClose: () => void
  onInvite: (email: string, name: string, target: InviteTarget) => void
}) {
  return (
    <Modal open={open} title="Invite a person" onClose={rest.onClose}>
      <InviteForm {...rest} />
    </Modal>
  )
}

type Initial = { type: Kind; module?: ModuleId; projectId?: string }

/** Mounted only while the dialog is open, so every opening starts from `initial`. */
function InviteForm({
  initial,
  onClose,
  onInvite,
}: {
  initial?: Initial
  onClose: () => void
  onInvite: (email: string, name: string, target: InviteTarget) => void
}) {
  const orgRoles = siteConfig.use().roles
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<Kind>(initial?.type ?? 'organization')
  const [module, setModule] = useState<ModuleId>(initial?.module ?? 'crm')
  const [projects, setProjects] = useState<ProjectDetail[]>([])
  const [projectId, setProjectId] = useState(initial?.projectId ?? '')
  const [roleName, setRoleName] = useState('')

  useEffect(() => {
    if (kind !== 'project') return
    loadAllProjects()
      .then((rows) => setProjects(rows.filter((p) => p.status !== 'archived')))
      .catch(() => setProjects([]))
  }, [kind])

  const chosenProject = projectId || projects[0]?.id || ''

  // The roles of the chosen module or project. Kept with the choice they belong to, so a stale
  // answer or a change of choice never shows the previous list.
  const scopeKey = kind === 'module' ? `module:${module}` : `project:${chosenProject}`
  const [loaded, setLoaded] = useState<{ key: string; roles: AccessRole[] | null } | null>(null)
  useEffect(() => {
    if (kind === 'organization') return
    let scope: AccessScope | null = null
    if (kind === 'module') scope = { kind: 'module', module }
    else if (chosenProject) scope = { kind: 'project', projectId: chosenProject }
    if (!scope) return
    let current = true
    loadAccessRoles(scope).then(
      (rows) => current && setLoaded({ key: scopeKey, roles: rows }),
      () => current && setLoaded({ key: scopeKey, roles: null }),
    )
    return () => {
      current = false
    }
  }, [kind, module, chosenProject, scopeKey])
  const scopedRoles = loaded?.key === scopeKey ? (loaded.roles ?? []) : []
  const problem =
    kind !== 'organization' && loaded?.key === scopeKey && loaded.roles === null
      ? 'Could not load the roles for this choice.'
      : null

  const roles: { id: string; name: string }[] = kind === 'organization' ? orgRoles : scopedRoles
  // Without a pick, the least powerful role the list ends with, as the organization form always did.
  const role = roles.find((r) => r.name === roleName) ?? roles[roles.length - 1]
  const needsProject = kind === 'project' && !chosenProject

  // The HRMS Contractor role acts for one labour contractor: the server refuses the invitation
  // (and sends no email) unless it names which one.
  const isContractorRole = kind === 'module' && module === 'hrms' && role?.name === CONTRACTOR_ROLE
  // undefined while loading, null when the list could not be read.
  const [contractors, setContractors] = useState<{ id: string; name: string }[] | null>()
  const [contractorId, setContractorId] = useState('')
  useEffect(() => {
    if (!isContractorRole) return
    let current = true
    loadInviteContractors().then(
      (rows) => current && setContractors(rows),
      () => current && setContractors(null),
    )
    return () => {
      current = false
    }
  }, [isContractorRole])
  const contractor = contractors?.find((c) => c.id === contractorId) ?? contractors?.[0]
  const needsContractor = isContractorRole && !contractor

  const valid =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && !!role && !needsProject && !needsContractor

  const submit = () => {
    if (!role) return
    const target: InviteTarget =
      kind === 'organization'
        ? { type: 'organization', roleId: role.id }
        : kind === 'module'
          ? {
              type: 'module',
              module,
              roleId: role.id,
              ...(isContractorRole && contractor ? { contractorId: contractor.id } : {}),
            }
          : { type: 'project', projectId: chosenProject, roleId: role.id }
    onInvite(email, name, target)
    setEmail('')
    setName('')
  }

  return (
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
      <div className="flex flex-col gap-2">
        <span className="text-label uppercase text-foreground-muted">Invite to</span>
        <Segmented
          label="Invite to"
          options={KINDS}
          value={kind}
          onChange={(next) => {
            setKind(next)
            setRoleName('')
          }}
        />
        <p className="text-caption text-foreground-muted">{HINT[kind]}</p>
      </div>
      {kind === 'module' && (
        <FormField label="Module">
          <Select
            aria-label="Module for the invitation"
            options={MODULES.map((m) => m.label)}
            value={MODULES.find((m) => m.id === module)?.label ?? ''}
            onChange={(e) => {
              setModule(MODULES.find((m) => m.label === e.target.value)?.id ?? 'crm')
              setRoleName('')
            }}
          />
        </FormField>
      )}
      {kind === 'project' && (
        <FormField label="Project">
          <Select
            aria-label="Project for the invitation"
            options={projects.map((p) => p.name)}
            value={projects.find((p) => p.id === chosenProject)?.name ?? ''}
            onChange={(e) => {
              setProjectId(projects.find((p) => p.name === e.target.value)?.id ?? '')
              setRoleName('')
            }}
          />
        </FormField>
      )}
      <FormField label="Role">
        <Select
          aria-label="Role for the invitation"
          options={roles.map((r) => r.name)}
          value={role?.name ?? ''}
          onChange={(e) => setRoleName(e.target.value)}
        />
      </FormField>
      {isContractorRole && contractors && contractors.length > 0 && (
        <FormField label="Contractor">
          <Select
            aria-label="Contractor the person acts for"
            options={contractors.map((c) => c.name)}
            value={contractor?.name ?? ''}
            onChange={(e) =>
              setContractorId(contractors.find((c) => c.name === e.target.value)?.id ?? '')
            }
          />
        </FormField>
      )}
      {isContractorRole && contractors !== undefined && !contractor && (
        <p role="alert" className="text-caption text-danger">
          {contractors === null
            ? 'Could not load the contractors. You need HRMS access to pick one.'
            : 'Add the contractor in HRMS → Contractors first, then invite their staff.'}
        </p>
      )}
      {problem && (
        <p role="alert" className="text-caption text-danger">
          {problem}
        </p>
      )}
      <p className="text-caption text-foreground-muted">
        They get an email with a link to set a password. The link works once and expires in 7 days.
      </p>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" disabled={!valid} onClick={submit}>
          Send invitation
        </Button>
      </div>
    </div>
  )
}
