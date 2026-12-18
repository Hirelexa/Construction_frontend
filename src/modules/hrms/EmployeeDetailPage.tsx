import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, ShieldCheck } from 'lucide-react'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Segmented,
  Textarea,
} from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import { fmtDayTime, fmtDayYear } from '@shared/utils/format'
import { ListShimmer, PageShimmer } from './TableShimmer'
import {
  EMPLOYEE_STATUS_LABEL,
  EMPLOYMENT_LABEL,
  KIND_LABEL,
  loadEmployee,
  loadEmployeeHistory,
  revealEmployeeSensitive,
  updateEmployee,
  type EmployeeDetail,
  type EmployeeHistoryItem,
  type EmployeeInput,
} from './api'
import { EMPLOYEE_TONE, SELECT } from './helpers'
import { Gate, Problem } from './ui'

type Tab = 'overview' | 'personal' | 'employment' | 'bank' | 'history'

export default function EmployeeDetailPage() {
  return (
    <Gate permission="hrms:view">
      <DetailBody />
    </Gate>
  )
}

function DetailBody() {
  const { employeeId = '' } = useParams()
  const canManage = useCan('hrms:manage')
  const canReveal = useCan('hrms:sensitive_reveal')

  const [tab, setTab] = useState<Tab>('overview')
  const [rev, setRev] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveNotice, setSaveNotice] = useState('')

  const [revealField, setRevealField] = useState<'pan' | 'bank_account' | null>(null)
  const [revealReason, setRevealReason] = useState('')
  const [revealing, setRevealing] = useState(false)
  const [revealError, setRevealError] = useState('')
  const [revealed, setRevealed] = useState<{ pan?: string; bank_account?: string }>({})

  const detail = useAsync<EmployeeDetail>(
    `hrms:emp:${employeeId}:${rev}`,
    () => loadEmployee(employeeId),
    { enabled: Boolean(employeeId) },
  )
  const history = useAsync<EmployeeHistoryItem[]>(
    `hrms:emp-history:${employeeId}:${tab}:${rev}`,
    () => loadEmployeeHistory(employeeId),
    { enabled: tab === 'history' && Boolean(employeeId) },
  )

  const emp = detail.data
  const [edits, setEdits] = useState<Partial<EmployeeInput>>({})
  const form: Partial<EmployeeInput> = emp
    ? {
        personal_email: edits.personal_email ?? emp.personal_email ?? '',
        alternate_phone: edits.alternate_phone ?? emp.alternate_phone ?? '',
        date_of_birth: edits.date_of_birth ?? emp.date_of_birth ?? '',
        gender: edits.gender ?? emp.gender ?? '',
        blood_group: edits.blood_group ?? emp.blood_group ?? '',
        address: edits.address ?? emp.address ?? '',
        permanent_address: edits.permanent_address ?? emp.permanent_address ?? '',
        emergency_contact_name: edits.emergency_contact_name ?? emp.emergency_contact_name ?? '',
        emergency_contact_phone: edits.emergency_contact_phone ?? emp.emergency_contact_phone ?? '',
        probation_end_date: edits.probation_end_date ?? emp.probation_end_date ?? '',
        grade: edits.grade ?? emp.grade ?? '',
        statutory_uan: edits.statutory_uan ?? emp.statutory_uan ?? '',
        pf_no: edits.pf_no ?? emp.pf_no ?? '',
        esic_no: edits.esic_no ?? emp.esic_no ?? '',
        bank_name: edits.bank_name ?? emp.bank_name ?? '',
        bank_ifsc: edits.bank_ifsc ?? emp.bank_ifsc ?? '',
        pan: edits.pan ?? '',
        bank_account: edits.bank_account ?? '',
      }
    : edits
  const setForm = setEdits

  async function saveChanges(e: FormEvent) {
    e.preventDefault()
    if (!emp) return
    setSaving(true)
    setSaveError('')
    setSaveNotice('')
    try {
      const payload: EmployeeInput = {
        full_name: emp.full_name,
        email: emp.email,
        phone: emp.phone,
        employment_type: emp.employment_type,
        worker_kind: emp.worker_kind,
        joined_on: emp.joined_on,
        department_id: emp.department_id,
        manager_id: emp.manager_id,
        project_ids: emp.projects.map((p) => p.id),
        personal_email: form.personal_email || null,
        alternate_phone: form.alternate_phone || null,
        date_of_birth: form.date_of_birth || null,
        gender: form.gender || null,
        blood_group: form.blood_group || null,
        address: form.address || null,
        permanent_address: form.permanent_address || null,
        emergency_contact_name: form.emergency_contact_name || null,
        emergency_contact_phone: form.emergency_contact_phone || null,
        probation_end_date: form.probation_end_date || null,
        grade: form.grade || null,
        statutory_uan: form.statutory_uan || null,
        pf_no: form.pf_no || null,
        esic_no: form.esic_no || null,
        bank_name: form.bank_name || null,
        bank_ifsc: form.bank_ifsc || null,
        ...(form.pan?.trim() ? { pan: form.pan.trim() } : {}),
        ...(form.bank_account?.trim() ? { bank_account: form.bank_account.trim() } : {}),
      }
      await updateEmployee(emp.id, payload)
      setSaveNotice('Profile updated.')
      setEdits({})
      setRev((r) => r + 1)
    } catch (err) {
      setSaveError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function submitReveal(e: FormEvent) {
    e.preventDefault()
    if (!emp || !revealField) return
    setRevealing(true)
    setRevealError('')
    try {
      const res = await revealEmployeeSensitive(emp.id, revealField, revealReason.trim())
      setRevealed((prev) => ({ ...prev, [revealField]: res.value }))
      setRevealField(null)
      setRevealReason('')
      setRev((r) => r + 1)
    } catch (err) {
      setRevealError(errorMessage(err))
    } finally {
      setRevealing(false)
    }
  }

  if (detail.loading && !emp) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="People" title="Employee profile" />
        <PageShimmer label="Loading employee profile" variant="form" rows={6} />
      </div>
    )
  }

  if (detail.error) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="People" title="Employee profile" />
        <Problem>{errorMessage(detail.error)}</Problem>
      </div>
    )
  }

  if (!emp) {
    return (
      <EmptyState
        title="Employee not found"
        description="This employee record may have been archived or removed."
        action={
          <Link to="/hrms/employees">
            <Button>Back to employees</Button>
          </Link>
        }
      />
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={emp.employee_code}
        title={emp.full_name}
        subtitle={`${emp.department_name ?? 'No department'} · ${KIND_LABEL[emp.worker_kind]} · ${EMPLOYMENT_LABEL[emp.employment_type]}`}
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={EMPLOYEE_TONE[emp.status]}>{EMPLOYEE_STATUS_LABEL[emp.status]}</Badge>
            <Link to="/hrms/employees">
              <Button size="sm">
                <ArrowLeft size={14} className="mr-1.5" />
                Back to list
              </Button>
            </Link>
          </div>
        }
      />

      <Segmented
        value={tab}
        onChange={(v) => {
          setSaveError('')
          setSaveNotice('')
          setTab(v)
        }}
        options={[
          { id: 'overview', label: 'Overview' },
          { id: 'personal', label: 'Personal & Emergency' },
          { id: 'employment', label: 'Employment & Projects' },
          { id: 'bank', label: 'Bank & Statutory' },
          { id: 'history', label: 'History' },
        ]}
      />

      {saveError && <Problem>{saveError}</Problem>}
      {saveNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {saveNotice}
        </div>
      )}

      {tab === 'overview' && <OverviewTab emp={emp} />}

      {tab === 'personal' && (
        <Card className="p-5">
          <form onSubmit={saveChanges} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField label="Personal email">
                <Input
                  type="email"
                  disabled={!canManage}
                  value={form.personal_email ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, personal_email: e.target.value }))}
                />
              </FormField>
              <FormField label="Alternate phone">
                <Input
                  disabled={!canManage}
                  value={form.alternate_phone ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, alternate_phone: e.target.value }))}
                />
              </FormField>
              <FormField label="Date of birth">
                <Input
                  type="date"
                  disabled={!canManage}
                  value={form.date_of_birth ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, date_of_birth: e.target.value }))}
                />
              </FormField>
              <FormField label="Gender">
                <select
                  className={SELECT}
                  disabled={!canManage}
                  value={form.gender ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))}
                >
                  <option value="">Not specified</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </FormField>
              <FormField label="Blood group">
                <Input
                  disabled={!canManage}
                  placeholder="e.g. O+"
                  value={form.blood_group ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, blood_group: e.target.value }))}
                />
              </FormField>
              <FormField label="Emergency contact name">
                <Input
                  disabled={!canManage}
                  value={form.emergency_contact_name ?? ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, emergency_contact_name: e.target.value }))
                  }
                />
              </FormField>
              <FormField label="Emergency contact phone">
                <Input
                  disabled={!canManage}
                  value={form.emergency_contact_phone ?? ''}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, emergency_contact_phone: e.target.value }))
                  }
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Current address">
                <Textarea
                  rows={2}
                  disabled={!canManage}
                  value={form.address ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                />
              </FormField>
              <FormField label="Permanent address">
                <Textarea
                  rows={2}
                  disabled={!canManage}
                  value={form.permanent_address ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, permanent_address: e.target.value }))}
                />
              </FormField>
            </div>
            {canManage && (
              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save personal details'}
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'employment' && (
        <div className="space-y-4">
          <Card className="p-5">
            <form onSubmit={saveChanges} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <FormField label="Grade / Band">
                  <Input
                    disabled={!canManage}
                    placeholder="e.g. L3 / Senior"
                    value={form.grade ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, grade: e.target.value }))}
                  />
                </FormField>
                <FormField label="Probation end date">
                  <Input
                    type="date"
                    disabled={!canManage}
                    value={form.probation_end_date ?? ''}
                    onChange={(e) => setForm((f) => ({ ...f, probation_end_date: e.target.value }))}
                  />
                </FormField>
                <FormField label="Reporting manager">
                  <Input disabled value={emp.manager_name ?? 'None'} />
                </FormField>
                <FormField label="Joined on">
                  <Input disabled value={fmtDayYear(emp.joined_on)} />
                </FormField>
                <FormField label="User login email">
                  <Input disabled value={emp.user_email ?? 'Not linked'} />
                </FormField>
                <FormField label="Portal role">
                  <Input disabled value={emp.user_role_name ?? 'Not linked'} />
                </FormField>
              </div>
              {canManage && (
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save employment details'}
                  </Button>
                </div>
              )}
            </form>
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Assigned projects</h3>
            {emp.projects.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--ink-soft)]">No projects assigned.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {emp.projects.map((p) => (
                  <Badge key={p.id} tone="neutral">
                    {p.name}
                  </Badge>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'bank' && (
        <Card className="p-5">
          <form onSubmit={saveChanges} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <FormField label="UAN">
                <Input
                  disabled={!canManage}
                  value={form.statutory_uan ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, statutory_uan: e.target.value }))}
                />
              </FormField>
              <FormField label="PF number">
                <Input
                  disabled={!canManage}
                  value={form.pf_no ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, pf_no: e.target.value }))}
                />
              </FormField>
              <FormField label="ESIC number">
                <Input
                  disabled={!canManage}
                  value={form.esic_no ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, esic_no: e.target.value }))}
                />
              </FormField>
              <FormField label="Bank name">
                <Input
                  disabled={!canManage}
                  value={form.bank_name ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, bank_name: e.target.value }))}
                />
              </FormField>
              <FormField label="Bank IFSC">
                <Input
                  disabled={!canManage}
                  value={form.bank_ifsc ?? ''}
                  onChange={(e) => setForm((f) => ({ ...f, bank_ifsc: e.target.value }))}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-[var(--line)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
                    PAN
                  </span>
                  {canReveal && emp.pan_last4 && (
                    <Button
                      size="sm"
                      type="button"
                      onClick={() => {
                        setRevealError('')
                        setRevealField('pan')
                      }}
                    >
                      <Eye size={13} className="mr-1.5" />
                      Reveal
                    </Button>
                  )}
                </div>
                <p className="font-mono text-sm text-[var(--ink)]">
                  {revealed.pan ?? (emp.pan_last4 ? `••••••${emp.pan_last4}` : 'Not recorded')}
                </p>
                {canManage && (
                  <FormField label="Replace PAN">
                    <Input
                      placeholder="Enter new PAN to seal"
                      value={form.pan ?? ''}
                      onChange={(e) => setForm((f) => ({ ...f, pan: e.target.value }))}
                    />
                  </FormField>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">
                    Bank account
                  </span>
                  {canReveal && emp.bank_account_last4 && (
                    <Button
                      size="sm"
                      type="button"
                      onClick={() => {
                        setRevealError('')
                        setRevealField('bank_account')
                      }}
                    >
                      <Eye size={13} className="mr-1.5" />
                      Reveal
                    </Button>
                  )}
                </div>
                <p className="font-mono text-sm text-[var(--ink)]">
                  {revealed.bank_account ??
                    (emp.bank_account_last4 ? `••••••••${emp.bank_account_last4}` : 'Not recorded')}
                </p>
                {canManage && (
                  <FormField label="Replace bank account">
                    <Input
                      placeholder="Enter new account number to seal"
                      value={form.bank_account ?? ''}
                      onChange={(e) => setForm((f) => ({ ...f, bank_account: e.target.value }))}
                    />
                  </FormField>
                )}
              </div>
            </div>

            {canManage && (
              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? 'Saving…' : 'Save statutory & bank details'}
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === 'history' && (
        <Card className="p-5">
          {history.loading ? (
            <ListShimmer label="Loading audit history" rows={4} />
          ) : history.error ? (
            <Problem>{errorMessage(history.error)}</Problem>
          ) : (history.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="No history recorded yet"
              description="Changes to employee profile, status, or sensitive reveals appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {history.data!.map((h) => (
                <div
                  key={h.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="neutral">{h.event_type}</Badge>
                      <span className="text-sm font-medium text-[var(--ink)]">{h.field_name}</span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-soft)]">
                      {h.previous_value ? `${h.previous_value} → ` : ''}
                      {h.new_value ?? '—'}
                    </p>
                  </div>
                  <span className="text-xs text-[var(--ink-soft)]">{fmtDayTime(h.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={revealField !== null}
        onClose={() => setRevealField(null)}
        title={`Reveal ${revealField === 'pan' ? 'PAN' : 'bank account'}`}
      >
        <form onSubmit={submitReveal} className="space-y-4">
          <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldCheck size={16} className="mt-0.5 shrink-0" />
            <span>Every reveal is logged in the employee audit history with your reason.</span>
          </div>
          {revealError && <Problem>{revealError}</Problem>}
          <FormField label="Reason for viewing" required>
            <Input
              required
              minLength={3}
              placeholder="e.g. Payroll bank verification"
              value={revealReason}
              onChange={(e) => setRevealReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => setRevealField(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={revealing || revealReason.trim().length < 3}
            >
              {revealing ? 'Revealing…' : 'Confirm reveal'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function OverviewTab({ emp }: { emp: EmployeeDetail }) {
  const rows = [
    ['Employee code', emp.employee_code],
    ['Work email', emp.email ?? '—'],
    ['Work phone', emp.phone ?? '—'],
    ['Department', emp.department_name ?? '—'],
    ['Reporting manager', emp.manager_name ?? '—'],
    ['Joined on', fmtDayYear(emp.joined_on)],
    ['Grade', emp.grade ?? '—'],
    ['Probation ends', emp.probation_end_date ? fmtDayYear(emp.probation_end_date) : '—'],
    ['PAN', emp.pan_last4 ? `••••••${emp.pan_last4}` : '—'],
    ['Bank account', emp.bank_account_last4 ? `••••••••${emp.bank_account_last4}` : '—'],
  ]
  return (
    <Card className="p-5">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[var(--line)] px-3.5 py-2.5">
            <dt className="text-xs text-[var(--ink-soft)]">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium text-[var(--ink)]">{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}
