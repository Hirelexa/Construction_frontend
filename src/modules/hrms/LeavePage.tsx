import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarCheck2, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  Checkbox,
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
} from '@shared/components'
import { fmtDayYear } from '@shared/utils/format'
import {
  createLeavePolicy,
  createMyLeaveRequest,
  createLeaveRequest,
  listLeavePolicies,
  listLeaveRequests,
  reviewLeaveRequest,
  type LeavePolicy,
  type LeaveRequest,
  type LeaveStatus,
} from './hrmsApi'
import OptionField from './OptionField'

type LeaveTab = 'requests' | 'policies'

const LEAVE_TONE: Record<LeaveStatus, BadgeTone> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
}

const todayIso = () => new Date().toISOString().slice(0, 10)

export default function LeavePage() {
  // HR sees everyone's leave; an Employee, who holds only `hrms:leave_own`, sees and asks for their own.
  const holdsView = useCan('hrms:view')
  const holdsOwn = useCan('hrms:leave_own')
  const canView = holdsView || holdsOwn
  const canManage = useCan('hrms:leave')
  const toast = useToast()

  const [tab, setTab] = useState<LeaveTab>('requests')
  const [statusFilter, setStatusFilter] = useState('')
  const [policies, setPolicies] = useState<LeavePolicy[]>([])
  const [requests, setRequests] = useState<LeaveRequest[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${statusFilter}:${rev}`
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
  const [rEmpCode, setREmpCode] = useState('')
  const [rEmpName, setREmpName] = useState('')
  const [rFrom, setRFrom] = useState(todayIso)
  const [rTo, setRTo] = useState(todayIso)
  const [rDays, setRDays] = useState('')
  const [rReason, setRReason] = useState('')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const filter = (statusFilter || undefined) as LeaveStatus | undefined
    Promise.all([listLeavePolicies(), listLeaveRequests(filter)])
      .then(([pRes, rRes]) => {
        if (cancelled) return
        setPolicies(pRes.items)
        setRequests(rRes.items)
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
  }, [canView, statusFilter, loadKey])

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
        end_date: rTo,
        days_count: rDays.trim() || undefined,
        reason: rReason || null,
      }
      if (canManage) {
        await createLeaveRequest({
          ...request,
          employee_code: rEmpCode,
          employee_name: rEmpName,
        })
      } else {
        await createMyLeaveRequest(request)
      }
      toast('Leave request submitted')
      setReqModal(false)
      setREmpCode('')
      setREmpName('')
      setRDays('')
      setRReason('')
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

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Leave"
        title="Leave management"
        hideTitle
        subtitle={
          canManage
            ? 'Configure paid and unpaid leave policies, enforce annual quotas, and approve team leave requests.'
            : 'View your leave requests and apply for leave using your employee record.'
        }
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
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
          { label: 'Leave policies', value: String(policies.length), note: 'Paid & unpaid types' },
          {
            label: 'Pending approvals',
            value: String(pendingCount),
            note: 'Awaiting manager review',
          },
          {
            label: 'Approved requests',
            value: String(approvedCount),
            note: 'Synced with payroll LOP',
          },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { id: 'requests', label: 'Leave requests', count: requests.length },
            { id: 'policies', label: 'Leave policies', count: policies.length },
          ]}
          active={tab}
          onChange={(id) => setTab(id as LeaveTab)}
        />
        {tab === 'requests' && (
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
        )}
      </div>

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        <Card>
          <Text variant="body" tone="muted">
            Loading leave records…
          </Text>
        </Card>
      ) : tab === 'requests' ? (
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
            <ul className="divide-y divide-line">
              {requests.map((r) => {
                const policy = policyById.get(r.policy_id)
                return (
                  <li
                    key={r.id}
                    className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Text variant="cardTitle">{r.employee_name}</Text>
                        <Badge tone="neutral">{r.employee_code}</Badge>
                        {policy && (
                          <Badge tone={policy.is_paid ? 'info' : 'warning'}>
                            {policy.code} · {policy.is_paid ? 'Paid' : 'Unpaid LOP'}
                          </Badge>
                        )}
                        <Badge tone={LEAVE_TONE[r.status]}>{r.status}</Badge>
                      </div>
                      <Text variant="caption" tone="muted">
                        {fmtDayYear(r.start_date)} → {fmtDayYear(r.end_date)} · {r.days_count} days
                        {r.reason ? ` · ${r.reason}` : ''}
                      </Text>
                    </div>
                    {canManage && (r.status === 'pending' || r.status === 'approved') && (
                      <div className="flex shrink-0 gap-2">
                        {r.status === 'pending' && (
                          <>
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
                          </>
                        )}
                        <Button size="sm" onClick={() => void handleReview(r.id, 'cancelled')}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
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
          <ul className="divide-y divide-line">
            {policies.map((p) => (
              <li
                key={p.id}
                className="flex flex-col justify-between gap-2 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{p.name}</Text>
                    <Badge tone="neutral">{p.code}</Badge>
                    <Badge tone={p.is_paid ? 'success' : 'warning'}>
                      {p.is_paid ? 'Paid leave' : 'Unpaid (LOP)'}
                    </Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    Annual quota: {p.annual_quota_days} days / year
                  </Text>
                </div>
              </li>
            ))}
          </ul>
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
              disabled={busy || !rPolicy || (canManage && (!rEmpCode.trim() || !rEmpName.trim()))}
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
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Employee code" required>
                <Input
                  aria-label="Leave employee code"
                  placeholder="e.g. EMP-202"
                  value={rEmpCode}
                  onChange={(e) => setREmpCode(e.target.value)}
                />
              </FormField>
              <FormField label="Employee name" required>
                <Input
                  aria-label="Leave employee name"
                  placeholder="Full name"
                  value={rEmpName}
                  onChange={(e) => setREmpName(e.target.value)}
                />
              </FormField>
            </div>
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
                value={rTo}
                onChange={(e) => setRTo(e.target.value)}
              />
            </FormField>
            <FormField label="Days (optional)">
              <Input
                aria-label="Days count"
                placeholder="Auto or 0.5"
                value={rDays}
                onChange={(e) => setRDays(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Reason">
            <Textarea
              aria-label="Leave reason"
              value={rReason}
              onChange={(e) => setRReason(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
