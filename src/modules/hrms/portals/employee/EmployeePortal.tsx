import { useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  CalendarDays,
  Camera,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  Info,
  UserRound,
} from 'lucide-react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { PageShimmer } from '../../TableShimmer'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  Pagination,
  Text,
  Textarea,
  useToast,
  type Column,
} from '@shared/components'
import { useAsync } from '@shared/api/useAsync'
import { fmtDay, fmtDayYear, inr } from '@shared/utils/format'
import { BRIGHT_TABLE_CLASS } from '../../ui'
import PayslipBreakdownModal from '../../PayslipBreakdownModal'
import {
  capitalizeStatus,
  formatPayMonth,
  payslipStatusTone,
  payslipTotalDeductions,
} from '../../hrmsApi'
import QrScannerModal from './QrScannerModal'
import { extractQrToken } from './qrToken'
import {
  createMyTimesheet,
  downloadMyPayslipPdf,
  loadMyAppraisals,
  loadMyAttendance,
  loadMyLeave,
  loadMyPayslipDetail,
  loadMyPayslips,
  loadMyProfile,
  loadMyProjects,
  loadMyRegularisations,
  loadMyTimesheets,
  punchMyAttendance,
  requestMyLeave,
  requestRegularisation,
  submitMyAppraisalSelfReview,
  type EmployeeAttendanceRecord,
  type LeaveRequest,
  type Payslip,
} from './api'

const HOME_RETURN_PATHS = new Set([
  '/hrms/me/profile',
  '/hrms/me/attendance',
  '/hrms/me/leave',
  '/hrms/me/payslips',
  '/hrms/me/timesheets',
  '/hrms/me/performance',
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
        <Route path="timesheets" element={<EmployeeTimesheets />} />
        <Route path="performance" element={<EmployeePerformance />} />
        <Route path="regularisation" element={<EmployeeRegularisation />} />
        <Route path="*" element={<Navigate to="/hrms/me/home" replace />} />
      </Routes>
    </div>
  )
}

function EmployeeHome() {
  const profile = useAsync('hrms:me:profile', loadMyProfile)
  const leave = useAsync('hrms:me:leave', loadMyLeave)
  const payslips = useAsync('hrms:me:payslips', loadMyPayslips)
  if (profile.error !== undefined) return <ErrorState error={profile.error} />
  if (!profile.data)
    return <PageShimmer label="Loading your space" header kpis={3} variant="cards" rows={4} />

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
    {
      to: '/hrms/me/timesheets',
      label: 'Timesheets',
      description: 'Log project hours',
      icon: Clock,
    },
    {
      to: '/hrms/me/performance',
      label: 'Performance',
      description: 'Self-review & goals',
      icon: Award,
    },
  ]

  const pendingLeaveCount =
    leave.data?.requests.filter((request) => request.status === 'pending').length ?? null
  const payslipCount = payslips.data?.total ?? null

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`Welcome, ${profile.data.full_name}`}
        subtitle="Your profile, attendance, leave and payslips."
        kpis={[
          {
            label: 'Employee ID',
            value: profile.data.employee_code,
            info: 'Assigned organization employee code',
          },
          {
            label: 'Leave requests',
            value: pendingLeaveCount !== null ? String(pendingLeaveCount) : '—',
            info: 'Pending leave applications awaiting approval',
          },
          {
            label: 'Payslips',
            value: payslipCount !== null ? String(payslipCount) : '—',
            info: 'Published monthly payslips ready to view or download',
          },
        ]}
      />
      <section aria-label="Your workspace" className="space-y-3">
        <Text as="h2" variant="subheading">
          Your workspace
        </Text>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map(({ to, label, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-center justify-between gap-4 rounded-card border border-line/80 bg-surface p-4 no-underline shadow-[0_1px_2px_rgb(16_40_34/0.04),0_10px_28px_-16px_rgb(16_40_34/0.14)] transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-pale text-brand">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="truncate text-body font-semibold text-foreground-ink">
                    {label}
                  </div>
                  <div className="truncate text-caption text-foreground-muted">{description}</div>
                </div>
              </div>
              <ArrowUpRight
                size={16}
                aria-hidden="true"
                className="shrink-0 text-foreground-muted transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand"
              />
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
  if (!result.data) return <PageShimmer label="Loading profile" variant="form" rows={6} />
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
        <div className="mb-4 border-b border-line pb-3">
          <Text as="h2" variant="subheading">
            Employee Profile
          </Text>
          <Text variant="caption" tone="muted">
            Personal and employment details on record
          </Text>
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
          <ProfileField label="Date of birth" value={p.date_of_birth ?? null} />
          <ProfileField label="Gender" value={p.gender ?? null} />
          <ProfileField label="Blood group" value={p.blood_group ?? null} />
          <ProfileField label="Personal email" value={p.personal_email ?? null} />
          <ProfileField label="Grade" value={p.grade ?? null} />
          <ProfileField label="Probation end" value={p.probation_end_date ?? null} />
          <ProfileField label="UAN" value={p.statutory_uan ?? null} />
          <ProfileField label="PF number" value={p.pf_no ?? null} />
          <ProfileField label="ESIC number" value={p.esic_no ?? null} />
          <ProfileField label="PAN" value={p.pan_last4 ? `••••••${p.pan_last4}` : null} />
          <ProfileField label="Bank" value={p.bank_name ?? null} />
          <ProfileField
            label="Bank account"
            value={p.bank_account_last4 ? `••••${p.bank_account_last4}` : null}
          />
          <ProfileField label="IFSC" value={p.bank_ifsc ?? null} />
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
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [qrToken, setQrToken] = useState('')
  const [scanning, setScanning] = useState(false)
  const [busy, setBusy] = useState(false)
  const offset = (page - 1) * rowsPerPage
  const result = useAsync(
    `hrms:me:attendance:${revision}:${page}:${rowsPerPage}`,
    () => loadMyAttendance({ limit: rowsPerPage, offset }),
    { freshFor: 0 },
  )
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <PageShimmer label="Loading attendance" kpis={2} rows={5} />
  const { open_record: open, recent } = result.data
  const totalRecords = result.data.total ?? recent.length

  const punchWithToken = async (rawToken: string) => {
    const token = extractQrToken(rawToken)
    if (!token) return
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
        qr_token: token,
        latitude: Number(position.coords.latitude.toFixed(6)),
        longitude: Number(position.coords.longitude.toFixed(6)),
        accuracy_m: Number(position.coords.accuracy.toFixed(1)),
      })
      setQrToken('')
      setPage(1)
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

  const submitPunch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void punchWithToken(qrToken)
  }

  const attendanceColumns: Column<EmployeeAttendanceRecord>[] = [
    {
      id: 'work_date',
      header: 'Date',
      render: (record) => (
        <span className="font-medium text-foreground-ink">{fmtDayYear(record.work_date)}</span>
      ),
    },
    {
      id: 'check_in',
      header: 'Check in',
      render: (record) => (
        <span className="text-foreground-ink">{formatClock(record.check_in_at)}</span>
      ),
    },
    {
      id: 'check_out',
      header: 'Check out',
      render: (record) =>
        record.check_out_at ? (
          <span className="text-foreground-ink">{formatClock(record.check_out_at)}</span>
        ) : (
          <Badge tone="success">Active</Badge>
        ),
    },
    {
      id: 'site',
      header: 'Site',
      render: (record) => (
        <span className="text-foreground-ink">{record.work_site_name ?? '—'}</span>
      ),
    },
    {
      id: 'method',
      header: 'Method',
      render: (record) => (
        <span className="text-foreground-body">{formatAttendanceSource(record.source)}</span>
      ),
    },
    {
      id: 'hours',
      header: 'Hours',
      render: (record) => (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={record.hours ? 'neutral' : 'info'}>
            {record.hours ? `${record.hours} hrs` : 'In progress'}
          </Badge>
          {record.corrected && <Badge tone="info">Corrected</Badge>}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="My attendance"
        subtitle="Scan a site QR code to check in or out, and review your attendance history."
        kpis={[
          {
            label: 'Shift status',
            value: open ? 'Checked in' : 'Off shift',
            info: open
              ? `Active at ${open.work_site_name ?? 'site'} since ${formatClock(open.check_in_at)}`
              : 'Not currently checked in at a work site',
          },
          {
            label: 'Total shifts',
            value: String(totalRecords),
            info: 'Total attendance entries recorded across all dates',
          },
        ]}
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pale text-brand">
              <Clock size={18} aria-hidden="true" />
            </span>
            <div>
              <Text as="h2" variant="subheading">
                {open ? `Checked in at ${open.work_site_name ?? 'Site'}` : 'Ready to check in'}
              </Text>
              <Text variant="caption" tone="muted">
                {open
                  ? `Started ${fmtDayYear(open.work_date)} at ${formatClock(open.check_in_at)}`
                  : 'Scan your site QR code at the gate to start your shift.'}
              </Text>
            </div>
          </div>
          <Button
            type="button"
            variant="primary"
            disabled={busy}
            onClick={() => setScanning(true)}
            className="w-full sm:w-auto"
          >
            <Camera size={15} className="mr-1.5" aria-hidden="true" />
            {open ? 'Scan QR to check out' : 'Scan QR to check in'}
          </Button>
        </div>

        <form className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]" onSubmit={submitPunch}>
          <FormField label="Or enter site code manually">
            <Input
              value={qrToken}
              onChange={(event) => setQrToken(event.target.value)}
              placeholder="Paste or type site QR code"
              autoComplete="off"
              minLength={10}
              maxLength={100}
              required
            />
          </FormField>
          <Button
            type="submit"
            variant="outline"
            disabled={busy || !qrToken.trim()}
            className="w-full self-end sm:w-auto md:min-w-[160px]"
          >
            {busy ? 'Checking location…' : open ? 'Check out with code' : 'Check in with code'}
          </Button>
        </form>
        <p className="mt-2 text-caption text-foreground-muted">
          Location access is required to confirm you are at the site.
        </p>
        <QrScannerModal
          open={scanning}
          onClose={() => setScanning(false)}
          onDetected={(token) => {
            setQrToken(token)
            void punchWithToken(token)
          }}
        />
      </Card>

      <section aria-label="Attendance history">
        {totalRecords === 0 && recent.length === 0 ? (
          <EmptyState
            icon={<Clock size={28} />}
            title="No attendance records yet"
            description="Your QR check-ins and recorded shifts will appear here."
          />
        ) : (
          <Card padded={false} className="overflow-hidden">
            <div className="px-4 py-3.5">
              <Text as="h2" variant="subheading">
                Attendance history
              </Text>
              <Text variant="caption" tone="muted">
                All recorded check-ins and shifts
              </Text>
            </div>
            <div className={BRIGHT_TABLE_CLASS}>
              <DataTable
                embedded
                columns={attendanceColumns}
                rows={recent}
                rowKey={(record) => record.id}
              />
            </div>
            {totalRecords > 0 && (
              <div className="border-t border-line bg-surface px-4 py-3">
                <Pagination
                  page={page}
                  rows={rowsPerPage}
                  total={totalRecords}
                  onPage={setPage}
                  onRows={(nextRows) => {
                    setRowsPerPage(nextRows)
                    setPage(1)
                  }}
                  rowOptions={[10, 20, 50]}
                />
              </div>
            )}
          </Card>
        )}
      </section>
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
  const [isHalfDay, setIsHalfDay] = useState(false)
  const [halfDaySession, setHalfDaySession] = useState<'first_half' | 'second_half'>('first_half')
  const [handoverTo, setHandoverTo] = useState('')
  const [contactDuringLeave, setContactDuringLeave] = useState('')
  const [reason, setReason] = useState('')
  const [leavePage, setLeavePage] = useState(1)
  const [leaveRows, setLeaveRows] = useState(10)
  const [busy, setBusy] = useState(false)
  if (data.error !== undefined) return <ErrorState error={data.error} />
  if (!data.data) return <PageShimmer label="Loading leave" kpis={3} rows={4} />

  const { policies, requests, balances: serverBalances = [], holidays = [] } = data.data
  const policyNames = new Map(policies.map((policy) => [policy.id, policy.name]))
  const currentYear = new Date().getFullYear()
  const serverBalanceByPolicy = new Map(serverBalances.map((b) => [b.policy_id, b]))
  const balances = new Map(
    policies.map((policy) => {
      const sb = serverBalanceByPolicy.get(policy.id)
      if (sb) {
        return [
          policy.id,
          {
            quota: Number(sb.opening_balance) + Number(sb.adjusted_days),
            approvedDays: Number(sb.used_days),
            pendingDays: Number(sb.pending_days),
            remaining: Number(sb.available_days),
          },
        ]
      }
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
  const selectedDays = isHalfDay ? 0.5 : leaveDaysBetween(start, end)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      await requestMyLeave({
        policy_id: policyId,
        start_date: start,
        end_date: isHalfDay ? start : end,
        is_half_day: isHalfDay,
        half_day_session: isHalfDay ? halfDaySession : null,
        handover_to: handoverTo.trim() || null,
        contact_during_leave: contactDuringLeave.trim() || null,
        reason,
      })
      setStart('')
      setEnd('')
      setIsHalfDay(false)
      setHandoverTo('')
      setContactDuringLeave('')
      setReason('')
      setLeavePage(1)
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
              onChange={(event) => {
                setStart(event.target.value)
                if (isHalfDay) setEnd(event.target.value)
              }}
              required
            />
          </FormField>
          <FormField label="To">
            <Input
              type="date"
              min={start || undefined}
              value={isHalfDay ? start : end}
              disabled={isHalfDay}
              onChange={(event) => setEnd(event.target.value)}
              required
            />
          </FormField>

          <div className="flex flex-wrap items-center gap-4 md:col-span-2">
            <label className="inline-flex items-center gap-2 text-body text-foreground-ink">
              <input
                type="checkbox"
                checked={isHalfDay}
                onChange={(event) => {
                  const checked = event.target.checked
                  setIsHalfDay(checked)
                  if (checked && start) setEnd(start)
                }}
              />
              Half-day leave (0.5 day)
            </label>
            {isHalfDay && (
              <select
                aria-label="Half-day session"
                className={`${SELECT_CLASS} w-auto min-w-[160px]`}
                value={halfDaySession}
                onChange={(event) =>
                  setHalfDaySession(event.target.value as 'first_half' | 'second_half')
                }
              >
                <option value="first_half">First half</option>
                <option value="second_half">Second half</option>
              </select>
            )}
          </div>

          <FormField label="Handover to">
            <Input
              placeholder="Colleague covering your work"
              value={handoverTo}
              onChange={(event) => setHandoverTo(event.target.value)}
            />
          </FormField>
          <FormField label="Contact during leave">
            <Input
              placeholder="Phone number while away"
              value={contactDuringLeave}
              onChange={(event) => setContactDuringLeave(event.target.value)}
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
            <Button type="submit" disabled={busy || !policyId || !start || (!isHalfDay && !end)}>
              {busy ? 'Submitting…' : 'Submit request'}
            </Button>
          </div>
        </form>
      </Card>

      {holidays.length > 0 && (
        <Card>
          <Text as="h3" variant="subheading">
            Upcoming holidays
          </Text>
          <div className="mt-2 flex flex-wrap gap-2">
            {holidays.slice(0, 8).map((h) => (
              <Badge key={h.id} tone={h.is_optional ? 'neutral' : 'info'}>
                {fmtDay(h.holiday_date)} · {h.name}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {requests.length === 0 ? (
        <EmptyState
          icon={<CalendarDays size={28} />}
          title="No leave requests yet"
          description="Submit a leave request above and track its approval status here."
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="px-4 py-3.5">
            <Text as="h3" variant="subheading">
              Leave requests
            </Text>
            <Text variant="caption" tone="muted">
              Submitted leave requests and approval status
            </Text>
          </div>
          <div className={BRIGHT_TABLE_CLASS}>
            <DataTable
              embedded
              columns={[
                {
                  id: 'policy',
                  header: 'Leave type',
                  render: (request: LeaveRequest) => (
                    <span className="font-medium text-foreground-ink">
                      {policyNames.get(request.policy_id) ?? 'Leave'}
                    </span>
                  ),
                },
                {
                  id: 'dates',
                  header: 'Dates',
                  render: (request: LeaveRequest) => (
                    <span className="text-foreground-ink">
                      {request.start_date === request.end_date
                        ? fmtDayYear(request.start_date)
                        : `${fmtDay(request.start_date)} – ${fmtDayYear(request.end_date)}`}
                    </span>
                  ),
                },
                {
                  id: 'days',
                  header: 'Duration',
                  width: 110,
                  render: (request: LeaveRequest) => (
                    <span className="text-foreground-body">
                      {request.days_count} {Number(request.days_count) === 1 ? 'day' : 'days'}
                    </span>
                  ),
                },
                {
                  id: 'reason',
                  header: 'Reason',
                  render: (request: LeaveRequest) => (
                    <span className="text-foreground-body">{request.reason?.trim() || '—'}</span>
                  ),
                },
                {
                  id: 'review_note',
                  header: 'Review note',
                  render: (request: LeaveRequest) => (
                    <span className="text-foreground-body">
                      {request.review_note?.trim() || '—'}
                    </span>
                  ),
                },
                {
                  id: 'status',
                  header: 'Status',
                  width: 120,
                  render: (request: LeaveRequest) => (
                    <Badge
                      tone={
                        request.status === 'approved'
                          ? 'success'
                          : request.status === 'pending'
                            ? 'warning'
                            : request.status === 'rejected'
                              ? 'danger'
                              : 'neutral'
                      }
                    >
                      {capitalizeStatus(request.status)}
                    </Badge>
                  ),
                },
              ]}
              rows={requests.slice((leavePage - 1) * leaveRows, leavePage * leaveRows)}
              rowKey={(request) => request.id}
            />
          </div>
          <div className="border-t border-line bg-surface px-4 py-3">
            <Pagination
              page={leavePage}
              rows={leaveRows}
              total={requests.length}
              onPage={setLeavePage}
              onRows={(nextRows) => {
                setLeaveRows(nextRows)
                setLeavePage(1)
              }}
              rowOptions={[10, 20, 50]}
            />
          </div>
        </Card>
      )}
    </div>
  )
}

export function EmployeePayslips() {
  const toast = useToast()
  const result = useAsync('hrms:me:payslips', loadMyPayslips)
  const [detail, setDetail] = useState<Payslip | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <PageShimmer label="Loading payslips" header rows={4} />

  const openDetail = async (id: string) => {
    try {
      setDetail(await loadMyPayslipDetail(id))
    } catch (error) {
      toast(errorMessage(error))
    }
  }

  const downloadSlip = async (slip: Payslip) => {
    setDownloadingId(slip.id)
    try {
      await downloadMyPayslipPdf(slip)
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Payslips</h1>
      {result.data.items.length === 0 ? (
        <EmptyState
          icon={<FileText size={28} />}
          title="No payslips available"
          description="Published monthly payslips will appear here once payroll is processed."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {result.data.items.map((slip) => {
            const totalDeductions = payslipTotalDeductions(slip)
            return (
              <Card key={slip.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Text as="h2" variant="subheading">
                      {slip.pay_month ? formatPayMonth(slip.pay_month) : slip.employee_name}
                    </Text>
                    <Text variant="caption" tone="muted">
                      {slip.employee_name} ({slip.employee_code})
                      {slip.designation ? ` · ${slip.designation}` : ''}
                    </Text>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    {slip.pay_run_status && (
                      <Badge tone={payslipStatusTone(slip.pay_run_status)}>
                        {capitalizeStatus(slip.pay_run_status)}
                      </Badge>
                    )}
                    <Badge tone="success">Net {inr(Number(slip.net_pay))}</Badge>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-caption">
                  <span className="text-foreground-muted">Basic pay</span>
                  <span className="text-right font-medium">{inr(Number(slip.basic_pay))}</span>
                  <span className="text-foreground-muted">Allowances</span>
                  <span className="text-right font-medium">{inr(Number(slip.allowances))}</span>
                  <span className="text-foreground-muted">
                    Overtime ({slip.overtime_hours} hrs)
                  </span>
                  <span className="text-right font-medium">{inr(Number(slip.overtime_pay))}</span>
                  <span className="text-foreground-muted">Gross pay</span>
                  <span className="text-right font-medium">{inr(Number(slip.gross_pay))}</span>
                  <span className="text-foreground-muted">Deductions (LOP + Fixed)</span>
                  <span className="text-right font-medium">{inr(totalDeductions)}</span>
                </div>
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button size="sm" onClick={() => void openDetail(slip.id)}>
                    View breakdown
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={downloadingId === slip.id}
                    onClick={() => void downloadSlip(slip)}
                  >
                    <Download size={14} className="mr-1.5" aria-hidden="true" />
                    {downloadingId === slip.id ? 'Downloading…' : 'Download PDF'}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
      <PayslipBreakdownModal
        slip={detail}
        onClose={() => setDetail(null)}
        onDownload={(s) => void downloadSlip(s)}
        downloading={detail !== null && downloadingId === detail.id}
      />
    </div>
  )
}

function EmployeeTimesheets() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const ts = useAsync(`hrms:me:timesheets:${revision}`, loadMyTimesheets)
  const projects = useAsync('hrms:me:projects', loadMyProjects)
  const [projectId, setProjectId] = useState('')
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [taskCategory, setTaskCategory] = useState('Site supervision')
  const [regularHours, setRegularHours] = useState('8.00')
  const [overtimeHours, setOvertimeHours] = useState('0.00')
  const [notes, setNotes] = useState('')
  const [page, setPage] = useState(1)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [busy, setBusy] = useState(false)

  if (ts.error !== undefined) return <ErrorState error={ts.error} />
  if (!ts.data) return <PageShimmer label="Loading timesheets" header variant="form" rows={4} />

  const activeProjects = (projects.data ?? []).filter((p) => p.status !== 'archived')
  const projectNames = new Map((projects.data ?? []).map((p) => [p.id, p.name]))
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!projectId) return
    setBusy(true)
    try {
      await createMyTimesheet({
        project_id: projectId,
        work_date: workDate,
        task_category: taskCategory,
        regular_hours: regularHours,
        overtime_hours: overtimeHours || '0.00',
        notes: notes.trim() || null,
        submit: true,
      })
      setNotes('')
      setPage(1)
      setRevision((v) => v + 1)
      toast('Timesheet submitted')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="My timesheets"
        subtitle="Log daily project hours and track approval status."
      />
      <Card>
        <form className="grid gap-3 md:grid-cols-3" onSubmit={submit}>
          <FormField label="Project" required>
            <select
              aria-label="Timesheet project"
              className={SELECT_CLASS}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              required
            >
              <option value="">Select a project</option>
              {activeProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Work date" required>
            <Input
              type="date"
              value={workDate}
              onChange={(e) => setWorkDate(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Task category" required>
            <Input
              value={taskCategory}
              onChange={(e) => setTaskCategory(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Regular hours" required>
            <Input
              value={regularHours}
              onChange={(e) => setRegularHours(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Overtime hours">
            <Input value={overtimeHours} onChange={(e) => setOvertimeHours(e.target.value)} />
          </FormField>
          <FormField label="Notes">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
          <div className="flex justify-end md:col-span-3">
            <Button type="submit" variant="primary" disabled={busy || !projectId}>
              {busy ? 'Submitting…' : 'Submit timesheet'}
            </Button>
          </div>
        </form>
      </Card>
      {ts.data.items.length === 0 ? (
        <EmptyState
          icon={<Clock size={28} />}
          title="No timesheet entries yet"
          description="Select a project above to log regular and overtime hours for review."
        />
      ) : (
        <Card padded={false} className="overflow-hidden">
          <div className="px-4 py-3.5">
            <Text as="h2" variant="subheading">
              Timesheet entries
            </Text>
            <Text variant="caption" tone="muted">
              Submitted daily hours and approval status
            </Text>
          </div>
          <div className={BRIGHT_TABLE_CLASS}>
            <DataTable
              embedded
              columns={[
                {
                  id: 'work_date',
                  header: 'Work date',
                  render: (item) => (
                    <span className="font-medium text-foreground-ink">
                      {fmtDayYear(item.work_date)}
                    </span>
                  ),
                },
                {
                  id: 'project',
                  header: 'Project',
                  render: (item) => (
                    <span className="text-foreground-ink">
                      {projectNames.get(item.project_id) ?? '—'}
                    </span>
                  ),
                },
                {
                  id: 'task_category',
                  header: 'Task category',
                  render: (item) => (
                    <span className="text-foreground-ink">{item.task_category}</span>
                  ),
                },
                {
                  id: 'regular_hours',
                  header: 'Regular',
                  width: 100,
                  render: (item) => (
                    <span className="text-foreground-body">{item.regular_hours}h</span>
                  ),
                },
                {
                  id: 'overtime_hours',
                  header: 'Overtime',
                  width: 100,
                  render: (item) => (
                    <span className="text-foreground-body">{item.overtime_hours}h</span>
                  ),
                },
                {
                  id: 'notes',
                  header: 'Notes',
                  render: (item) => (
                    <span className="text-foreground-body">
                      {item.rejection_note
                        ? `Rejection: ${item.rejection_note}`
                        : item.notes?.trim() || '—'}
                    </span>
                  ),
                },
                {
                  id: 'status',
                  header: 'Status',
                  width: 120,
                  render: (item) => (
                    <Badge
                      tone={
                        item.status === 'approved'
                          ? 'success'
                          : item.status === 'rejected'
                            ? 'danger'
                            : item.status === 'draft'
                              ? 'neutral'
                              : 'warning'
                      }
                    >
                      {capitalizeStatus(item.status)}
                    </Badge>
                  ),
                },
              ]}
              rows={ts.data.items.slice((page - 1) * rowsPerPage, page * rowsPerPage)}
              rowKey={(item) => item.id}
            />
          </div>
          <div className="border-t border-line bg-surface px-4 py-3">
            <Pagination
              page={page}
              rows={rowsPerPage}
              total={ts.data.items.length}
              onPage={setPage}
              onRows={(nextRows) => {
                setRowsPerPage(nextRows)
                setPage(1)
              }}
              rowOptions={[10, 20, 50]}
            />
          </div>
        </Card>
      )}
    </div>
  )
}

function EmployeePerformance() {
  const toast = useToast()
  const [revision, setRevision] = useState(0)
  const result = useAsync(`hrms:me:appraisals:${revision}`, loadMyAppraisals)
  const [rating, setRating] = useState('4')
  const [notes, setNotes] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (result.error !== undefined) return <ErrorState error={result.error} />
  if (!result.data) return <PageShimmer label="Loading appraisals" header rows={3} />

  const submitReview = async (id: string) => {
    setBusy(true)
    try {
      await submitMyAppraisalSelfReview(id, {
        self_rating: Number(rating),
        self_assessment_notes: notes.trim(),
      })
      setEditingId(null)
      setNotes('')
      setRevision((v) => v + 1)
      toast('Self-review submitted')
    } catch (error) {
      toast(errorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Performance & appraisals"
        subtitle="Review cycle goals and submit your self-assessment."
      />
      {result.data.items.length === 0 ? (
        <EmptyState
          icon={<Award size={28} />}
          title="No appraisal cycles assigned yet"
          description="Assigned review cycles and self-assessment forms will appear here."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {result.data.items.map((a) => (
            <Card key={a.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Text as="h2" variant="subheading">
                    {a.cycle_name}
                  </Text>
                  <Text variant="caption" tone="muted">
                    Reviewer: {a.reviewer_name}
                  </Text>
                </div>
                <Badge tone={a.status === 'completed' ? 'success' : 'info'}>{a.status}</Badge>
              </div>
              {a.goals_summary && <p className="mt-2 text-body">{a.goals_summary}</p>}
              <div className="mt-3 flex flex-wrap gap-4 text-caption text-foreground-muted">
                <span>Self rating: {a.self_rating ?? '—'}</span>
                <span>Manager rating: {a.manager_rating ?? '—'}</span>
              </div>
              {a.status === 'self_review' && (
                <div className="mt-3 border-t border-line pt-3">
                  {editingId === a.id ? (
                    <div className="flex flex-col gap-2">
                      <FormField label="Self rating (1–5)">
                        <Input
                          type="number"
                          min="1"
                          max="5"
                          value={rating}
                          onChange={(e) => setRating(e.target.value)}
                        />
                      </FormField>
                      <FormField label="Self-assessment notes" required>
                        <Textarea
                          rows={3}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                        />
                      </FormField>
                      <div className="flex gap-2">
                        <Button onClick={() => setEditingId(null)}>Cancel</Button>
                        <Button
                          variant="primary"
                          disabled={busy || !notes.trim()}
                          onClick={() => void submitReview(a.id)}
                        >
                          Submit self-review
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button size="sm" onClick={() => setEditingId(a.id)}>
                      Submit / update self-review
                    </Button>
                  )}
                </div>
              )}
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
  const attendance = useAsync('hrms:me:attendance', loadMyAttendance, { freshFor: 0 })
  const requests = useAsync(`hrms:me:regularisations:${revision}`, loadMyRegularisations)
  const [recordId, setRecordId] = useState('')
  const [punch, setPunch] = useState<'check_in_at' | 'check_out_at'>('check_in_at')
  const [timestamp, setTimestamp] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  if (attendance.error !== undefined) return <ErrorState error={attendance.error} />
  if (requests.error !== undefined) return <ErrorState error={requests.error} />
  if (!attendance.data || !requests.data)
    return <PageShimmer label="Loading requests" header variant="form" rows={4} />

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
      {requests.data.items.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck size={28} />}
          title="No regularisation requests"
          description="Submit an attendance correction request above and track its status here."
        />
      ) : (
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
          </ul>
        </Card>
      )}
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
