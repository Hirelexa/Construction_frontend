import { useState } from 'react'
import {
  Badge,
  Button,
  Checkbox,
  Drawer,
  FormField,
  Input,
  Textarea,
  useToast,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useSession } from '@shared/auth/session'
import { useCan } from '@shared/auth/useCan'
import { fmtDayYear } from '@shared/utils/format'
import {
  changeEmployeeStatus,
  createEmployee,
  EMPLOYEE_STATUS_LABEL,
  EMPLOYMENT_LABEL,
  KIND_LABEL,
  loadEmployee,
  byKind,
  loadAccessModules,
  roleOptionLabel,
  loadLinkableUsers,
  updateEmployee,
  setUserHrmsRole,
  type EmployeeDetail,
  type EmployeeInput,
  type EmployeeStatus,
  type EmploymentType,
  type WorkerKind,
} from './api'
import { IdSelect, MultiIdSelect, Problem } from './ui'
import {
  blank,
  EMPLOYEE_TONE,
  todayIso,
  useDepartmentOptions,
  useEmployeeOptions,
  useProjectOptions,
} from './helpers'

const PHONE = /^[0-9+\-\s()]{5,20}$/
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

/** Add an employee, or open one: edit the details, link a login, put on notice, record an exit. */
export default function EmployeeDrawer({
  employeeId,
  onClose,
  onDone,
}: {
  employeeId: string | null
  onClose: () => void
  onDone: () => void
}) {
  // A new key for each opening, so the form never starts from a copy that is out of date.
  const [opening] = useState(() => crypto.randomUUID())
  const detail = useAsync(`hrms:employee:${employeeId ?? 'new'}:${opening}`, () =>
    employeeId ? loadEmployee(employeeId) : Promise.resolve(null),
  )
  if (employeeId && detail.error !== undefined) {
    return (
      <Drawer open onClose={onClose} title="Employee">
        <Problem>{errorMessage(detail.error)}</Problem>
      </Drawer>
    )
  }
  if (employeeId && !detail.data) {
    return (
      <Drawer open onClose={onClose} title="Employee">
        <p className="text-body text-foreground-muted">Loading…</p>
      </Drawer>
    )
  }
  return (
    <EmployeeForm
      key={detail.data?.id ?? 'new'}
      employee={detail.data ?? null}
      onClose={onClose}
      onDone={onDone}
    />
  )
}

function EmployeeForm({
  employee,
  onClose,
  onDone,
}: {
  employee: EmployeeDetail | null
  onClose: () => void
  onDone: () => void
}) {
  const toast = useToast()
  const session = useSession()
  const canManage = useCan('hrms:manage')
  const canInvite = useCan('users:invite')
  const canManageUsers = useCan('users:manage')
  const departments = useDepartmentOptions()
  const people = useEmployeeOptions().filter((p) => p.id !== employee?.id)
  const projects = useProjectOptions()
  const users = useAsync(`hrms:linkable:${employee?.id ?? 'new'}`, () =>
    canManage ? loadLinkableUsers(employee?.id) : Promise.resolve([]),
  )

  const [fullName, setFullName] = useState(employee?.full_name ?? '')
  const [phone, setPhone] = useState(employee?.phone ?? '')
  const [email, setEmail] = useState(employee?.email ?? '')
  const [designation, setDesignation] = useState(employee?.designation ?? '')
  const [departmentId, setDepartmentId] = useState(employee?.department_id ?? '')
  const [managerId, setManagerId] = useState(employee?.manager_id ?? '')
  const [projectIds, setProjectIds] = useState<string[]>(employee?.projects.map((p) => p.id) ?? [])
  const [userId, setUserId] = useState(employee?.user_id ?? '')
  const [portalRoleId, setPortalRoleId] = useState('')
  const [sendInvite, setSendInvite] = useState(false)
  // Module roles picked for the invitation; a module not picked uses its default.
  const [inviteRoles, setInviteRoles] = useState<Partial<Record<'crm' | 'hrms', string>>>({})
  const [kind, setKind] = useState<WorkerKind>(employee?.worker_kind ?? 'office')
  const [type, setType] = useState<EmploymentType>(employee?.employment_type ?? 'full_time')
  const [joinedOn, setJoinedOn] = useState(employee?.joined_on ?? todayIso())
  const [address, setAddress] = useState(employee?.address ?? '')
  const [contactName, setContactName] = useState(employee?.emergency_contact_name ?? '')
  const [contactPhone, setContactPhone] = useState(employee?.emergency_contact_phone ?? '')
  const [notes, setNotes] = useState(employee?.notes ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [exiting, setExiting] = useState(false)
  const [exitedOn, setExitedOn] = useState(todayIso())

  const shouldLoadRoles =
    canManage &&
    ((canInvite && !userId && employee?.status !== 'exited') || (canManageUsers && Boolean(userId)))
  const roles = useAsync(`hrms:access-modules:${shouldLoadRoles ? '1' : '0'}`, () =>
    shouldLoadRoles ? loadAccessModules() : Promise.resolve([]),
  )
  const accessModules = roles.data ?? []
  const hrmsRoles = accessModules.find((m) => m.id === 'hrms')?.roles ?? []
  const roleOptions = byKind(hrmsRoles).map((r) => ({ id: r.key, label: roleOptionLabel(r) }))
  const isSelfUser = Boolean(userId && session?.id && userId === session.id)
  // An invited person gets the plain HRMS Employee role and no CRM access unless others are picked.
  const inviteDefault = (id: 'crm' | 'hrms') =>
    id === 'hrms' && hrmsRoles.some((r) => r.key === 'employee') ? 'employee' : ''
  const inviteModuleRoles: { crm?: string; hrms?: string } = {}
  for (const m of accessModules) {
    const key = inviteRoles[m.id] ?? inviteDefault(m.id)
    if (key) inviteModuleRoles[m.id] = key
  }

  const phoneBad = phone.trim() !== '' && !PHONE.test(phone.trim())
  const emailBad = email.trim() !== '' && !EMAIL.test(email.trim())
  const inviteActive = sendInvite && !userId && canInvite && employee?.status !== 'exited'
  const inviteMissingEmail = inviteActive && (email.trim() === '' || emailBad)
  const inviteMissingRole = inviteActive && Object.keys(inviteModuleRoles).length === 0
  const valid =
    fullName.trim() !== '' &&
    joinedOn !== '' &&
    !phoneBad &&
    !emailBad &&
    !inviteMissingEmail &&
    !inviteMissingRole
  const readOnly = !canManage

  const linkable = [
    ...(employee?.user_id
      ? [{ id: employee.user_id, label: `${employee.user_email ?? 'Linked user'}` }]
      : []),
    ...(users.data ?? [])
      .filter((u) => u.id !== employee?.user_id)
      .map((u) => ({ id: u.id, label: `${u.name} · ${u.email}` })),
  ]

  const run = async (action: () => Promise<unknown>, done: string, close = true) => {
    setSaving(true)
    setError(undefined)
    try {
      await action()
      toast(done)
      onDone()
      if (close) onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const body = (): EmployeeInput => ({
    full_name: fullName.trim(),
    phone: blank(phone),
    email: blank(email),
    designation: blank(designation),
    department_id: departmentId || null,
    manager_id: managerId || null,
    project_ids: projectIds,
    user_id: userId || null,
    employment_type: type,
    worker_kind: kind,
    joined_on: joinedOn,
    address: blank(address),
    emergency_contact_name: blank(contactName),
    emergency_contact_phone: blank(contactPhone),
    notes: blank(notes),
    ...(inviteActive && !inviteMissingRole ? { invite_module_roles: inviteModuleRoles } : {}),
  })

  const save = () =>
    run(
      async () => {
        if (employee) {
          await updateEmployee(employee.id, body())
        } else {
          await createEmployee(body())
        }
        if (userId && canManageUsers && !isSelfUser && portalRoleId) {
          await setUserHrmsRole(userId, portalRoleId)
        }
      },
      inviteActive
        ? employee
          ? 'Employee saved & portal invite sent'
          : 'Employee added & portal invite sent'
        : employee
          ? 'Employee saved'
          : 'Employee added',
    )
  const setStatus = (status: EmployeeStatus, date?: string) =>
    run(
      () => (employee ? changeEmployeeStatus(employee.id, status, date) : Promise.resolve()),
      `Marked ${EMPLOYEE_STATUS_LABEL[status].toLowerCase()}`,
    )

  return (
    <Drawer
      open
      onClose={onClose}
      title={employee ? employee.full_name : 'Add employee'}
      subtitle={employee ? `${employee.employee_code}` : undefined}
      closeOnBackdrop={!saving}
      className="max-w-[560px]"
      footer={
        <>
          <Button onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
          {!readOnly && (
            <Button variant="primary" disabled={!valid || saving} onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}

        {employee && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={EMPLOYEE_TONE[employee.status]}>
              {EMPLOYEE_STATUS_LABEL[employee.status]}
            </Badge>
            {employee.exited_on && (
              <span className="text-caption text-foreground-muted">
                Left on {fmtDayYear(employee.exited_on)}
              </span>
            )}
            {canManage && !exiting && (
              <span className="ml-auto flex gap-2">
                {employee.status === 'active' && (
                  <Button size="sm" disabled={saving} onClick={() => setStatus('on_notice')}>
                    Put on notice
                  </Button>
                )}
                {employee.status === 'on_notice' && (
                  <Button size="sm" disabled={saving} onClick={() => setStatus('active')}>
                    Back to active
                  </Button>
                )}
                {employee.status !== 'exited' ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={saving}
                    onClick={() => setExiting(true)}
                  >
                    Record exit
                  </Button>
                ) : (
                  <Button size="sm" disabled={saving} onClick={() => setStatus('active')}>
                    Bring back
                  </Button>
                )}
              </span>
            )}
          </div>
        )}
        {exiting && employee && (
          <div className="flex flex-wrap items-end gap-2 rounded-control border border-line bg-canvas p-3">
            <FormField label="Last day" required>
              <Input
                type="date"
                value={exitedOn}
                min={employee.joined_on}
                onChange={(e) => setExitedOn(e.target.value)}
              />
            </FormField>
            <Button
              variant="danger"
              disabled={saving || exitedOn === ''}
              onClick={() => setStatus('exited', exitedOn)}
            >
              Confirm exit
            </Button>
            <Button onClick={() => setExiting(false)}>Keep</Button>
          </div>
        )}

        <FormField label="Full name" required>
          <Input
            value={fullName}
            maxLength={160}
            disabled={readOnly}
            onChange={(e) => setFullName(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Phone" error={phoneBad ? 'Use digits, +, - and spaces' : undefined}>
            <Input
              value={phone}
              maxLength={20}
              disabled={readOnly}
              aria-invalid={phoneBad}
              onChange={(e) => setPhone(e.target.value)}
            />
          </FormField>
          <FormField
            label="Email"
            required={inviteActive}
            error={
              emailBad
                ? 'Not a valid email'
                : inviteActive && email.trim() === ''
                  ? 'Email is needed to send an invitation'
                  : undefined
            }
          >
            <Input
              value={email}
              maxLength={254}
              disabled={readOnly}
              aria-invalid={emailBad || inviteMissingEmail}
              onChange={(e) => setEmail(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Designation">
          <Input
            value={designation}
            maxLength={200}
            disabled={readOnly}
            onChange={(e) => setDesignation(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Department">
            <IdSelect
              label="Department"
              value={departmentId}
              onChange={setDepartmentId}
              options={departments}
              empty="No department"
              disabled={readOnly}
            />
          </FormField>
          <FormField label="Reports to">
            <IdSelect
              label="Reports to"
              value={managerId}
              onChange={setManagerId}
              options={people}
              empty="No one"
              disabled={readOnly}
            />
          </FormField>
          <FormField label="Kind of work">
            <IdSelect
              label="Kind of work"
              value={kind}
              onChange={(v) => setKind(v as WorkerKind)}
              options={(Object.keys(KIND_LABEL) as WorkerKind[]).map((k) => ({
                id: k,
                label: KIND_LABEL[k],
              }))}
              disabled={readOnly}
            />
          </FormField>
          <FormField label="Employment type">
            <IdSelect
              label="Employment type"
              value={type}
              onChange={(v) => setType(v as EmploymentType)}
              options={(Object.keys(EMPLOYMENT_LABEL) as EmploymentType[]).map((k) => ({
                id: k,
                label: EMPLOYMENT_LABEL[k],
              }))}
              disabled={readOnly}
            />
          </FormField>
          <FormField label="Joined on" required>
            <Input
              type="date"
              value={joinedOn}
              disabled={readOnly}
              onChange={(e) => setJoinedOn(e.target.value)}
            />
          </FormField>
        </div>
        <MultiIdSelect
          label="Projects (sites)"
          value={projectIds}
          onChange={setProjectIds}
          options={projects}
          empty="There are no projects yet"
          disabled={readOnly}
        />
        {canManage && (
          <FormField label="Linked portal account">
            <IdSelect
              label="Linked portal account"
              value={userId}
              onChange={(v) => {
                setUserId(v)
                setPortalRoleId('')
                if (v) setSendInvite(false)
              }}
              options={linkable}
              empty="No linked account"
            />
            {userId ? (
              <div className="mt-2 flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
                {canManageUsers && !isSelfUser ? (
                  <FormField label="HRMS role">
                    <IdSelect
                      label="HRMS role"
                      value={portalRoleId}
                      onChange={setPortalRoleId}
                      options={roleOptions}
                      empty={roles.loading ? 'Loading roles…' : 'Keep their current HRMS role'}
                    />
                  </FormField>
                ) : (
                  isSelfUser && (
                    <span className="text-caption text-foreground-muted">
                      You cannot change your own role.
                    </span>
                  )
                )}
                <span className="text-caption text-foreground-muted">
                  A person with a login can check in by scanning a site&apos;s QR code.
                </span>
              </div>
            ) : (
              !(canInvite && employee?.status !== 'exited') && (
                <span className="text-caption text-foreground-muted">
                  A person with a login can check in by scanning a site&apos;s QR code.
                </span>
              )
            )}
          </FormField>
        )}
        {canManage && !userId && canInvite && employee?.status !== 'exited' && (
          <FormField label="Portal access">
            <div className="flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
              <Checkbox
                label="Send portal invitation to create a login"
                checked={sendInvite}
                onChange={(e) => setSendInvite(e.target.checked)}
              />
              {sendInvite && roles.loading && (
                <span className="text-caption text-foreground-muted">Loading roles…</span>
              )}
              {sendInvite &&
                accessModules.map((m) => (
                  <FormField key={m.id} label={`${m.label} role`}>
                    <IdSelect
                      label={`Invite ${m.label} role`}
                      value={inviteModuleRoles[m.id] ?? ''}
                      onChange={(key) => setInviteRoles((r) => ({ ...r, [m.id]: key }))}
                      options={byKind(m.roles).map((r) => ({
                        id: r.key,
                        label: roleOptionLabel(r),
                      }))}
                      empty="No access"
                    />
                  </FormField>
                ))}
              {inviteMissingRole && !roles.loading && (
                <span role="alert" className="text-caption text-danger">
                  Pick a role in at least one module to send an invitation
                </span>
              )}
              <span className="text-caption text-foreground-muted">
                {sendInvite
                  ? 'Sends a 7-day setup link to their email. Once accepted, their account links automatically for QR check-in.'
                  : 'An account is optional. Invite the employee if they need portal access and QR check-in.'}
              </span>
            </div>
          </FormField>
        )}
        <FormField label="Address">
          <Textarea
            value={address}
            maxLength={2000}
            disabled={readOnly}
            onChange={(e) => setAddress(e.target.value)}
          />
        </FormField>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Emergency contact">
            <Input
              value={contactName}
              maxLength={200}
              disabled={readOnly}
              onChange={(e) => setContactName(e.target.value)}
            />
          </FormField>
          <FormField label="Emergency phone">
            <Input
              value={contactPhone}
              maxLength={20}
              disabled={readOnly}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </FormField>
        </div>
        <FormField label="Notes">
          <Textarea
            value={notes}
            maxLength={2000}
            disabled={readOnly}
            onChange={(e) => setNotes(e.target.value)}
          />
        </FormField>
      </div>
    </Drawer>
  )
}
