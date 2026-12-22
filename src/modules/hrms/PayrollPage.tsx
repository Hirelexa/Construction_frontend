import { useEffect, useState } from 'react'
import { BadgeIndianRupee, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { PAGE_SIZE } from '@shared/api/pagination'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  FormField,
  Input,
  MenuItem,
  Modal,
  PageHeader,
  Tabs,
  Text,
  Textarea,
  useToast,
  type BadgeTone,
  type Column,
} from '@shared/components'
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  capitalizeStatus,
  createAppraisal,
  createPayRun,
  deletePayRun,
  formatPayMonth,
  listAppraisals,
  listPayRuns,
  listSalaryStructures,
  recalculatePayRun,
  updateAppraisal,
  updatePayRunStatus,
  upsertSalaryStructure,
  type Appraisal,
  type AppraisalStatus,
  type PayRun,
  type PayRunStatus,
  type SalaryStructure,
} from './hrmsApi'
import { loadEmployees, type EmployeeFilter, type EmployeeRow } from './api'
import RowActionMenu from './RowActionMenu'
import { ListShimmer, TableShimmer, type ShimmerColumn } from './TableShimmer'
import { useDepartmentOptions } from './helpers'
import OptionField from './OptionField'

type PayrollTab = 'runs' | 'appraisals'

const PAYRUN_TONE: Record<PayRunStatus, BadgeTone> = {
  draft: 'warning',
  approved: 'info',
  paid: 'success',
}

const APPRAISAL_TONE: Record<AppraisalStatus, BadgeTone> = {
  self_review: 'neutral',
  manager_review: 'warning',
  completed: 'success',
}

const currentMonth = () => new Date().toISOString().slice(0, 7)
const todayIso = () => new Date().toISOString().slice(0, 10)

async function loadAllEmployees(): Promise<EmployeeRow[]> {
  const filters: EmployeeFilter = { q: '', status: '', department_id: '', worker_kind: '' }
  const limit = PAGE_SIZE
  const firstPage = await loadEmployees(filters, limit, 0)
  const remainingPageCount = Math.max(0, Math.ceil(firstPage.total / limit) - 1)
  const remainingPages = await Promise.all(
    Array.from({ length: remainingPageCount }, (_, index) =>
      loadEmployees(filters, limit, (index + 1) * limit),
    ),
  )
  return [...firstPage.items, ...remainingPages.flatMap((page) => page.items)]
}

const PAYRUN_SHIMMER_COLUMNS: readonly ShimmerColumn[] = [
  { id: 'month', header: 'Month', width: 128, variant: 'bar' },
  { id: 'status', header: 'Payroll status', width: 106, variant: 'pill' },
  { id: 'employees', header: 'Employees', width: 88, variant: 'bar' },
  { id: 'gross', header: 'Gross pay', width: 84, variant: 'bar' },
  { id: 'deductions', header: 'Deductions', width: 84, variant: 'bar' },
  { id: 'net', header: 'Net pay', width: 88, variant: 'bar' },
  { id: 'updated', header: 'Updated', width: 105, variant: 'bar' },
  { id: 'actions', header: 'Actions', width: 56, variant: 'icon' },
]

export default function PayrollPage({
  projects,
  projectId,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
}) {
  const canView = useCan('hrms:view')
  const canManagePayroll = useCan('hrms:payroll')
  const navigate = useNavigate()
  const toast = useToast()
  const departmentOptions = useDepartmentOptions()

  const [tab, setTab] = useState<PayrollTab>('runs')
  const [yearFilter, setYearFilter] = useState('')
  const [structures, setStructures] = useState<SalaryStructure[]>([])
  const [payRuns, setPayRuns] = useState<PayRun[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [employees, setEmployees] = useState<EmployeeRow[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${canManagePayroll ? 'full' : 'view'}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [runModal, setRunModal] = useState(false)
  const [payMonth, setPayMonth] = useState(currentMonth)
  const [recalculatingId, setRecalculatingId] = useState<string | null>(null)
  const [deletingRun, setDeletingRun] = useState<PayRun | null>(null)
  const [deletingRunBusy, setDeletingRunBusy] = useState(false)
  const [deleteRunError, setDeleteRunError] = useState<string | null>(null)

  const [salModal, setSalModal] = useState(false)
  const [editingSalary, setEditingSalary] = useState<SalaryStructure | null>(null)
  const [salaryFilterBy, setSalaryFilterBy] = useState<
    'all' | 'without_salary' | 'department' | 'project' | 'status'
  >('all')
  const [salaryFilterValue, setSalaryFilterValue] = useState('')
  const [salarySearch, setSalarySearch] = useState('')
  const [salaryEmployeeId, setSalaryEmployeeId] = useState('')
  const [eBasic, setEBasic] = useState('30000.00')
  const [eAllow, setEAllow] = useState('5000.00')
  const [eEpf, setEEpf] = useState('0.00')
  const [ePt, setEPt] = useState('0.00')
  const [eDed, setEDed] = useState('1000.00')
  const [eOtRate, setEOtRate] = useState('200.00')
  const [eFrom, setEFrom] = useState(todayIso)

  const [apprModal, setApprModal] = useState(false)
  const [aProject, setAProject] = useState('')
  const [aCycle, setACycle] = useState('Q4 2026 Review')
  const [aCode, setACode] = useState('')
  const [aEmp, setAEmp] = useState('')
  const [aReviewer, setAReviewer] = useState('')
  const [aGoals, setAGoals] = useState('')
  const [aSelf, setASelf] = useState('4')

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    const jobs = canManagePayroll
      ? Promise.all([
          listSalaryStructures(),
          listPayRuns(),
          listAppraisals(),
          loadAllEmployees(),
        ]).then(([sRes, rRes, aRes, employeeRows]) => {
          if (cancelled) return
          setStructures(sRes.items)
          setPayRuns(rRes.items)
          setAppraisals(aRes.items)
          setEmployees(employeeRows)
        })
      : listAppraisals().then((aRes) => {
          if (cancelled) return
          setAppraisals(aRes.items)
        })

    jobs
      .then(() => {
        if (cancelled) return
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
  }, [canView, canManagePayroll, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<BadgeIndianRupee size={28} />}
        title="You do not have access to payroll & performance"
        description="Ask an administrator for the View HRMS permission."
      />
    )
  }

  const activeTab: PayrollTab = canManagePayroll ? tab : 'appraisals'
  const projectNames = new Map(projects.map((p) => [p.id, p.name]))
  const activeStructures = structures.filter((s) => s.status === 'active')
  const openAppraisals = appraisals.filter((a) => a.status !== 'completed')
  const activeSalaryCodes = new Set(activeStructures.map((s) => s.employee_code))
  const salaryDepartments = Array.from(
    new Set([
      ...departmentOptions.map((d) => d.label),
      ...employees.map((e) => e.department_name).filter((d): d is string => Boolean(d && d.trim())),
    ]),
  ).sort()
  const salaryProjects = Array.from(
    new Map([
      ...projects.map((p) => [p.id, p.name] as const),
      ...employees.flatMap((e) => (e.projects ?? []).map((p) => [p.id, p.name] as const)),
    ]).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]))
  const salaryStatuses = Array.from(new Set(employees.map((e) => e.status))).sort()
  const filteredSalaryEmployees = employees.filter((e) => {
    if (salaryFilterBy === 'without_salary' && activeSalaryCodes.has(e.employee_code)) return false
    if (
      salaryFilterBy === 'department' &&
      salaryFilterValue &&
      e.department_name !== salaryFilterValue
    )
      return false
    if (
      salaryFilterBy === 'project' &&
      salaryFilterValue &&
      !(e.projects ?? []).some((p) => p.id === salaryFilterValue)
    )
      return false
    if (salaryFilterBy === 'status' && salaryFilterValue && e.status !== salaryFilterValue)
      return false
    const q = salarySearch.trim().toLowerCase()
    if (q) {
      const hay =
        `${e.employee_code} ${e.full_name} ${e.department_name ?? ''} ${e.designation ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
  const selectedSalaryEmployee = employees.find((employee) => employee.id === salaryEmployeeId)
  const handleSelectSalaryEmployee = (id: string) => {
    setSalaryEmployeeId(id)
    const emp = employees.find((e) => e.id === id)
    if (!emp) return
    const existing = activeStructures.find((s) => s.employee_code === emp.employee_code)
    if (existing) {
      setEBasic(existing.basic_pay)
      setEAllow(existing.allowances)
      setEEpf(existing.epf_contribution ?? '0.00')
      setEPt(existing.professional_tax ?? '0.00')
      setEDed(existing.deductions)
      setEOtRate(existing.overtime_hourly_rate)
      setEFrom(existing.effective_from)
    } else {
      setEEpf('0.00')
      setEPt('0.00')
      setEFrom(emp.joined_on || todayIso())
    }
  }

  const availableYears = Array.from(new Set(payRuns.map((run) => run.pay_month.slice(0, 4)))).sort(
    (a, b) => b.localeCompare(a),
  )

  const visibleRuns = yearFilter
    ? payRuns.filter((run) => run.pay_month.slice(0, 4) === yearFilter)
    : payRuns

  const payRunColumns: Column<PayRun>[] = [
    {
      id: 'month',
      header: 'Month',
      width: 128,
      render: (run) => (
        <span className="font-medium text-foreground-ink">{formatPayMonth(run.pay_month)}</span>
      ),
    },
    {
      id: 'status',
      header: 'Payroll status',
      width: 106,
      render: (run) => <Badge tone={PAYRUN_TONE[run.status]}>{capitalizeStatus(run.status)}</Badge>,
    },
    {
      id: 'employees',
      header: 'Employees',
      width: 88,
      render: (run) => (
        <span className="text-foreground-body">
          {run.employee_count} {run.employee_count === 1 ? 'employee' : 'employees'}
        </span>
      ),
    },
    {
      id: 'gross',
      header: 'Gross pay',
      width: 84,
      render: (run) => <span className="font-medium">{inr(Number(run.total_gross))}</span>,
    },
    {
      id: 'deductions',
      header: 'Deductions',
      width: 84,
      render: (run) => (
        <span className="text-foreground-body">{inr(Number(run.total_deductions))}</span>
      ),
    },
    {
      id: 'net',
      header: 'Net pay',
      width: 88,
      render: (run) => (
        <span className="font-semibold text-foreground-ink">{inr(Number(run.total_net))}</span>
      ),
    },
    {
      id: 'updated',
      header: 'Updated',
      width: 105,
      render: (run) => (
        <span className="text-caption text-foreground-muted">
          {run.paid_at
            ? `Paid ${fmtDayYear(run.paid_at)}`
            : run.approved_at
              ? `Approved ${fmtDayYear(run.approved_at)}`
              : fmtDayYear(run.created_at)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      width: 56,
      render: (run) => (
        <RowActionMenu ariaLabel={`Actions for ${formatPayMonth(run.pay_month)}`}>
          {(close) => (
            <>
              <MenuItem
                onClick={() => {
                  close()
                  navigate(`/hrms/payroll/runs/${run.id}`)
                }}
              >
                View payslips
              </MenuItem>
              <MenuItem
                onClick={() => {
                  close()
                  openEditSalaryFromRuns()
                }}
              >
                Edit salary structure
              </MenuItem>
              {run.status === 'draft' && (
                <>
                  <MenuItem
                    onClick={() => {
                      close()
                      if (recalculatingId !== run.id) void recalculateRun(run.id)
                    }}
                  >
                    {recalculatingId === run.id ? 'Recalculating…' : 'Recalculate'}
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      close()
                      void setRunStatus(run.id, 'approved')
                    }}
                  >
                    Approve
                  </MenuItem>
                  <MenuItem
                    danger
                    onClick={() => {
                      close()
                      setDeleteRunError(null)
                      setDeletingRun(run)
                    }}
                  >
                    Delete
                  </MenuItem>
                </>
              )}
              {run.status === 'approved' && (
                <MenuItem
                  onClick={() => {
                    close()
                    void setRunStatus(run.id, 'paid')
                  }}
                >
                  Mark paid
                </MenuItem>
              )}
            </>
          )}
        </RowActionMenu>
      ),
    },
  ]

  const submitPayRun = async () => {
    setBusy(true)
    try {
      await createPayRun(`${payMonth}-01`)
      toast('Monthly payroll computed cleanly')
      setRunModal(false)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const setRunStatus = async (id: string, status: 'approved' | 'paid') => {
    try {
      await updatePayRunStatus(id, status)
      toast(`Pay run marked ${status}`)
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  const recalculateRun = async (id: string) => {
    setRecalculatingId(id)
    try {
      await recalculatePayRun(id)
      toast('Payroll recalculated cleanly')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setRecalculatingId(null)
    }
  }

  const confirmDeleteRun = async () => {
    if (!deletingRun) return
    setDeletingRunBusy(true)
    setDeleteRunError(null)
    try {
      await deletePayRun(deletingRun.id)
      toast('Draft pay run deleted')
      setDeletingRun(null)
      reload()
    } catch (err) {
      setDeleteRunError(errorMessage(err))
    } finally {
      setDeletingRunBusy(false)
    }
  }

  const openNewSalary = () => {
    setEditingSalary(null)
    setSalaryEmployeeId('')
    setEBasic('30000.00')
    setEAllow('5000.00')
    setEEpf('0.00')
    setEPt('0.00')
    setEDed('1000.00')
    setEOtRate('200.00')
    setEFrom(todayIso())
    setSalModal(true)
  }

  const openEditSalaryFromRuns = () => {
    const first = activeStructures[0] ?? structures[0] ?? null
    setSalaryFilterBy('all')
    setSalaryFilterValue('')
    setSalarySearch('')
    if (first) {
      const matched = employees.find((e) => e.employee_code === first.employee_code)
      setEditingSalary(matched ? null : first)
      setSalaryEmployeeId(matched?.id ?? '')
      setEBasic(first.basic_pay)
      setEAllow(first.allowances)
      setEEpf(first.epf_contribution ?? '0.00')
      setEPt(first.professional_tax ?? '0.00')
      setEDed(first.deductions)
      setEOtRate(first.overtime_hourly_rate)
      setEFrom(first.effective_from)
    } else {
      setEditingSalary(null)
      setSalaryEmployeeId('')
      setEBasic('30000.00')
      setEAllow('5000.00')
      setEEpf('0.00')
      setEPt('0.00')
      setEDed('1000.00')
      setEOtRate('200.00')
      setEFrom(todayIso())
    }
    setSalModal(true)
  }

  const submitSalary = async () => {
    const targetEmployee =
      selectedSalaryEmployee ??
      (editingSalary
        ? {
            id: undefined,
            employee_code: editingSalary.employee_code,
            full_name: editingSalary.employee_name,
          }
        : null)
    if (!targetEmployee) {
      toast('Select an employee before saving the salary structure.')
      return
    }
    setBusy(true)
    try {
      await upsertSalaryStructure({
        employee_id: targetEmployee.id,
        employee_code: targetEmployee.employee_code,
        employee_name: targetEmployee.full_name,
        basic_pay: eBasic,
        allowances: eAllow || '0',
        epf_contribution: eEpf || '0',
        professional_tax: ePt || '0',
        deductions: eDed || '0',
        overtime_hourly_rate: eOtRate || '0',
        effective_from: eFrom,
      })
      toast(editingSalary ? 'Salary structure updated' : 'Salary structure saved')
      setSalModal(false)
      setEditingSalary(null)
      setSalaryEmployeeId('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const submitAppraisal = async () => {
    setBusy(true)
    try {
      await createAppraisal({
        project_id: aProject || null,
        cycle_name: aCycle,
        employee_code: aCode,
        employee_name: aEmp,
        reviewer_name: aReviewer,
        goals_summary: aGoals || null,
        self_rating: aSelf ? Number(aSelf) : null,
      })
      toast('Appraisal cycle created')
      setApprModal(false)
      setACode('')
      setAEmp('')
      setAGoals('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const completeAppraisal = async (id: string) => {
    try {
      await updateAppraisal(id, { manager_rating: 5, status: 'completed' })
      toast('Appraisal completed')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payroll & performance"
        hideTitle
        subtitle="Manage salary structures, compute payslips with approved overtime and unpaid leave LOP, and run employee appraisals."
        actions={
          <>
            {canManagePayroll && (
              <>
                <Button disabled={loading || error !== null} onClick={openNewSalary}>
                  <Plus size={15} className="mr-1.5" />
                  Set salary
                </Button>
                <Button
                  onClick={() => {
                    setAProject(projectId || projects[0]?.id || '')
                    setApprModal(true)
                  }}
                >
                  <Plus size={15} className="mr-1.5" />
                  New appraisal
                </Button>
                <Button
                  variant="primary"
                  disabled={activeStructures.length === 0}
                  onClick={() => setRunModal(true)}
                >
                  <Plus size={15} className="mr-1.5" />
                  Run payroll
                </Button>
              </>
            )}
          </>
        }
        kpis={[
          {
            label: 'Pay runs',
            value: canManagePayroll ? String(payRuns.length) : 'Restricted',
            info: 'Monthly payroll batches',
          },
          {
            label: 'Salary structures',
            value: canManagePayroll ? String(activeStructures.length) : 'Restricted',
            info: 'Active pay cards',
          },
          {
            label: 'Open appraisals',
            value: String(openAppraisals.length),
            info: 'Reviews in progress',
          },
        ]}
      />

      <Tabs
        variant="line"
        label="Payroll and performance sections"
        items={
          canManagePayroll
            ? [
                { id: 'runs', label: 'Pay runs & payslips' },
                { id: 'appraisals', label: 'Appraisals' },
              ]
            : [{ id: 'appraisals', label: 'Appraisals' }]
        }
        active={activeTab}
        onChange={(id) => setTab(id as PayrollTab)}
      />

      {error && (
        <Card role="alert" className="border-danger/40 bg-danger-soft/40">
          <Text variant="body" tone="danger">
            {error}
          </Text>
        </Card>
      )}

      {loading ? (
        activeTab === 'runs' ? (
          <TableShimmer columns={PAYRUN_SHIMMER_COLUMNS} label="Loading payroll and payslips" />
        ) : (
          <ListShimmer label="Loading appraisals" />
        )
      ) : activeTab === 'runs' ? (
        <div className="space-y-3">
          {payRuns.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Text variant="caption" tone="muted">
                Select a month to inspect all employee payslips on a full page.
              </Text>
              <label className="flex items-center gap-2 text-caption font-medium text-foreground-body">
                <span>Year</span>
                <select
                  aria-label="Filter pay runs by year"
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  className="h-[34px] rounded-control border border-line-input bg-surface px-3 text-caption text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15"
                >
                  <option value="">All years</option>
                  {availableYears.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {payRuns.length === 0 ? (
            <EmptyState
              icon={<BadgeIndianRupee size={28} />}
              title="No pay runs computed yet"
              description="Set at least one employee salary structure, then compute a monthly pay run."
            />
          ) : (
            <DataTable
              columns={payRunColumns}
              rows={visibleRuns}
              rowKey={(run) => run.id}
              emptyMessage="No pay runs found for the selected year"
            />
          )}
        </div>
      ) : appraisals.length === 0 ? (
        <EmptyState
          icon={<BadgeIndianRupee size={28} />}
          title="No performance appraisals yet"
          description="Start a quarterly or milestone appraisal cycle for site engineers and supervisors."
        />
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {appraisals.map((a) => (
              <li
                key={a.id}
                className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Text variant="cardTitle">{a.employee_name}</Text>
                    <Badge tone="neutral">{a.employee_code}</Badge>
                    <Badge tone="info">{a.cycle_name}</Badge>
                    <Badge tone={APPRAISAL_TONE[a.status]}>{capitalizeStatus(a.status)}</Badge>
                  </div>
                  <Text variant="caption" tone="muted">
                    Reviewer: {a.reviewer_name}
                    {a.project_id ? ` · ${projectNames.get(a.project_id) ?? 'Site'}` : ''} · Self:{' '}
                    {a.self_rating ?? '—'}/5 · Manager: {a.manager_rating ?? '—'}/5
                  </Text>
                </div>
                {canManagePayroll && a.status !== 'completed' && (
                  <Button size="sm" onClick={() => void completeAppraisal(a.id)}>
                    Complete review
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Modal
        open={runModal}
        onClose={() => setRunModal(false)}
        title="Run monthly payroll"
        footer={
          <>
            <Button onClick={() => setRunModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !payMonth}
              onClick={() => void submitPayRun()}
            >
              Compute payroll
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <FormField label="Pay month" required>
            <Input
              aria-label="Pay month"
              type="month"
              value={payMonth}
              onChange={(e) => setPayMonth(e.target.value)}
            />
          </FormField>
          <Text variant="caption" tone="muted">
            Includes active salary structures, approved timesheet overtime hours, and approved
            unpaid leave LOP deductions for the selected month.
          </Text>
        </div>
      </Modal>

      <Modal
        open={deletingRun !== null}
        onClose={() => {
          if (!deletingRunBusy) setDeletingRun(null)
        }}
        title={deletingRun ? `Delete ${formatPayMonth(deletingRun.pay_month)} pay run` : ''}
        footer={
          <>
            <Button disabled={deletingRunBusy} onClick={() => setDeletingRun(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deletingRunBusy}
              onClick={() => void confirmDeleteRun()}
            >
              {deletingRunBusy ? 'Deleting…' : 'Delete pay run'}
            </Button>
          </>
        }
      >
        {deletingRun && (
          <div className="space-y-3">
            <Text variant="body">
              Permanently delete the draft pay run and its {deletingRun.employee_count}{' '}
              {deletingRun.employee_count === 1 ? 'payslip' : 'payslips'} for{' '}
              <strong>{formatPayMonth(deletingRun.pay_month)}</strong>? You can run payroll for this
              month again anytime.
            </Text>
            {deleteRunError && (
              <Text variant="caption" tone="danger" role="alert">
                {deleteRunError}
              </Text>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={salModal}
        onClose={() => {
          setSalModal(false)
          setEditingSalary(null)
        }}
        title={
          editingSalary
            ? `Edit salary · ${editingSalary.employee_name}`
            : 'Set employee salary structure'
        }
        footer={
          <>
            <Button
              onClick={() => {
                setSalModal(false)
                setEditingSalary(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy || (!selectedSalaryEmployee && !editingSalary)}
              onClick={() => void submitSalary()}
            >
              Save salary
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          {editingSalary ? (
            <div className="rounded-control border border-line bg-canvas px-3 py-2 text-caption text-foreground-body">
              <span className="font-medium text-foreground-ink">{editingSalary.employee_name}</span>{' '}
              ({editingSalary.employee_code})
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Filter employees by">
                  <OptionField
                    aria-label="Filter employees by"
                    value={salaryFilterBy}
                    onChange={(event) => {
                      const next = event.target.value as typeof salaryFilterBy
                      setSalaryFilterBy(next)
                      setSalaryFilterValue('')
                    }}
                    options={[
                      { value: 'all', label: 'All employees' },
                      { value: 'without_salary', label: 'Without active salary' },
                      { value: 'department', label: 'Department' },
                      { value: 'project', label: 'Project' },
                      { value: 'status', label: 'Status' },
                    ]}
                  />
                </FormField>
                {salaryFilterBy === 'department' ? (
                  <FormField label="Department">
                    <OptionField
                      aria-label="Filter department"
                      value={salaryFilterValue}
                      onChange={(event) => setSalaryFilterValue(event.target.value)}
                      placeholder="All departments"
                      options={salaryDepartments.map((d) => ({ value: d, label: d }))}
                    />
                  </FormField>
                ) : salaryFilterBy === 'project' ? (
                  <FormField label="Project">
                    <OptionField
                      aria-label="Filter project"
                      value={salaryFilterValue}
                      onChange={(event) => setSalaryFilterValue(event.target.value)}
                      placeholder="All projects"
                      options={salaryProjects.map(([id, name]) => ({ value: id, label: name }))}
                    />
                  </FormField>
                ) : salaryFilterBy === 'status' ? (
                  <FormField label="Status">
                    <OptionField
                      aria-label="Filter status"
                      value={salaryFilterValue}
                      onChange={(event) => setSalaryFilterValue(event.target.value)}
                      placeholder="All statuses"
                      options={salaryStatuses.map((s) => ({ value: s, label: s }))}
                    />
                  </FormField>
                ) : (
                  <FormField label="Search employee">
                    <Input
                      aria-label="Search employee"
                      placeholder="Name or code (e.g. EMP-)"
                      value={salarySearch}
                      onChange={(e) => setSalarySearch(e.target.value)}
                    />
                  </FormField>
                )}
              </div>
              {salaryFilterBy !== 'all' && salaryFilterBy !== 'without_salary' && (
                <FormField label="Search employee">
                  <Input
                    aria-label="Search employee"
                    placeholder="Name or code (e.g. EMP-)"
                    value={salarySearch}
                    onChange={(e) => setSalarySearch(e.target.value)}
                  />
                </FormField>
              )}
              <FormField label="Employee" required>
                <OptionField
                  aria-label="Salary employee"
                  value={salaryEmployeeId}
                  onChange={(event) => handleSelectSalaryEmployee(event.target.value)}
                  placeholder={
                    filteredSalaryEmployees.length === 0
                      ? 'No matching employees'
                      : `Select an employee (${filteredSalaryEmployees.length})`
                  }
                  options={filteredSalaryEmployees.map((employee) => ({
                    value: employee.id,
                    label: [
                      `${employee.employee_code} · ${employee.full_name}`,
                      employee.department_name,
                      employee.designation,
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  }))}
                />
              </FormField>
              {selectedSalaryEmployee && (
                <Text variant="caption" tone="muted">
                  {selectedSalaryEmployee.department_name ?? 'No department'}
                  {selectedSalaryEmployee.designation
                    ? ` · ${selectedSalaryEmployee.designation}`
                    : ''}
                  {activeSalaryCodes.has(selectedSalaryEmployee.employee_code)
                    ? ' · Existing active salary pre-filled'
                    : ' · No active salary yet'}
                </Text>
              )}
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Basic pay (₹)" required>
              <Input
                aria-label="Basic pay"
                value={eBasic}
                onChange={(e) => setEBasic(e.target.value)}
              />
            </FormField>
            <FormField label="Allowances (₹)">
              <Input
                aria-label="Allowances"
                value={eAllow}
                onChange={(e) => setEAllow(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="EPF contribution (₹)">
              <Input
                aria-label="EPF contribution"
                value={eEpf}
                onChange={(e) => setEEpf(e.target.value)}
              />
            </FormField>
            <FormField label="Professional tax (₹)">
              <Input
                aria-label="Professional tax"
                value={ePt}
                onChange={(e) => setEPt(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Fixed deductions (₹)">
              <Input
                aria-label="Fixed deductions"
                value={eDed}
                onChange={(e) => setEDed(e.target.value)}
              />
            </FormField>
            <FormField label="OT hourly rate">
              <Input
                aria-label="OT hourly rate"
                value={eOtRate}
                onChange={(e) => setEOtRate(e.target.value)}
              />
            </FormField>
            <FormField label="Effective from" required>
              <Input
                aria-label="Effective from"
                type="date"
                value={eFrom}
                onChange={(e) => setEFrom(e.target.value)}
              />
            </FormField>
          </div>
        </div>
      </Modal>

      <Modal
        open={apprModal}
        onClose={() => setApprModal(false)}
        title="New appraisal cycle"
        footer={
          <>
            <Button onClick={() => setApprModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={
                busy || !aCycle.trim() || !aCode.trim() || !aEmp.trim() || !aReviewer.trim()
              }
              onClick={() => void submitAppraisal()}
            >
              Create appraisal
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Review cycle" required>
              <Input
                aria-label="Review cycle"
                value={aCycle}
                onChange={(e) => setACycle(e.target.value)}
              />
            </FormField>
            <FormField label="Project site (optional)">
              <OptionField
                aria-label="Appraisal project"
                value={aProject}
                placeholder="Organization-wide"
                onChange={(e) => setAProject(e.target.value)}
                options={projects.map((p) => ({ value: p.id, label: p.name }))}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Employee code" required>
              <Input
                aria-label="Appraisal employee code"
                value={aCode}
                onChange={(e) => setACode(e.target.value)}
              />
            </FormField>
            <FormField label="Employee name" required>
              <Input
                aria-label="Appraisal employee name"
                value={aEmp}
                onChange={(e) => setAEmp(e.target.value)}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Reviewer name" required>
              <Input
                aria-label="Reviewer name"
                value={aReviewer}
                onChange={(e) => setAReviewer(e.target.value)}
              />
            </FormField>
            <FormField label="Self rating (1-5)">
              <Input
                aria-label="Self rating"
                type="number"
                min={1}
                max={5}
                value={aSelf}
                onChange={(e) => setASelf(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="Goals summary">
            <Textarea
              aria-label="Goals summary"
              value={aGoals}
              onChange={(e) => setAGoals(e.target.value)}
            />
          </FormField>
        </div>
      </Modal>
    </div>
  )
}
