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
  loadInviteRoles,
  loadLinkableUsers,
  updateEmployee,
  updateUserRole,
  type EmployeeDetail,
  type EmployeeInput,
  type EmployeeStatus,
  type EmploymentType,
  type WorkerKind,
} from './api'
import { IdSelect, Problem } from './ui'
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
  const [projectId, setProjectId] = useState(employee?.project_id ?? '')
  const [userId, setUserId] = useState(employee?.user_id ?? '')
  const [portalRoleId, setPortalRoleId] = useState('')
  const [sendInvite, setSendInvite] = useState(false)
  const [inviteRoleId, setInviteRoleId] = useState('')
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
  const roles = useAsync(`hrms:invite-roles:${shouldLoadRoles ? '1' : '0'}`, () =>
    shouldLoadRoles ? loadInviteRoles() : Promise.resolve([]),
  )
  const roleList = roles.data ?? []
  const pickedUser = (users.data ?? []).find((u) => u.id === userId)
  const currentLinkedRoleId =
    (userId === employee?.user_id ? employee.user_role_id : pickedUser?.role_id) ?? ''
  const currentLinkedRoleName =
    (userId === employee?.user_id ? employee.user_role_name : pickedUser?.role_name) ??
    roleList.find((r) => r.id === currentLinkedRoleId)?.name ??
    null
  const effectivePortalRoleId = portalRoleId || currentLinkedRoleId
  const isSelfUser = Boolean(userId && session?.id && userId === session.id)
  const resolvedInviteRoleId =
    inviteRoleId ||
    roleList.find((r) => !r.is_system && r.name.toLowerCase().includes('viewer'))?.id ||
    roleList.find((r) => !r.is_system)?.id ||
    roleList[0]?.id ||
    ''

  const phoneBad = phone.trim() !== '' && !PHONE.test(phone.trim())
  const emailBad = email.trim() !== '' && !EMAIL.test(email.trim())
  const inviteActive = sendInvite && !userId && canInvite && employee?.status !== 'exited'
  const inviteMissingEmail = inviteActive && (email.trim() === '' || emailBad)
  const inviteMissingRole = inviteActive && resolvedInviteRoleId === ''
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
    project_id: projectId || null,
    user_id: userId || null,
    employment_type: type,
    worker_kind: kind,
    joined_on: joinedOn,
    address: blank(address),
    emergency_contact_name: blank(contactName),
    emergency_contact_phone: blank(contactPhone),
    notes: blank(notes),
    ...(inviteActive && resolvedInviteRoleId ? { invite_role_id: resolvedInviteRoleId } : {}),
  })

  const save = () =>
    run(
      async () => {
        if (employee) {
          await updateEmployee(employee.id, body())
        } else {
          await createEmployee(body())
        }
        if (
          userId &&
          canManageUsers &&
          !isSelfUser &&
          portalRoleId &&
          portalRoleId !== currentLinkedRoleId
        ) {
          await updateUserRole(userId, portalRoleId)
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
            {employee.user_role_name && <Badge tone="neutral">{employee.user_role_name}</Badge>}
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
          <FormField label="Home site (project)">
            <IdSelect
              label="Home site"
              value={projectId}
              onChange={setProjectId}
              options={projects}
              empty="None"
              disabled={readOnly}
            />
          </FormField>
        </div>
        {canManage && (
          <FormField label="Login">
            <IdSelect
              label="Login user"
              value={userId}
              onChange={(v) => {
                setUserId(v)
                setPortalRoleId('')
                if (v) setSendInvite(false)
              }}
              options={linkable}
              empty="No login"
            />
            {userId ? (
              <div className="mt-2 flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
                {canManageUsers && !isSelfUser ? (
                  <FormField label="Portal role">
                    <IdSelect
                      label="Portal role"
                      value={effectivePortalRoleId}
                      onChange={setPortalRoleId}
                      options={roleList.map((r) => ({ id: r.id, label: r.name }))}
                      empty={
                        roles.loading
                          ? 'Loading roles…'
                          : (currentLinkedRoleName ?? 'No role assigned')
                      }
                    />
                  </FormField>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-caption text-foreground-muted">
                    <span>Portal role:</span>
                    <Badge tone="neutral">{currentLinkedRoleName ?? 'Assigned'}</Badge>
                    {isSelfUser && <span>You cannot change your own role.</span>}
                  </div>
                )}
                <span className="text-caption text-foreground-muted">
                  A person with a login can check in by scanning a site&apos;s QR code.
                </span>
              </div>
            ) : canInvite && employee?.status !== 'exited' ? (
              <div className="mt-2 flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
                <Checkbox
                  label="Send portal invitation to create a login"
                  checked={sendInvite}
                  onChange={(e) => setSendInvite(e.target.checked)}
                />
                {sendInvite && (
                  <FormField label="Portal role" required>
                    <IdSelect
                      label="Portal role"
                      value={resolvedInviteRoleId}
                      onChange={setInviteRoleId}
                      options={roleList.map((r) => ({ id: r.id, label: r.name }))}
                      empty={roles.loading ? 'Loading roles…' : 'No roles available'}
                    />
                  </FormField>
                )}
                <span className="text-caption text-foreground-muted">
                  {sendInvite
                    ? 'Sends a 7-day setup link to their email. Once accepted, their login links automatically for QR check-in.'
                    : 'A person with a login can check in by scanning a site\u2019s QR code.'}
                </span>
              </div>
            ) : (
              <span className="text-caption text-foreground-muted">
                A person with a login can check in by scanning a site&apos;s QR code.
              </span>
            )}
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
