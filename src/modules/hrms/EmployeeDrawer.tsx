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
import { PanelShimmer } from './TableShimmer'
import {
  changeEmployeeStatus,
  createEmployee,
  EMPLOYEE_STATUS_LABEL,
  EMPLOYMENT_LABEL,
  KIND_LABEL,
  loadEmployee,
  loadHrmsRoles,
  loadLinkableUsers,
  setHrmsRole,
  updateEmployee,
  type EmployeeDetail,
  type EmployeeInput,
  type EmployeeStatus,
  type EmploymentType,
  type WorkerKind,
} from './api'
import { IdSelect, MultiIdSelect, Problem } from './ui'
import {
  blank,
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
        <PanelShimmer label="Loading employee details" lines={6} bordered={false} />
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
  // The head of HRMS (the HR Manager) staffs HRMS without needing the organization permissions.
  const isHead = useCan('hrms:access_manage')
  const canInvite = useCan('users:invite') || isHead
  const canManageUsers = useCan('users:manage') || isHead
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
  // null = decide by the email: typing one turns the invitation on, until the person chooses.
  const [inviteChoice, setInviteChoice] = useState<boolean | null>(null)
  const [inviteRoleId, setInviteRoleId] = useState('')
  const [kind, setKind] = useState<WorkerKind>(employee?.worker_kind ?? 'office')
  const [type, setType] = useState<EmploymentType>(employee?.employment_type ?? 'full_time')
  const [joinedOn, setJoinedOn] = useState(employee?.joined_on ?? todayIso())
  const [address, setAddress] = useState(employee?.address ?? '')
  const [contactName, setContactName] = useState(employee?.emergency_contact_name ?? '')
  const [contactPhone, setContactPhone] = useState(employee?.emergency_contact_phone ?? '')
  const [notes, setNotes] = useState(employee?.notes ?? '')
  const [showExtended, setShowExtended] = useState(false)
  const [dateOfBirth, setDateOfBirth] = useState(employee?.date_of_birth ?? '')
  const [gender, setGender] = useState(employee?.gender ?? '')
  const [bloodGroup, setBloodGroup] = useState(employee?.blood_group ?? '')
  const [personalEmail, setPersonalEmail] = useState(employee?.personal_email ?? '')
  const [alternatePhone, setAlternatePhone] = useState(employee?.alternate_phone ?? '')
  const [permanentAddress, setPermanentAddress] = useState(employee?.permanent_address ?? '')
  const [probationEndDate, setProbationEndDate] = useState(employee?.probation_end_date ?? '')
  const [grade, setGrade] = useState(employee?.grade ?? '')
  const [statutoryUan, setStatutoryUan] = useState(employee?.statutory_uan ?? '')
  const [pfNo, setPfNo] = useState(employee?.pf_no ?? '')
  const [esicNo, setEsicNo] = useState(employee?.esic_no ?? '')
  const [bankName, setBankName] = useState(employee?.bank_name ?? '')
  const [bankIfsc, setBankIfsc] = useState(employee?.bank_ifsc ?? '')
  const [pan, setPan] = useState('')
  const [bankAccount, setBankAccount] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const [exiting, setExiting] = useState(false)
  const [exitedOn, setExitedOn] = useState(todayIso())

  const shouldLoadRoles =
    canManage &&
    ((canInvite && !userId && employee?.status !== 'exited') || (canManageUsers && Boolean(userId)))
  const roles = useAsync(`hrms:roles:${shouldLoadRoles ? '1' : '0'}`, () =>
    shouldLoadRoles ? loadHrmsRoles() : Promise.resolve([]),
  )
  const roleList = roles.data ?? []
  // Every HRMS role, built in or custom, except: the Administrator role, which only the
  // organization's Administrator may give (the server refuses it to the HR Manager), and the
  // Contractor role, invited from the Contractors page, which also says which company they act for.
  const orgAdmin = session?.isSystemRole === true
  const grantable = roleList.filter(
    (r) => (orgAdmin || r.name !== 'Administrator') && r.name !== 'Contractor',
  )
  const ownRole = userId === employee?.user_id
  const currentLinkedRoleId = (ownRole ? employee?.user_role_id : null) ?? ''
  const currentLinkedRoleName =
    (ownRole ? employee?.user_role_name : null) ??
    roleList.find((r) => r.id === currentLinkedRoleId)?.name ??
    null
  const effectivePortalRoleId = portalRoleId || currentLinkedRoleId
  const isSelfUser = Boolean(userId && session?.id && userId === session.id)
  const resolvedInviteRoleId =
    inviteRoleId || grantable.find((r) => r.name === 'Employee')?.id || grantable[0]?.id || ''

  const phoneBad = phone.trim() !== '' && !PHONE.test(phone.trim())
  const emailBad = email.trim() !== '' && !EMAIL.test(email.trim())
  const canOfferInvite = !userId && canInvite && employee?.status !== 'exited'
  const emailGiven = email.trim() !== '' && !emailBad
  const sendInvite = inviteChoice ?? emailGiven
  const inviteActive = sendInvite && canOfferInvite
  const inviteMissingEmail = inviteActive && !emailGiven
  const inviteMissingRole = inviteActive && resolvedInviteRoleId === ''
  const valid =
    fullName.trim() !== '' &&
    joinedOn !== '' &&
    !phoneBad &&
    !emailBad &&
    !inviteMissingEmail &&
    !inviteMissingRole
  const sameProjects =
    employee !== null &&
    projectIds.slice().sort().join(',') ===
      employee.projects
        .map((p) => p.id)
        .slice()
        .sort()
        .join(',')
  const hasChanges =
    employee === null ||
    fullName.trim() !== employee.full_name.trim() ||
    blank(phone) !== blank(employee.phone ?? '') ||
    blank(email) !== blank(employee.email ?? '') ||
    blank(designation) !== blank(employee.designation ?? '') ||
    (departmentId || null) !== (employee.department_id ?? null) ||
    (managerId || null) !== (employee.manager_id ?? null) ||
    !sameProjects ||
    (userId || null) !== (employee.user_id ?? null) ||
    Boolean(
      userId &&
      canManageUsers &&
      !isSelfUser &&
      portalRoleId &&
      portalRoleId !== currentLinkedRoleId,
    ) ||
    Boolean(canOfferInvite && (inviteChoice === true || inviteRoleId !== '')) ||
    kind !== employee.worker_kind ||
    type !== employee.employment_type ||
    joinedOn !== employee.joined_on ||
    blank(address) !== blank(employee.address ?? '') ||
    blank(contactName) !== blank(employee.emergency_contact_name ?? '') ||
    blank(contactPhone) !== blank(employee.emergency_contact_phone ?? '') ||
    blank(notes) !== blank(employee.notes ?? '') ||
    blank(dateOfBirth) !== blank(employee.date_of_birth ?? '') ||
    blank(gender) !== blank(employee.gender ?? '') ||
    blank(bloodGroup) !== blank(employee.blood_group ?? '') ||
    blank(personalEmail) !== blank(employee.personal_email ?? '') ||
    blank(alternatePhone) !== blank(employee.alternate_phone ?? '') ||
    blank(permanentAddress) !== blank(employee.permanent_address ?? '') ||
    blank(probationEndDate) !== blank(employee.probation_end_date ?? '') ||
    blank(grade) !== blank(employee.grade ?? '') ||
    blank(statutoryUan) !== blank(employee.statutory_uan ?? '') ||
    blank(pfNo) !== blank(employee.pf_no ?? '') ||
    blank(esicNo) !== blank(employee.esic_no ?? '') ||
    blank(bankName) !== blank(employee.bank_name ?? '') ||
    blank(bankIfsc) !== blank(employee.bank_ifsc ?? '') ||
    pan.trim() !== '' ||
    bankAccount.trim() !== ''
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
    date_of_birth: blank(dateOfBirth),
    gender: blank(gender),
    blood_group: blank(bloodGroup),
    personal_email: blank(personalEmail),
    alternate_phone: blank(alternatePhone),
    permanent_address: blank(permanentAddress),
    probation_end_date: blank(probationEndDate),
    grade: blank(grade),
    statutory_uan: blank(statutoryUan),
    pf_no: blank(pfNo),
    esic_no: blank(esicNo),
    bank_name: blank(bankName),
    bank_ifsc: blank(bankIfsc),
    ...(pan.trim() ? { pan: pan.trim() } : {}),
    ...(bankAccount.trim() ? { bank_account: bankAccount.trim() } : {}),
    ...(inviteActive && resolvedInviteRoleId
      ? { invite_module_role_id: resolvedInviteRoleId }
      : {}),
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
          await setHrmsRole(userId, portalRoleId)
        }
      },
      inviteActive
        ? employee
          ? 'Employee saved & invitation sent'
          : 'Employee added & invitation sent'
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
            <Button variant="primary" disabled={!valid || !hasChanges || saving} onClick={save}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Problem>{error}</Problem>}

        {employee && (
          <div className="space-y-3 rounded-control border border-line bg-canvas p-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Employee status">
                <Input
                  readOnly
                  disabled
                  aria-label="Employee status"
                  value={
                    employee.exited_on
                      ? `${EMPLOYEE_STATUS_LABEL[employee.status]} · Left on ${fmtDayYear(employee.exited_on)}`
                      : EMPLOYEE_STATUS_LABEL[employee.status]
                  }
                />
              </FormField>
              <FormField label="Platform role">
                <Input
                  readOnly
                  disabled
                  aria-label="Platform role"
                  value={employee.user_role_name ?? 'No platform role'}
                />
              </FormField>
            </div>
            {canManage && !exiting && (
              <div className="flex flex-wrap justify-end gap-2">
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
              </div>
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
        {canManage && canOfferInvite && (
          <div className="flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
            <FormField label="Role in HRMS" required={inviteActive}>
              <IdSelect
                label="Role in HRMS"
                value={resolvedInviteRoleId}
                onChange={setInviteRoleId}
                options={grantable.map((r) => ({ id: r.id, label: r.name }))}
                empty={roles.loading ? 'Loading roles…' : 'No roles available'}
              />
            </FormField>
            <Checkbox
              label="Send a sign-in invitation by email"
              checked={sendInvite}
              onChange={(e) => setInviteChoice(e.target.checked)}
            />
            <span className="text-caption text-foreground-muted">
              {sendInvite
                ? 'They get an email with a link to set a password, then sign in to HRMS with this role only. Their login links to this employee automatically.'
                : 'No login yet. Add an email and tick the box when this person needs to sign in.'}
            </span>
          </div>
        )}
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
        {canManage && employee && (
          <FormField label="Linked portal account">
            <IdSelect
              label="Linked portal account"
              value={userId}
              onChange={(v) => {
                setUserId(v)
                setPortalRoleId('')
                if (v) setInviteChoice(false)
              }}
              options={linkable}
              empty="No linked account"
            />
            {userId && (
              <div className="mt-2 flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
                {canManageUsers && !isSelfUser ? (
                  <FormField label="Role in HRMS">
                    <IdSelect
                      label="Role in HRMS"
                      value={effectivePortalRoleId}
                      onChange={setPortalRoleId}
                      options={roleList
                        .filter((r) => grantable.includes(r) || r.id === currentLinkedRoleId)
                        .map((r) => ({ id: r.id, label: r.name }))}
                      empty={
                        roles.loading
                          ? 'Loading roles…'
                          : (currentLinkedRoleName ?? 'No role assigned')
                      }
                    />
                  </FormField>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-caption text-foreground-muted">
                    <span>Role in HRMS:</span>
                    <Badge tone="neutral">{currentLinkedRoleName ?? 'Assigned'}</Badge>
                    {isSelfUser && <span>You cannot change your own role.</span>}
                  </div>
                )}
                <span className="text-caption text-foreground-muted">
                  A person with a login can check in by scanning a site&apos;s QR code.
                </span>
              </div>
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
        <div className="rounded-control border border-line bg-canvas p-3">
          <button
            type="button"
            className="flex w-full items-center justify-between text-left text-caption font-medium text-foreground-ink"
            onClick={() => setShowExtended((v) => !v)}
          >
            <span>Personal, statutory &amp; bank details (optional)</span>
            <span className="text-foreground-muted">{showExtended ? 'Hide' : 'Show'}</span>
          </button>
          {showExtended && (
            <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Date of birth">
                  <Input
                    type="date"
                    value={dateOfBirth}
                    disabled={readOnly}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </FormField>
                <FormField label="Gender">
                  <IdSelect
                    label="Gender"
                    value={gender}
                    onChange={setGender}
                    options={[
                      { id: 'Male', label: 'Male' },
                      { id: 'Female', label: 'Female' },
                      { id: 'Other', label: 'Other' },
                    ]}
                    empty="Not specified"
                    disabled={readOnly}
                  />
                </FormField>
                <FormField label="Blood group">
                  <Input
                    placeholder="e.g. O+"
                    value={bloodGroup}
                    maxLength={10}
                    disabled={readOnly}
                    onChange={(e) => setBloodGroup(e.target.value)}
                  />
                </FormField>
                <FormField label="Personal email">
                  <Input
                    type="email"
                    value={personalEmail}
                    maxLength={254}
                    disabled={readOnly}
                    onChange={(e) => setPersonalEmail(e.target.value)}
                  />
                </FormField>
                <FormField label="Alternate phone">
                  <Input
                    value={alternatePhone}
                    maxLength={30}
                    disabled={readOnly}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                  />
                </FormField>
                <FormField label="Grade / Band">
                  <Input
                    placeholder="e.g. L3"
                    value={grade}
                    maxLength={80}
                    disabled={readOnly}
                    onChange={(e) => setGrade(e.target.value)}
                  />
                </FormField>
                <FormField label="Probation end date">
                  <Input
                    type="date"
                    value={probationEndDate}
                    disabled={readOnly}
                    onChange={(e) => setProbationEndDate(e.target.value)}
                  />
                </FormField>
                <FormField label="UAN">
                  <Input
                    value={statutoryUan}
                    maxLength={40}
                    disabled={readOnly}
                    onChange={(e) => setStatutoryUan(e.target.value)}
                  />
                </FormField>
                <FormField label="PF number">
                  <Input
                    value={pfNo}
                    maxLength={40}
                    disabled={readOnly}
                    onChange={(e) => setPfNo(e.target.value)}
                  />
                </FormField>
                <FormField label="ESIC number">
                  <Input
                    value={esicNo}
                    maxLength={40}
                    disabled={readOnly}
                    onChange={(e) => setEsicNo(e.target.value)}
                  />
                </FormField>
                <FormField label="Bank name">
                  <Input
                    value={bankName}
                    maxLength={120}
                    disabled={readOnly}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                </FormField>
                <FormField label="Bank IFSC">
                  <Input
                    value={bankIfsc}
                    maxLength={20}
                    disabled={readOnly}
                    onChange={(e) => setBankIfsc(e.target.value)}
                  />
                </FormField>
                <FormField label={employee?.pan_last4 ? `PAN (••••${employee.pan_last4})` : 'PAN'}>
                  <Input
                    placeholder={employee?.pan_last4 ? 'Enter new PAN to replace' : 'ABCDE1234F'}
                    value={pan}
                    maxLength={20}
                    disabled={readOnly}
                    onChange={(e) => setPan(e.target.value)}
                  />
                </FormField>
                <FormField
                  label={
                    employee?.bank_account_last4
                      ? `Bank account (••••${employee.bank_account_last4})`
                      : 'Bank account'
                  }
                >
                  <Input
                    placeholder={
                      employee?.bank_account_last4
                        ? 'Enter new account to replace'
                        : 'Account number'
                    }
                    value={bankAccount}
                    maxLength={40}
                    disabled={readOnly}
                    onChange={(e) => setBankAccount(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label="Permanent address">
                <Textarea
                  value={permanentAddress}
                  maxLength={2000}
                  disabled={readOnly}
                  onChange={(e) => setPermanentAddress(e.target.value)}
                />
              </FormField>
            </div>
          )}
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
