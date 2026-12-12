import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BadgeIndianRupee, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Badge,
  Button,
  Card,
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
import type { ProjectDetail } from '@shared/projects/projectsApi'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  createAppraisal,
  createPayRun,
  listAppraisals,
  listPayRuns,
  listPayslips,
  listSalaryStructures,
  updateAppraisal,
  updatePayRunStatus,
  upsertSalaryStructure,
  type Appraisal,
  type AppraisalStatus,
  type PayRun,
  type PayRunStatus,
  type Payslip,
  type SalaryStructure,
} from './hrmsApi'
import { loadEmployees, type EmployeeFilter, type EmployeeRow } from './api'
import { useDepartmentOptions } from './helpers'
import OptionField from './OptionField'

type PayrollTab = 'runs' | 'structures' | 'appraisals'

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
  const limit = 100
  const firstPage = await loadEmployees(filters, limit, 0)
  const remainingPageCount = Math.max(0, Math.ceil(firstPage.total / limit) - 1)
  const remainingPages = await Promise.all(
    Array.from({ length: remainingPageCount }, (_, index) =>
      loadEmployees(filters, limit, (index + 1) * limit),
    ),
  )
  return [...firstPage.items, ...remainingPages.flatMap((page) => page.items)]
}

export default function PayrollPage({
  projects,
  projectId,
}: {
  projects: readonly ProjectDetail[]
  projectId: string
}) {
  const canView = useCan('hrms:view')
  const canManagePayroll = useCan('hrms:payroll')
  const toast = useToast()
  const departmentOptions = useDepartmentOptions()

  const [tab, setTab] = useState<PayrollTab>('runs')
  const [structures, setStructures] = useState<SalaryStructure[]>([])
  const [payRuns, setPayRuns] = useState<PayRun[]>([])
  const [appraisals, setAppraisals] = useState<Appraisal[]>([])
  const [employees, setEmployees] = useState<EmployeeRow[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${canManagePayroll ? 'full' : 'view'}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [selectedRun, setSelectedRun] = useState<PayRun | null>(null)
  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [loadingSlips, setLoadingSlips] = useState(false)

  const [runModal, setRunModal] = useState(false)
  const [payMonth, setPayMonth] = useState(currentMonth)

  const [salModal, setSalModal] = useState(false)
  const [salaryFilterBy, setSalaryFilterBy] = useState<
    'all' | 'without_salary' | 'department' | 'project' | 'status'
  >('all')
  const [salaryFilterValue, setSalaryFilterValue] = useState('')
  const [salarySearch, setSalarySearch] = useState('')
  const [salaryEmployeeId, setSalaryEmployeeId] = useState('')
  const [eBasic, setEBasic] = useState('30000.00')
  const [eAllow, setEAllow] = useState('5000.00')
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
      ...employees
        .map((e) => e.department_name)
        .filter((d): d is string => Boolean(d && d.trim())),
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
    if (salaryFilterBy === 'department' && salaryFilterValue && e.department_name !== salaryFilterValue)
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
      const hay = `${e.employee_code} ${e.full_name} ${e.department_name ?? ''} ${e.designation ?? ''}`.toLowerCase()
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
      setEDed(existing.deductions)
      setEOtRate(existing.overtime_hourly_rate)
      setEFrom(existing.effective_from)
    }
  }

  const openPayslips = async (run: PayRun) => {
    setSelectedRun(run)
    setLoadingSlips(true)
    try {
      const res = await listPayslips(run.id)
      setPayslips(res.items)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setLoadingSlips(false)
    }
  }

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

  const submitSalary = async () => {
    if (!selectedSalaryEmployee) {
      toast('Select an employee before saving the salary structure.')
      return
    }
    setBusy(true)
    try {
      await upsertSalaryStructure({
        employee_id: selectedSalaryEmployee.id,
        employee_code: selectedSalaryEmployee.employee_code,
        employee_name: selectedSalaryEmployee.full_name,
        basic_pay: eBasic,
        allowances: eAllow || '0',
        deductions: eDed || '0',
        overtime_hourly_rate: eOtRate || '0',
        effective_from: eFrom,
      })
      toast('Salary structure saved')
      setSalModal(false)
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
        eyebrow="HRMS · Payroll & performance"
        title="Payroll & performance"
        hideTitle
        subtitle="Manage salary structures, compute payslips with approved overtime and unpaid leave LOP, and run employee appraisals."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canManagePayroll && (
              <>
                <Button disabled={loading || error !== null} onClick={() => setSalModal(true)}>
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
            note: 'Monthly payroll batches',
          },
          {
            label: 'Salary structures',
            value: canManagePayroll ? String(activeStructures.length) : 'Restricted',
            note: 'Active pay cards',
          },
          {
            label: 'Open appraisals',
            value: String(openAppraisals.length),
            note: 'Reviews in progress',
          },
        ]}
      />

      <Tabs
        items={
          canManagePayroll
            ? [
                { id: 'runs', label: 'Pay runs & payslips', count: payRuns.length },
                { id: 'structures', label: 'Salary structures', count: structures.length },
                { id: 'appraisals', label: 'Appraisals', count: appraisals.length },
              ]
            : [{ id: 'appraisals', label: 'Appraisals', count: appraisals.length }]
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
        <Card>
          <Text variant="body" tone="muted">
            Loading payroll and performance…
          </Text>
        </Card>
      ) : activeTab === 'runs' ? (
        payRuns.length === 0 ? (
          <EmptyState
            icon={<BadgeIndianRupee size={28} />}
            title="No pay runs computed yet"
            description="Set at least one employee salary structure, then compute a monthly pay run."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {payRuns.map((run) => (
                <li
                  key={run.id}
                  className="flex flex-col justify-between gap-3 p-card sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text variant="cardTitle">{run.pay_month.slice(0, 7)}</Text>
                      <Badge tone={PAYRUN_TONE[run.status]}>{run.status}</Badge>
                      <Badge tone="neutral">{run.employee_count} employees</Badge>
                    </div>
                    <Text variant="caption" tone="muted">
                      Gross {inr(Number(run.total_gross))} · Deductions{' '}
                      {inr(Number(run.total_deductions))} · Net {inr(Number(run.total_net))}
                    </Text>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button size="sm" onClick={() => void openPayslips(run)}>
                      View payslips
                    </Button>
                    {run.status === 'draft' && (
                      <Button size="sm" onClick={() => void setRunStatus(run.id, 'approved')}>
                        Approve
                      </Button>
                    )}
                    {run.status === 'approved' && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => void setRunStatus(run.id, 'paid')}
                      >
                        Mark paid
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : activeTab === 'structures' ? (
        structures.length === 0 ? (
          <EmptyState
            icon={<BadgeIndianRupee size={28} />}
            title="No salary structures yet"
            description="Select an employee and assign monthly basic, allowances, deductions, and overtime rates."
          />
        ) : (
          <Card padded={false}>
            <ul className="divide-y divide-line">
              {structures.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-col justify-between gap-2 p-card sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Text variant="cardTitle">{s.employee_name}</Text>
                      <Badge tone="neutral">{s.employee_code}</Badge>
                      <Badge tone={s.status === 'active' ? 'success' : 'neutral'}>{s.status}</Badge>
                    </div>
                    <Text variant="caption" tone="muted">
                      Basic {inr(Number(s.basic_pay))} + Allowances {inr(Number(s.allowances))} ·
                      Deductions {inr(Number(s.deductions))} · OT{' '}
                      {inr(Number(s.overtime_hourly_rate))}/hr · Eff. {fmtDayYear(s.effective_from)}
                    </Text>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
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
                    <Badge tone={APPRAISAL_TONE[a.status]}>{a.status.replace('_', ' ')}</Badge>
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
        open={selectedRun !== null}
        onClose={() => setSelectedRun(null)}
        title={selectedRun ? `Payslips · ${selectedRun.pay_month.slice(0, 7)}` : 'Payslips'}
        footer={<Button onClick={() => setSelectedRun(null)}>Close</Button>}
      >
        {loadingSlips ? (
          <Text variant="body" tone="muted">
            Loading payslips…
          </Text>
        ) : payslips.length === 0 ? (
          <Text variant="body" tone="muted">
            No payslips generated for this pay run.
          </Text>
        ) : (
          <ul className="divide-y divide-line">
            {payslips.map((slip) => (
              <li key={slip.id} className="space-y-1 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Text variant="cardTitle">
                    {slip.employee_name} ({slip.employee_code})
                  </Text>
                  <Badge tone="success">Net {inr(Number(slip.net_pay))}</Badge>
                </div>
                <Text variant="caption" tone="muted">
                  Gross {inr(Number(slip.gross_pay))} (incl. {slip.overtime_hours} OT hrs ={' '}
                  {inr(Number(slip.overtime_pay))}) · LOP {slip.unpaid_leave_days}d (
                  {inr(Number(slip.lop_deduction))}) + Fixed {inr(Number(slip.other_deductions))}
                </Text>
              </li>
            ))}
          </ul>
        )}
      </Modal>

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
        open={salModal}
        onClose={() => setSalModal(false)}
        title="Set employee salary structure"
        footer={
          <>
            <Button onClick={() => setSalModal(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !selectedSalaryEmployee}
              onClick={() => void submitSalary()}
            >
              Save salary
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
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
              {selectedSalaryEmployee.designation ? ` · ${selectedSalaryEmployee.designation}` : ''}
              {activeSalaryCodes.has(selectedSalaryEmployee.employee_code)
                ? ' · Existing active salary pre-filled'
                : ' · No active salary yet'}
            </Text>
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
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Fixed deductions">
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
