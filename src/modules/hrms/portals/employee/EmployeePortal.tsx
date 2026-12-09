import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ClipboardCheck,
  FileText,
  UserRound,
} from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Text,
  Textarea,
  useToast,
} from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay, fmtDayYear } from '@shared/utils/format'
import {
  loadMyAttendance,
  loadMyLeave,
  loadMyPayslips,
  loadMyProfile,
  loadMyRegularisations,
  punchMyAttendance,
  requestMyLeave,
  requestRegularisation,
  type EmployeeAttendanceRecord,
} from './api'

const HOME_RETURN_PATHS = new Set([
  '/hrms/me/profile',
  '/hrms/me/attendance',
  '/hrms/me/leave',
  '/hrms/me/payslips',
])

export default function EmployeePortal() {
  const { pathname } = useLocation()

  return (
    <div className="flex flex-col gap-4">
      {HOME_RETURN_PATHS.has(pathname) && (
        <Link
          to="/hrms/me/home"
          className="inline-flex w-fit items-center gap-1 text-caption font-medium text-foreground-body transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to home
        </Link>
      )}
      <Routes>
        <Route index element={<EmployeeHome />} />
        <Route path="home" element={<EmployeeHome />} />
        <Route path="profile" element={<EmployeeProfile />} />
        <Route path="attendance" element={<EmployeeAttendance />} />
        <Route path="leave" element={<EmployeeLeave />} />
        <Route path="payslips" element={<EmployeePayslips />} />
        <Route path="regularisation" element={<EmployeeRegularisation />} />
        <Route path="*" element={<Navigate to="home" replace />} />
      </Routes>
    </div>
  )
}

function EmployeeHome() {
  const profile = useAsync('hrms:me:profile', loadMyProfile)
  const leave = useAsync('hrms:me:leave', loadMyLeave)
  const payslips = useAsync('hrms:me:payslips', loadMyPayslips)
  if (profile.error !== undefined) return <ErrorState error={profile.error} />
  if (!profile.data) return <p className="text-body text-foreground-muted">Loading your space…</p>

  const actions = [
    {
      to: '/hrms/me/profile',
      label: 'View profile',
      description: 'Your personal details',
      icon: UserRound,
    },
    {
      to: '/hrms/me/attendance',
      label: 'My attendance',
      description: 'Check in and view history',
      icon: ClipboardCheck,
    },
    {
      to: '/hrms/me/leave',
      label: 'Request leave',
      description: 'Apply or check requests',
      icon: CalendarDays,
    },
    {
      to: '/hrms/me/payslips',
      label: 'View payslips',
      description: 'Review your pay',
      icon: FileText,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Employee self-service"
        title={`Welcome, ${profile.data.full_name}`}
        subtitle="Your profile, attendance, leave and payslips."
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card className="min-w-0 p-3 sm:p-card">
          <Text variant="caption" tone="muted">
            Employee ID
          </Text>
          <p className="mt-1 truncate text-subheading text-foreground-ink">
            {profile.data.employee_code}
          </p>
        </Card>
        <Card className="min-w-0 p-3 sm:p-card">
          <Text variant="caption" tone="muted">
            Leave requests
          </Text>
          <p className="mt-1 text-subheading text-foreground-ink">
            {leave.data?.requests.filter((request) => request.status === 'pending').length ?? '—'}{' '}
            pending
          </p>
        </Card>
        <Card className="min-w-0 p-3 sm:p-card">
          <Text variant="caption" tone="muted">
            Payslips
          </Text>
          <p className="mt-1 text-subheading text-foreground-ink">
            {payslips.data?.total ?? '—'} available
          </p>
        </Card>
      </div>
      <section aria-label="Quick actions">
        <Text as="h2" variant="subheading">
          Quick actions
        </Text>
        <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map(({ to, label, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex min-h-28 flex-col justify-between rounded-card border border-line/80 bg-surface p-3 no-underline shadow-[0_1px_2px_rgb(16_40_34/0.04),0_10px_28px_-16px_rgb(16_40_34/0.14)] transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:p-4"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-pale text-brand">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="mt-3 flex items-center justify-between gap-1">
                <span className="min-w-0 text-caption font-semibold text-foreground-ink">
                  {label}
                </span>
                <ArrowUpRight
                  size={15}
                  aria-hidden="true"
                  className="shrink-0 text-brand transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </span>
              <span className="mt-1 text-[11px] leading-4 text-foreground-muted">
                {description}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}

function EmployeeProfile() {
  const result = useAsync('hrms:me:profile', loadMyProfile)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <p className="text-body text-foreground-muted">Loading profile…</p>
  const p = result.data
  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="My space" title="My profile" />
      <Card className="grid gap-4 md:grid-cols-2">
        <ProfileField label="Name" value={p.full_name} />
        <ProfileField label="Employee ID" value={p.employee_code} />
        <ProfileField label="Email" value={p.email} />
        <ProfileField label="Phone" value={p.phone} />
        <ProfileField label="Designation" value={p.designation} />
        <ProfileField label="Employment type" value={p.employment_type.replace('_', ' ')} />
        <ProfileField label="Status" value={p.status} />
        <ProfileField label="Joined" value={fmtDay(p.joined_on)} />
        <ProfileField label="Address" value={p.address} />
        <ProfileField label="Emergency contact" value={p.emergency_contact_name} />
        <ProfileField label="Emergency phone" value={p.emergency_contact_phone} />
      </Card>
    </div>
  )
}

function ProfileField({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text as="p" variant="body">
        {value || 'Not provided'}
      </Text>
    </div>
  )
}

function EmployeeAttendance() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const [qrToken, setQrToken] = useState('')
  const [busy, setBusy] = useState(false)
  const result = useAsync(`hrms:me:attendance:${revision}`, loadMyAttendance)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <p className="text-body text-foreground-muted">Loading attendance…</p>
  const { open_record: open, recent } = result.data

  const submitPunch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!navigator.geolocation) {
      toast('Location access is required to record attendance.')
      return
    }
    setBusy(true)
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        })
      })
      const response = await punchMyAttendance({
        qr_token: qrToken.trim(),
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy_m: position.coords.accuracy,
      })
      setQrToken('')
      setRevision((value) => value + 1)
      toast(
        `${response.action === 'check_in' ? 'Checked in' : 'Checked out'} at ${response.site_name}.`,
      )
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="My space" title="My attendance" />
      <Card>
        <Text variant="caption" tone="muted">
          {result.data.employee_name}
        </Text>
        <Text as="p" variant="subheading">
          {open
            ? `Checked in at ${new Date(open.check_in_at).toLocaleTimeString()}`
            : 'Not checked in'}
        </Text>
        {open && (
          <Text variant="caption" tone="muted">
            {open.work_site_name ?? 'Site'}
          </Text>
        )}
        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={submitPunch}>
          <FormField label="Scan or enter the site QR token">
            <Input
              value={qrToken}
              onChange={(event) => setQrToken(event.target.value)}
              autoComplete="off"
              minLength={10}
              maxLength={100}
              required
            />
          </FormField>
          <div className="self-end">
            <Button type="submit" disabled={busy || !qrToken.trim()}>
              {busy ? 'Checking location…' : open ? 'Check out' : 'Check in'}
            </Button>
          </div>
        </form>
        <Text variant="caption" tone="muted">
          Location permission is required. The site QR scan determines whether you check in or out.
        </Text>
      </Card>
      {recent.length === 0 ? (
        <EmptyState title="No attendance in the last two weeks" />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {recent.map((record) => (
              <li key={record.id} className="flex flex-wrap gap-4 px-4 py-3">
                <span>{fmtDayYear(record.work_date)}</span>
                <span>
                  {new Date(record.check_in_at).toLocaleTimeString()} –{' '}
                  {record.check_out_at
                    ? new Date(record.check_out_at).toLocaleTimeString()
                    : 'Open'}
                </span>
                <span>{record.hours ?? '—'} hours</span>
                <span className="text-caption text-foreground-muted">
                  {record.work_site_name ?? '—'} · {record.source}
                </span>
                {record.corrected && <Badge tone="info">Corrected</Badge>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function EmployeeLeave() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const data = useAsync(`hrms:me:leave:${revision}`, loadMyLeave)
  const [policyId, setPolicyId] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  if (data.error !== undefined) return <ErrorState error={data.error} />
  if (!data.data) return <p className="text-body text-foreground-muted">Loading leave…</p>

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await requestMyLeave({ policy_id: policyId, start_date: start, end_date: end, reason })
      setReason('')
      setRevision((value) => value + 1)
      toast('Leave request submitted.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="My space" title="Leave self-service" />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <div className="flex flex-col gap-2">
            <FormField label="Leave type">
              <select
                className="input"
                disabled={data.data.policies.length === 0}
                value={policyId}
                onChange={(event) => setPolicyId(event.target.value)}
                required
              >
                <option value="">
                  {data.data.policies.length === 0
                    ? 'No active leave types available'
                    : 'Select a leave type'}
                </option>
                {data.data.policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.name}
                  </option>
                ))}
              </select>
            </FormField>
            {data.data.policies.length === 0 && (
              <p className="text-caption text-foreground-muted" role="status">
                No active leave types are configured. Please ask HR to add an active leave policy.
              </p>
            )}
          </div>
          <FormField label="From">
            <Input
              type="date"
              value={start}
              onChange={(event) => setStart(event.target.value)}
              required
            />
          </FormField>
          <FormField label="To">
            <Input
              type="date"
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              required
            />
          </FormField>
          <FormField label="Reason">
            <Input value={reason} onChange={(event) => setReason(event.target.value)} />
          </FormField>
          <Button type="submit" disabled={busy || !policyId}>
            {busy ? 'Submitting…' : 'Submit request'}
          </Button>
        </form>
      </Card>
      <Card padded={false}>
        <ul className="divide-y divide-line">
          {data.data.requests.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span>
                {fmtDay(request.start_date)} – {fmtDay(request.end_date)} · {request.days_count}{' '}
                day(s)
              </span>
              <Badge
                tone={
                  request.status === 'approved'
                    ? 'success'
                    : request.status === 'pending'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {request.status}
              </Badge>
            </li>
          ))}
          {data.data.requests.length === 0 && (
            <li className="px-4 py-6 text-foreground-muted">No leave requests yet.</li>
          )}
        </ul>
      </Card>
    </div>
  )
}

function EmployeePayslips() {
  const result = useAsync('hrms:me:payslips', loadMyPayslips)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <p className="text-body text-foreground-muted">Loading payslips…</p>
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="My space"
        title="Payslips"
        subtitle="Only approved and paid payslips are shown."
      />
      {result.data.items.length === 0 ? (
        <EmptyState title="No payslips available" />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {result.data.items.map((slip) => (
            <Card key={slip.id}>
              <div className="flex justify-between gap-3">
                <Text as="h2" variant="subheading">
                  {slip.employee_name}
                </Text>
                <Badge tone="success">Net {slip.net_pay}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-caption">
                <span>Basic pay</span>
                <span>{slip.basic_pay}</span>
                <span>Allowances</span>
                <span>{slip.allowances}</span>
                <span>Overtime</span>
                <span>{slip.overtime_pay}</span>
                <span>Deductions</span>
                <span>{slip.lop_deduction}</span>
                <span>Gross pay</span>
                <span>{slip.gross_pay}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

function EmployeeRegularisation() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const attendance = useAsync('hrms:me:attendance', loadMyAttendance)
  const requests = useAsync(`hrms:me:regularisations:${revision}`, loadMyRegularisations)
  const [recordId, setRecordId] = useState('')
  const [punch, setPunch] = useState<'check_in_at' | 'check_out_at'>('check_in_at')
  const [timestamp, setTimestamp] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  if (attendance.error !== undefined) return <ErrorState error={attendance.error} />
  if (requests.error !== undefined) return <ErrorState error={requests.error} />
  if (!attendance.data || !requests.data)
    return <p className="text-body text-foreground-muted">Loading requests…</p>

  const records = attendance.data.recent
  const selected: EmployeeAttendanceRecord | undefined = records.find(
    (item) => item.id === recordId,
  )
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selected || !timestamp) return
    setBusy(true)
    try {
      await requestRegularisation({
        target_record_id: selected.id,
        proposed_changes: { [punch]: new Date(timestamp).toISOString() },
        reason,
      })
      setReason('')
      setRevision((value) => value + 1)
      toast('Regularisation request submitted.')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader eyebrow="My space" title="Attendance regularisation" />
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Attendance date">
            <select
              className="input"
              value={recordId}
              onChange={(event) => setRecordId(event.target.value)}
              required
            >
              <option value="">Select a record</option>
              {records.map((record) => (
                <option key={record.id} value={record.id}>
                  {fmtDay(record.work_date)}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Punch to correct">
            <select
              className="input"
              value={punch}
              onChange={(event) => setPunch(event.target.value as typeof punch)}
            >
              <option value="check_in_at">Check in</option>
              <option value="check_out_at">Check out</option>
            </select>
          </FormField>
          <FormField label="Correct time">
            <Input
              type="datetime-local"
              value={timestamp}
              onChange={(event) => setTimestamp(event.target.value)}
              required
            />
          </FormField>
          <FormField label="Reason">
            <Textarea value={reason} onChange={(event) => setReason(event.target.value)} required />
          </FormField>
          <Button type="submit" disabled={busy || !recordId}>
            {busy ? 'Submitting…' : 'Submit request'}
          </Button>
        </form>
      </Card>
      <Card padded={false}>
        <ul className="divide-y divide-line">
          {requests.data.items.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
            >
              <span>{request.reason}</span>
              <Badge
                tone={
                  request.status === 'approved'
                    ? 'success'
                    : request.status === 'pending'
                      ? 'warning'
                      : 'neutral'
                }
              >
                {request.status}
              </Badge>
            </li>
          ))}
          {requests.data.items.length === 0 && (
            <li className="px-4 py-6 text-foreground-muted">No regularisation requests.</li>
          )}
        </ul>
      </Card>
    </div>
  )
}

function ErrorState({ error }: { error: unknown }) {
  return (
    <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger">
      {errorMessage(error)}
    </p>
  )
}
