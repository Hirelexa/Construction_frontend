import { useEffect, useState } from 'react'
import { CalendarCheck2, Plus, Trash2 } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Tabs,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  capitalizeStatus,
  createHoliday,
  createLeaveAdjustment,
  createLeavePolicy,
  createMyLeaveRequest,
  createLeaveRequest,
  deleteHoliday,
  listHolidays,
  listLeaveBalances,
  listLeavePolicies,
  listLeaveRequests,
  reviewLeaveRequest,
  type HolidayRow,
  type LeaveBalanceRow,
  type LeavePolicy,
  type LeaveRequest,
  type LeaveStatus,
} from './hrmsApi'
import { loadEmployees, type EmployeeRow } from './api'
import OptionField from './OptionField'
import SearchSelect, { type SearchOption } from './SearchSelect'
import { TableShimmer } from './TableShimmer'

type LeaveTab = 'requests' | 'team' | 'policies' | 'holidays' | 'balances'

const LEAVE_TONE: Record<LeaveStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function LeavePage({ siteMode = false }: { siteMode?: boolean }) {
  // HR sees everyone's leave; Site Managers with `team_leave_approve` see team requests; Employees see their own.
  const holdsView = useCan('hrms:view')
  const holdsOwn = useCan('hrms:leave_own')
  const canTeamApprove = useCan('hrms:team_leave_approve')
  const canView = holdsView || holdsOwn || canTeamApprove
  const canManage = useCan('hrms:leave')
  const canReview = canManage || canTeamApprove
  const toast = useToast()

  const [tab, setTab] = useState<LeaveTab>(siteMode && canTeamApprove ? 'team' : 'requests')
  const [statusFilter, setStatusFilter] = useState('')
  const [policies, setPolicies] = useState<LeavePolicy[]>([])
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [holidays, setHolidays] = useState<HolidayRow[]>([])
  const [balances, setBalances] = useState<LeaveBalanceRow[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${statusFilter}:${rev}:${holdsView ? 'hr' : 'self'}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [policyModal, setPolicyModal] = useState(false)
  const [pName, setPName] = useState('')
  const [pCode, setPCode] = useState('')
  const [pQuota, setPQuota] = useState('12.0')
  const [pPaid, setPPaid] = useState(true)

  const [reqModal, setReqModal] = useState(false)
  const [rPolicy, setRPolicy] = useState('')
  const [rEmployee, setREmployee] = useState<EmployeeRow | null>(null)
  const [empQuery, setEmpQuery] = useState('')
  const [empMatches, setEmpMatches] = useState<EmployeeRow[]>([])
  const [rFrom, setRFrom] = useState(todayIso)
  const [rTo, setRTo] = useState(todayIso)
  const [rDays, setRDays] = useState('')
  const [rHalfDay, setRHalfDay] = useState(false)
  const [rSession, setRSession] = useState<'first_half' | 'second_half'>('first_half')
  const [rHandover, setRHandover] = useState('')
  const [rReason, setRReason] = useState('')

  const [holidayModal, setHolidayModal] = useState(false)
  const [hDate, setHDate] = useState(todayIso)
  const [hName, setHName] = useState('')
  const [hOptional, setHOptional] = useState(false)

  const [adjModal, setAdjModal] = useState(false)
  const [adjTarget, setAdjTarget] = useState<LeaveBalanceRow | null>(null)
  const [adjDays, setAdjDays] = useState('1.0')
  const [adjReason, setAdjReason] = useState('')

  // The employee picker searches active employees on the server as the person types, so it works
  // however many employees there are (the list endpoint returns at most 100 at a time).
  useEffect(() => {
    if (!reqModal || !canManage) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      loadEmployees(
        { q: empQuery.trim(), status: 'active', department_id: '', worker_kind: '' },
        20,
        0,
      )
        .then((page) => {
          if (!cancelled) setEmpMatches(page.items)
        })
        .catch(() => {
          if (!cancelled) setEmpMatches([])
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [reqModal, canManage, empQuery])

  const employeeOptions: SearchOption[] = [
    ...(rEmployee && !empMatches.some((e) => e.id === rEmployee.id) ? [rEmployee] : []),
    ...empMatches,
  ].map((e) => ({
    value: e.id,
    label: e.full_name,
    badge: e.employee_code,
    hint: [e.designation, e.department_name].filter(Boolean).join(' · ') || undefined,
  }))

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const filter = (statusFilter || undefined) as LeaveStatus | undefined
    Promise.all([
      listLeavePolicies(),
      listLeaveRequests(filter),
      listHolidays(new Date().getFullYear()).catch(() => []),
      holdsView ? listLeaveBalances(new Date().getFullYear()).catch(() => []) : Promise.resolve([]),
    ])
      .then(([pRes, rRes, hRes, bRes]) => {
        if (cancelled) return
        setPolicies(pRes.items)
        setRequests(rRes.items)
        setHolidays(hRes)
        setBalances(bRes)
        setError(null)
        setSettledKey(loadKey)
      })
      .catch((err) => {
        if (cancelled) return
        setError(errorMessage(err))
        setSettledKey(loadKey)
      })
    return () => {
      cancelled = true
    }
  }, [canView, holdsView, statusFilter, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<CalendarCheck2 size={28} />}
        title="You do not have access to leave management"
        description="Ask an administrator for the View HRMS permission."
      />
    )
  }

  const policyById = new Map(policies.map((p) => [p.id, p]))
  const activePolicies = policies.filter((p) => p.status === 'active')
  const pendingCount = requests.filter((r) => r.status === 'pending').length
  const approvedCount = requests.filter((r) => r.status === 'approved').length

  const openRequestModal = () => {
    setRPolicy(activePolicies[0]?.id ?? '')
    setReqModal(true)
  }

  const submitPolicy = async () => {
    setBusy(true)
    try {
      await createLeavePolicy({
        name: pName,
        code: pCode,
        annual_quota_days: pQuota || '0',
        is_paid: pPaid,
      })
      toast('Leave policy added')
      setPolicyModal(false)
      setPName('')
      setPCode('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitRequest = async () => {
    setBusy(true)
    try {
      const request = {
        policy_id: rPolicy,
        start_date: rFrom,
        end_date: rHalfDay ? rFrom : rTo,
        days_count: rHalfDay ? undefined : rDays.trim() || undefined,
        ...(rHalfDay ? { is_half_day: true, half_day_session: rSession } : {}),
        ...(rHandover.trim() ? { handover_to: rHandover.trim() } : {}),
        reason: rReason || null,
      }
      if (canManage) {
        await createLeaveRequest({
          ...request,
          employee_id: rEmployee?.id,
          employee_code: rEmployee?.employee_code ?? '',
          employee_name: rEmployee?.full_name ?? '',
        })
      } else {
        await createMyLeaveRequest(request)
      }
      toast('Leave request submitted')
      setReqModal(false)
      setREmployee(null)
      setRDays('')
      setRHalfDay(false)
      setRHandover('')
      setRReason('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitHoliday = async () => {
    setBusy(true)
    try {
      await createHoliday({
        holiday_date: hDate,
        name: hName.trim(),
        is_optional: hOptional,
      })
      toast('Holiday added')
      setHolidayModal(false)
      setHName('')
      setHOptional(false)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitAdjustment = async () => {
    if (!adjTarget) return
    setBusy(true)
    try {
      await createLeaveAdjustment({
        employee_id: adjTarget.employee_id,
        policy_id: adjTarget.policy_id,
        year: adjTarget.year,
        opening_balance: adjTarget.opening_balance,
        adjustment_days: adjDays,
        reason: adjReason.trim() || null,
      })
      toast('Leave balance adjusted')
      setAdjModal(false)
      setAdjTarget(null)
      setAdjReason('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleReview = async (id: string, status: 'approved' | 'rejected' | 'cancelled') => {
    try {
      await reviewLeaveRequest(id, { status })
      toast(`Leave request ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const requestColumns: Column<LeaveRequest>[] = [
    {
      id: 'employee',
      header: 'Employee',
      width: 155,
      render: (r) => (
        <span>
          <span className="block font-medium text-foreground-ink">{r.employee_name}</span>
          <span className="block text-caption text-foreground-muted">{r.employee_code}</span>
        </span>
      ),
    },
    {
      id: 'type',
      header: 'Leave type',
      width: 140,
      render: (r) => {
        const policy = policyById.get(r.policy_id)
        return policy ? (
          <span>
            <span className="block font-medium text-foreground-ink">{policy.name}</span>
            <span className="block text-caption text-foreground-muted">
              {policy.code} · {policy.is_paid ? 'Paid' : 'Unpaid LOP'}
            </span>
          </span>
        ) : (
          '—'
        )
      },
    },
    {
      id: 'dates',
      header: 'Dates',
      width: 175,
      render: (r) => `${fmtDayYear(r.start_date)} → ${fmtDayYear(r.end_date)}`,
    },
    {
      id: 'days',
      header: 'Days',
      width: 72,
      render: (r) => `${r.days_count} d`,
    },
    {
      id: 'reason',
      header: 'Reason',
      width: 150,
      render: (r) => r.reason || '—',
    },
    {
      id: 'status',
      header: 'Status',
      width: 96,
      render: (r) => <Badge tone={LEAVE_TONE[r.status]}>{capitalizeStatus(r.status)}</Badge>,
    },
    ...(canReview
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 150,
            render: (r: LeaveRequest) =>
              r.status === 'pending' ? (
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" onClick={() => void handleReview(r.id, 'approved')}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => void handleReview(r.id, 'rejected')}
                  >
                    Reject
                  </Button>
                  {canManage && (
                    <Button size="sm" onClick={() => void handleReview(r.id, 'cancelled')}>
                      Cancel
                    </Button>
                  )}
                </div>
              ) : (
                '—'
              ),
          },
        ]
      : []),
  ]

  const holidayColumns: Column<HolidayRow>[] = [
    {
      id: 'name',
      header: 'Holiday',
      width: 240,
      render: (h) => <span className="font-medium text-foreground-ink">{h.name}</span>,
    },
    {
      id: 'date',
      header: 'Date',
      width: 160,
      render: (h) => fmtDayYear(h.holiday_date),
    },
    {
      id: 'type',
      header: 'Type',
      width: 120,
      render: (h) => (
        <Badge tone={h.is_optional ? 'neutral' : 'info'}>
          {h.is_optional ? 'Optional' : 'Mandatory'}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 80,
            render: (h: HolidayRow) => (
              <Button
                size="sm"
                aria-label={`Delete ${h.name}`}
                onClick={() =>
                  void deleteHoliday(h.id)
                    .then(() => {
                      toast('Holiday removed')
                      reload()
                    })
                    .catch((err) => toast(errorMessage(err)))
                }
              >
                <Trash2 size={14} />
              </Button>
            ),
          },
        ]
      : []),
  ]

  const balanceColumns: Column<LeaveBalanceRow>[] = [
    {
      id: 'employee',
      header: 'Employee',
      width: 180,
      render: (b) => (
        <span>
          <span className="block font-medium text-foreground-ink">{b.employee_name}</span>
          <span className="block text-caption text-foreground-muted">{b.employee_code}</span>
        </span>
      ),
    },
    {
      id: 'policy',
      header: 'Leave type',
      width: 150,
      render: (b) => b.policy_name,
    },
    { id: 'opening', header: 'Opening', width: 85, render: (b) => b.opening_balance },
    { id: 'adjusted', header: 'Adjusted', width: 85, render: (b) => b.adjusted_days },
    { id: 'used', header: 'Used', width: 80, render: (b) => b.used_days },
    { id: 'pending', header: 'Pending', width: 85, render: (b) => b.pending_days },
    {
      id: 'available',
      header: 'Available',
      width: 90,
      render: (b) => <span className="font-semibold text-foreground-ink">{b.available_days}</span>,
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            header: 'Actions',
            width: 130,
            render: (b: LeaveBalanceRow) => (
              <Button
                size="sm"
                onClick={() => {
                  setAdjTarget(b)
                  setAdjDays('1.0')
                  setAdjReason('')
                  setAdjModal(true)
                }}
              >
                Adjust balance
              </Button>
            ),
          },
        ]
      : []),
  ]

  const policyColumns: Column<LeavePolicy>[] = [
    {
      id: 'name',
      header: 'Policy',
      width: 220,
      render: (p) => <span className="font-medium text-foreground-ink">{p.name}</span>,
    },
    {
      id: 'code',
      header: 'Code',
      width: 100,
      render: (p) => <Badge tone="neutral">{p.code}</Badge>,
    },
    {
      id: 'paid',
      header: 'Pay treatment',
      width: 140,
      render: (p) => (
        <Badge tone={p.is_paid ? 'success' : 'warning'}>
          {p.is_paid ? 'Paid leave' : 'Unpaid (LOP)'}
        </Badge>
      ),
    },
    {
      id: 'quota',
      header: 'Annual quota',
      width: 150,
      render: (p) => `${p.annual_quota_days} days / year`,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Leave management"
        hideTitle
        subtitle={
          canManage
            ? 'Configure paid and unpaid leave policies, enforce annual quotas, and approve team leave requests.'
            : 'View your leave requests and apply for leave using your employee record.'
        }
        actions={
          <>
            {canManage && (
              <>
                <Button onClick={() => setPolicyModal(true)}>
                  <Plus size={15} className="mr-1.5" />
                  New policy
                </Button>
              </>
            )}
            {canView && (
              <Button
                variant="primary"
                disabled={activePolicies.length === 0}
                onClick={openRequestModal}
              >
                <Plus size={15} className="mr-1.5" />
                Request leave
              </Button>
            )}
          </>
        }
        kpis={[
          { label: 'Leave policies', value: String(policies.length), info: 'Paid & unpaid types' },
          {
            label: 'Pending approvals',
            value: String(pendingCount),
            info: 'Awaiting manager review',
          },
          {
            label: 'Approved requests',
            value: String(approvedCount),
            info: 'Synced with payroll LOP',
          },
        ]}
      />

      <Tabs
        variant="line"
        label="Leave sections"
        items={[
          ...(siteMode && canTeamApprove ? [{ id: 'team', label: 'Team leave approvals' }] : []),
          { id: 'requests', label: 'Leave requests' },
          { id: 'policies', label: 'Leave policies' },
          { id: 'holidays', label: 'Holidays' },
          ...(holdsView ? [{ id: 'balances', label: 'Leave balances' }] : []),
        ]}
        active={tab}
        onChange={(id) => setTab(id as LeaveTab)}
      />

      {(tab === 'requests' || tab === 'team') && (
        <div className="flex justify-end">
          <div className="w-[200px]">
            <OptionField
              aria-label="Filter leave status"
              value={statusFilter}
              placeholder="All statuses"
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />
          </div>
        </div>
      )}

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        <TableShimmer
          label="Loading leave records"
          rows={4}
          columns={[
            { id: 'employee', header: 'Employee', width: 155, variant: 'double' },
            { id: 'type', header: 'Leave type', width: 140, variant: 'double' },
            { id: 'dates', header: 'Dates', width: 175 },
            { id: 'days', header: 'Days', width: 72 },
            { id: 'reason', header: 'Reason', width: 150 },
            { id: 'status', header: 'Status', width: 96, variant: 'pill' },
            ...(canReview
              ? [{ id: 'actions', header: 'Actions', width: 150, variant: 'pill' as const }]
              : []),
          ]}
        />
      ) : tab === 'requests' || tab === 'team' ? (
        requests.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 size={28} />}
            title="No leave requests yet"
            description={
              canManage
                ? 'Create a leave policy first, then submit employee leave requests for approval.'
                : 'Choose Request leave to apply using your linked employee record.'
            }
          />
        ) : (
          <Card padded={false}>
            <DataTable columns={requestColumns} rows={requests} rowKey={(r) => r.id} />
          </Card>
        )
      ) : tab === 'holidays' ? (
        <div className="flex flex-col gap-3">
          {canManage && (
            <div className="flex justify-end">
              <Button size="sm" variant="primary" onClick={() => setHolidayModal(true)}>
                <Plus size={14} className="mr-1" /> Add holiday
              </Button>
            </div>
          )}
          {holidays.length === 0 ? (
            <EmptyState
              icon={<CalendarCheck2 size={28} />}
              title="No holidays configured"
              description="Add organization or project holidays so leave day calculations exclude them."
            />
          ) : (
            <Card padded={false}>
              <DataTable columns={holidayColumns} rows={holidays} rowKey={(h) => h.id} />
            </Card>
          )}
        </div>
      ) : tab === 'balances' ? (
        balances.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 size={28} />}
            title="No leave balances yet"
            description="Add active employees and leave policies to view and adjust balances."
          />
        ) : (
          <Card padded={false}>
            <DataTable
              columns={balanceColumns}
              rows={balances}
              rowKey={(b) => `${b.employee_id}-${b.policy_id}`}
            />
          </Card>
        )
      ) : policies.length === 0 ? (
        <EmptyState
          icon={<CalendarCheck2 size={28} />}
          title="No leave policies yet"
          description="Define annual quotas for Casual, Sick, Earned, or Loss-of-Pay categories."
        />
      ) : (
        <Card padded={false}>
          <DataTable columns={policyColumns} rows={policies} rowKey={(p) => p.id} />
        </Card>
      )}

      <Modal
        open={policyModal}
        onClose={() => setPolicyModal(false)}
        title="New leave policy"
        footer={
          <>
            <Button onClick={() => setPolicyModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !pName.trim() || !pCode.trim()}
              onClick={() => void submitPolicy()}
            >
              Save policy
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Policy name" required>
            <Input
              aria-label="Policy name"
              placeholder="e.g. Casual Leave"
              value={pName}
              onChange={(e) => setPName(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Short code" required>
              <Input
                aria-label="Policy code"
                placeholder="e.g. CL"
                value={pCode}
                onChange={(e) => setPCode(e.target.value)}
              />
            </FormField>
            <FormField label="Annual quota (days)" required>
              <Input
                aria-label="Annual quota"
                value={pQuota}
                onChange={(e) => setPQuota(e.target.value)}
              />
            </FormField>
          </div>
          <Checkbox
            label="Paid leave (unpaid triggers automatic LOP deduction in payroll)"
            checked={pPaid}
            onChange={(e) => setPPaid(e.target.checked)}
          />
        </div>
      </Modal>

      <Modal
        open={reqModal}
        onClose={() => setReqModal(false)}
        title="Request leave"
        footer={
          <>
            <Button onClick={() => setReqModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !rPolicy || (canManage && !rEmployee)}
              onClick={() => void submitRequest()}
            >
              Submit request
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Leave policy" required>
            <OptionField
              aria-label="Leave policy"
              value={rPolicy}
              onChange={(e) => setRPolicy(e.target.value)}
              options={activePolicies.map((p) => ({
                value: p.id,
                label: `${p.name} (${p.code})`,
              }))}
            />
          </FormField>
          {canManage ? (
            <FormField label="Employee" required>
              <SearchSelect
                ariaLabel="Leave employee"
                placeholder="Type a name or employee code"
                emptyText={empQuery.trim() ? 'No employee matches' : 'No active employees'}
                options={employeeOptions}
                value={rEmployee?.id ?? ''}
                onChange={(id) => setREmployee(empMatches.find((e) => e.id === id) ?? rEmployee)}
                onQueryChange={setEmpQuery}
              />
            </FormField>
          ) : (
            <p className="text-caption text-foreground-muted">
              This request will be linked to your employee record.
            </p>
          )}
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Start date" required>
              <Input
                aria-label="Leave start date"
                type="date"
                value={rFrom}
                onChange={(e) => setRFrom(e.target.value)}
              />
            </FormField>
            <FormField label="End date" required>
              <Input
                aria-label="Leave end date"
                type="date"
                value={rHalfDay ? rFrom : rTo}
                disabled={rHalfDay}
                onChange={(e) => setRTo(e.target.value)}
              />
            </FormField>
            <FormField label="Days (optional)">
              <Input
                aria-label="Days count"
                placeholder="Auto or 0.5"
                value={rHalfDay ? '0.5' : rDays}
                disabled={rHalfDay}
                onChange={(e) => setRDays(e.target.value)}
              />
            </FormField>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Checkbox
              label="Half-day leave (0.5 day)"
              checked={rHalfDay}
              onChange={(e) => {
                const checked = e.target.checked
                setRHalfDay(checked)
                if (checked) setRTo(rFrom)
              }}
            />
            {rHalfDay && (
              <div className="w-[160px]">
                <OptionField
                  aria-label="Half-day session"
                  value={rSession}
                  onChange={(e) => setRSession(e.target.value as 'first_half' | 'second_half')}
                  options={[
                    { value: 'first_half', label: 'First half' },
                    { value: 'second_half', label: 'Second half' },
                  ]}
                />
              </div>
            )}
          </div>
          <FormField label="Handover to">
            <Input
              aria-label="Handover to"
              placeholder="Optional colleague covering work"
              value={rHandover}
              onChange={(e) => setRHandover(e.target.value)}
            />
          </FormField>
          <FormField label="Reason">
            <Textarea
              aria-label="Leave reason"
              value={rReason}
              onChange={(e) => setRReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>

      <Modal
        open={holidayModal}
        onClose={() => setHolidayModal(false)}
        title="Add holiday"
        footer={
          <>
            <Button onClick={() => setHolidayModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !hName.trim()}
              onClick={() => void submitHoliday()}
            >
              Save holiday
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Holiday date" required>
            <Input type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} />
          </FormField>
          <FormField label="Holiday name" required>
            <Input
              placeholder="e.g. Republic Day"
              value={hName}
              onChange={(e) => setHName(e.target.value)}
            />
          </FormField>
          <Checkbox
            label="Optional holiday"
            checked={hOptional}
            onChange={(e) => setHOptional(e.target.checked)}
          />
        </div>
      </Modal>

      <Modal
        open={adjModal}
        onClose={() => setAdjModal(false)}
        title="Adjust leave balance"
        footer={
          <>
            <Button onClick={() => setAdjModal(false)}>Cancel</Button>
            <Button variant="primary" disabled={busy} onClick={() => void submitAdjustment()}>
              Save adjustment
            </Button>
          </>
        }
      >
        {adjTarget && (
          <div className="flex flex-col gap-3">
            <Text variant="body">
              {adjTarget.employee_name} ({adjTarget.employee_code}) · {adjTarget.policy_name}
            </Text>
            <FormField label="Adjustment days (positive or negative)" required>
              <Input value={adjDays} onChange={(e) => setAdjDays(e.target.value)} />
            </FormField>
            <FormField label="Reason">
              <Input
                placeholder="e.g. Carry forward / comp-off"
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
              />
            </FormField>
          </div>
        )}
      </Modal>
    </div>
  )
}
