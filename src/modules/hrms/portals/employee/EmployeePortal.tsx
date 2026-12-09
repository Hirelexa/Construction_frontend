import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileText,
  Info,
  MapPin,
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

const SELECT_CLASS =
  'h-[38px] w-full rounded-control border border-line-input bg-surface px-[12px] text-input text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] duration-150 hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-60'

const SOURCE_LABELS: Record<string, string> = {
  qr_gps: 'QR + GPS',
  biometric: 'Biometric',
  manual: 'Manual',
}

function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatAttendanceSource(source: string) {
  return SOURCE_LABELS[source] ?? source.replace(/_/g, ' ')
}

function leaveDaysBetween(start: string, end: string): number | null {
  if (!start || !end) return null
  const from = new Date(`${start}T00:00:00`)
  const to = new Date(`${end}T00:00:00`)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return null
  return Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1
}

function formatDays(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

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
      <h1 className="sr-only">My profile</h1>
      <div
        role="status"
        className="flex items-start gap-2.5 rounded-card border border-line/80 bg-surface px-4 py-3 text-caption text-foreground-body shadow-xs"
      >
        <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-brand" />
        <span>Profile details are read-only. To make any change, please request HR.</span>
      </div>
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div>
            <Text as="h2" variant="subheading">
              Employee Profile
            </Text>
            <Text variant="caption" tone="muted">
              Personal and employment details on record
            </Text>
          </div>
          <Badge tone={p.status === 'active' ? 'success' : 'neutral'}>{p.status}</Badge>
        </div>
        <form onSubmit={(event) => event.preventDefault()} className="grid gap-4 md:grid-cols-2">
          <ProfileField label="Name" value={p.full_name} />
          <ProfileField label="Employee ID" value={p.employee_code} />
          <ProfileField label="Email" value={p.email} />
          <ProfileField label="Phone" value={p.phone} />
          <ProfileField label="Designation" value={p.designation} />
          <ProfileField label="Employment type" value={p.employment_type.replace('_', ' ')} />
          <ProfileField label="Status" value={p.status} />
          <ProfileField label="Joined" value={fmtDay(p.joined_on)} />
          <ProfileField label="Address" value={p.address} multiline className="md:col-span-2" />
          <ProfileField label="Emergency contact" value={p.emergency_contact_name} />
          <ProfileField label="Emergency phone" value={p.emergency_contact_phone} />
        </form>
      </Card>
    </div>
  )
}

function ProfileField({
  label,
  value,
  multiline = false,
  className,
}: {
  label: string
  value: string | null
  multiline?: boolean
  className?: string
}) {
  const displayValue = value?.trim() || 'N/A'
  const controlClass =
    'bg-canvas/70 text-foreground-ink cursor-default read-only:hover:border-line-input read-only:focus:border-line-input read-only:focus:ring-0'

  return (
    <div className={className}>
      <FormField label={label}>
        {multiline ? (
          <Textarea
            value={displayValue}
            readOnly
            aria-readonly="true"
            rows={2}
            className={controlClass}
          />
        ) : (
          <Input value={displayValue} readOnly aria-readonly="true" className={controlClass} />
        )}
      </FormField>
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
      <h1 className="sr-only">My attendance</h1>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale text-brand">
              <Clock size={18} aria-hidden="true" />
            </span>
            <div>
              <Text variant="caption" tone="muted">
                {result.data.employee_name ?? 'Employee'}
              </Text>
              <Text as="h2" variant="subheading">
                {open ? 'Checked in' : 'Not checked in'}
              </Text>
            </div>
          </div>
          <Badge tone={open ? 'success' : 'neutral'}>
            {open ? `In since ${formatClock(open.check_in_at)}` : 'Off shift'}
          </Badge>
        </div>

        {open && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-control border border-line/80 bg-canvas/70 px-3 py-2 text-caption text-foreground-body">
            <MapPin size={14} aria-hidden="true" className="shrink-0 text-brand" />
            <span>
              Active at <strong>{open.work_site_name ?? 'Site'}</strong> · Checked in at{' '}
              {formatClock(open.check_in_at)}
            </span>
          </div>
        )}

        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={submitPunch}>
          <FormField label="Scan or enter the site QR token">
            <Input
              value={qrToken}
              onChange={(event) => setQrToken(event.target.value)}
              placeholder="Paste or scan site QR code"
              autoComplete="off"
              minLength={10}
              maxLength={100}
              required
            />
          </FormField>
          <div className="self-end">
            <Button
              type="submit"
              variant={open ? 'outline' : 'primary'}
              disabled={busy || !qrToken.trim()}
              className="w-full md:w-auto md:min-w-[120px]"
            >
              {busy ? 'Checking location…' : open ? 'Check out' : 'Check in'}
            </Button>
          </div>
        </form>

        <div className="mt-3 flex items-center gap-2 rounded-control bg-canvas px-3 py-2 text-caption text-foreground-muted">
          <MapPin size={14} aria-hidden="true" className="shrink-0 text-brand" />
          <span>
            Location permission is required. The site QR scan determines whether you check in or
            out.
          </span>
        </div>
      </Card>

      {recent.length === 0 ? (
        <Card>
          <EmptyState
            title="No attendance in the last two weeks"
            description="Your QR check-ins and recorded shifts will appear here."
          />
        </Card>
      ) : (
        <Card padded={false}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <Text as="h3" variant="subheading">
                Recent attendance
              </Text>
              <Text variant="caption" tone="muted">
                Last 14 days
              </Text>
            </div>
            <Badge tone="neutral">
              {recent.length} {recent.length === 1 ? 'record' : 'records'}
            </Badge>
          </div>
          <ul className="divide-y divide-line">
            {recent.map((record) => (
              <li
                key={record.id}
                className="grid gap-2 px-4 py-3.5 sm:grid-cols-[140px_1fr_auto] sm:items-center"
              >
                <span className="font-medium text-foreground-ink">
                  {fmtDayYear(record.work_date)}
                </span>
                <div className="flex flex-col gap-0.5">
                  <span className="text-body text-foreground-ink">
                    {formatClock(record.check_in_at)} –{' '}
                    {record.check_out_at ? formatClock(record.check_out_at) : 'Active'}
                  </span>
                  <span className="text-caption text-foreground-muted">
                    {record.work_site_name ?? 'N/A'} · {formatAttendanceSource(record.source)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <span className="rounded-full bg-canvas px-2.5 py-1 text-caption font-medium text-foreground-ink">
                    {record.hours ? `${record.hours} hrs` : 'In progress'}
                  </span>
                  {record.corrected && <Badge tone="info">Corrected</Badge>}
                </div>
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

  const { policies, requests } = data.data
  const policyNames = new Map(policies.map((policy) => [policy.id, policy.name]))
  const currentYear = new Date().getFullYear()
  const balances = new Map(
    policies.map((policy) => {
      const quota = Number(policy.annual_quota_days) || 0
      let approvedDays = 0
      let pendingDays = 0
      for (const request of requests) {
        if (request.policy_id !== policy.id) continue
        const requestYear = new Date(`${request.start_date}T00:00:00`).getFullYear()
        if (requestYear !== currentYear) continue
        const days = Number(request.days_count) || 0
        if (request.status === 'approved') approvedDays += days
        else if (request.status === 'pending') pendingDays += days
      }
      const remaining = Math.max(0, quota - approvedDays)
      return [policy.id, { quota, approvedDays, pendingDays, remaining }]
    }),
  )
  const selectedBalance = policyId ? balances.get(policyId) : undefined
  const selectedDays = leaveDaysBetween(start, end)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await requestMyLeave({ policy_id: policyId, start_date: start, end_date: end, reason })
      setStart('')
      setEnd('')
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
      <h1 className="sr-only">Leave self-service</h1>
      {policies.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {policies.map((policy) => {
            const selected = policy.id === policyId
            const balance = balances.get(policy.id)
            const quota = balance?.quota ?? 0
            const remaining = balance?.remaining ?? quota
            const approvedDays = balance?.approvedDays ?? 0
            const pendingDays = balance?.pendingDays ?? 0
            return (
              <button
                key={policy.id}
                type="button"
                onClick={() => setPolicyId(policy.id)}
                className={`flex flex-col gap-2 rounded-card border p-3.5 text-left transition ${
                  selected
                    ? 'border-brand bg-pale/50 shadow-xs'
                    : 'border-line/80 bg-surface hover:border-brand/40'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate text-body font-medium text-foreground-ink">
                    {policy.name}
                  </span>
                  <Badge tone={policy.is_paid ? 'success' : 'neutral'}>
                    {policy.is_paid ? 'Paid' : 'Unpaid'}
                  </Badge>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-subheading font-semibold text-foreground-ink">
                    {quota > 0
                      ? `${formatDays(remaining)} ${remaining === 1 ? 'day' : 'days'} left`
                      : 'No annual limit'}
                  </span>
                  {quota > 0 && (
                    <span className="text-caption text-foreground-muted">
                      of {formatDays(quota)} / year
                    </span>
                  )}
                </div>
                <div className="text-caption text-foreground-muted">
                  {formatDays(approvedDays)} used
                  {pendingDays > 0 ? ` · ${formatDays(pendingDays)} pending` : ''}
                </div>
              </button>
            )
          })}
        </div>
      )}

      <Card>
        <div className="mb-4 border-b border-line pb-3">
          <Text as="h2" variant="subheading">
            Request leave
          </Text>
          <Text variant="caption" tone="muted">
            Select a leave type, dates, and a brief reason for HR review.
          </Text>
        </div>

        <form className="grid gap-4 md:grid-cols-2" onSubmit={submit}>
          <div className="flex flex-col gap-2 md:col-span-2">
            <FormField label="Leave type">
              <select
                className={SELECT_CLASS}
                disabled={policies.length === 0}
                value={policyId}
                onChange={(event) => setPolicyId(event.target.value)}
                required
              >
                <option value="">
                  {policies.length === 0
                    ? 'No active leave types available'
                    : 'Select a leave type'}
                </option>
                {policies.map((policy) => (
                  <option key={policy.id} value={policy.id}>
                    {policy.name}
                  </option>
                ))}
              </select>
            </FormField>
            {selectedBalance && (
              <p className="text-caption text-foreground-muted">
                {selectedBalance.quota > 0
                  ? `Available balance: ${formatDays(selectedBalance.remaining)} of ${formatDays(selectedBalance.quota)} days remaining (${formatDays(selectedBalance.approvedDays)} used${
                      selectedBalance.pendingDays > 0
                        ? `, ${formatDays(selectedBalance.pendingDays)} pending`
                        : ''
                    }).`
                  : `${formatDays(selectedBalance.approvedDays)} days used this year.`}
              </p>
            )}
            {policies.length === 0 && (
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
              min={start || undefined}
              value={end}
              onChange={(event) => setEnd(event.target.value)}
              required
            />
          </FormField>

          <div className="md:col-span-2">
            <FormField label="Reason">
              <Textarea
                rows={2}
                placeholder="Share a brief reason for your leave request"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 md:col-span-2">
            <Text variant="caption" tone="muted">
              {selectedDays !== null
                ? `Selected duration: ${selectedDays} ${selectedDays === 1 ? 'day' : 'days'}`
                : 'Select start and end dates to preview duration.'}
            </Text>
            <Button type="submit" disabled={busy || !policyId || !start || !end}>
              {busy ? 'Submitting…' : 'Submit request'}
            </Button>
          </div>
        </form>
      </Card>

      <Card padded={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <Text as="h3" variant="subheading">
            Leave requests
          </Text>
          <Badge tone="neutral">
            {requests.length} {requests.length === 1 ? 'request' : 'requests'}
          </Badge>
        </div>
        <ul className="divide-y divide-line">
          {requests.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-medium text-foreground-ink">
                    {policyNames.get(request.policy_id) ?? 'Leave'} · {fmtDay(request.start_date)} –{' '}
                    {fmtDay(request.end_date)}
                  </span>
                  <span className="text-caption text-foreground-muted">
                    ({request.days_count} {Number(request.days_count) === 1 ? 'day' : 'days'})
                  </span>
                </div>
                <span className="text-caption text-foreground-muted">
                  {request.reason?.trim() || 'No reason provided'}
                  {request.review_note ? ` · HR note: ${request.review_note}` : ''}
                </span>
              </div>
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
          {requests.length === 0 && (
            <li className="px-4 py-6 text-center text-caption text-foreground-muted">
              No leave requests yet.
            </li>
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
      <h1 className="sr-only">Payslips</h1>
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
      <h1 className="sr-only">Attendance regularisation</h1>
      <Card>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={submit}>
          <FormField label="Attendance date">
            <select
              className={SELECT_CLASS}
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
              className={SELECT_CLASS}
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
          <div className="md:col-span-2">
            <FormField label="Reason">
              <Textarea
                rows={2}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </FormField>
          </div>
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" disabled={busy || !recordId}>
              {busy ? 'Submitting…' : 'Submit request'}
            </Button>
          </div>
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
