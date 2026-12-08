import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, BadgeIndianRupee, Plus } from 'lucide-react'
import { errorMessage } from '@shared/api/client'
import { useCan, useCanAny } from '@shared/auth/useCan'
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
  useToast,
  type BadgeTone,
} from '@shared/components'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  createPayRun,
  listPayRuns,
  listPayslips,
  listSalaryStructures,
  updatePayRunStatus,
  upsertSalaryStructure,
  type PayRun,
  type PayRunStatus,
  type Payslip,
  type SalaryStructure,
} from './hrmsApi'

type PayrollTab = 'runs' | 'structures'

const PAYRUN_TONE: Record<PayRunStatus, BadgeTone> = {
  draft: 'warning',
  approved: 'info',
  paid: 'success',
}

const currentMonth = () => new Date().toISOString().slice(0, 7)
const todayIso = () => new Date().toISOString().slice(0, 10)

/**
 * Salary structures, pay runs and payslips. Preparing payroll (hrms:payroll) and approving it
 * (hrms:payroll_approve) are separate roles; either one reads it. Appraisals are on the
 * Performance page.
 */
export default function PayrollPage() {
  const canView = useCanAny('hrms:payroll', 'hrms:payroll_approve')
  const canPrepare = useCan('hrms:payroll')
  const canApprove = useCan('hrms:payroll_approve')
  const toast = useToast()

  const [tab, setTab] = useState<PayrollTab>('runs')
  const [structures, setStructures] = useState<SalaryStructure[]>([])
  const [payRuns, setPayRuns] = useState<PayRun[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = String(rev)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [selectedRun, setSelectedRun] = useState<PayRun | null>(null)
  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [loadingSlips, setLoadingSlips] = useState(false)

  const [runModal, setRunModal] = useState(false)
  const [payMonth, setPayMonth] = useState(currentMonth)

  const [salModal, setSalModal] = useState(false)
  const [eCode, setECode] = useState('')
  const [eName, setEName] = useState('')
  const [eBasic, setEBasic] = useState('30000.00')
  const [eAllow, setEAllow] = useState('5000.00')
  const [eDed, setEDed] = useState('1000.00')
  const [eOtRate, setEOtRate] = useState('200.00')
  const [eFrom, setEFrom] = useState(todayIso)

  useEffect(() => {
    if (!canView) return
    let cancelled = false
    Promise.all([listSalaryStructures(), listPayRuns()])
      .then(([sRes, rRes]) => {
        if (cancelled) return
        setStructures(sRes.items)
        setPayRuns(rRes.items)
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
  }, [canView, loadKey])

  const loading = canView && settledKey !== loadKey
  const reload = () => setRev((n) => n + 1)

  if (!canView) {
    return (
      <EmptyState
        icon={<BadgeIndianRupee size={28} />}
        title="You do not have access to payroll"
        description="Ask an org admin for an HRMS role that prepares or approves payroll."
      />
    )
  }

  const activeStructures = structures.filter((s) => s.status === 'active')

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
    setBusy(true)
    try {
      await upsertSalaryStructure({
        employee_code: eCode,
        employee_name: eName,
        basic_pay: eBasic,
        allowances: eAllow || '0',
        deductions: eDed || '0',
        overtime_hourly_rate: eOtRate || '0',
        effective_from: eFrom,
      })
      toast('Salary structure saved')
      setSalModal(false)
      setECode('')
      setEName('')
      reload()
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="HRMS · Payroll"
        title="Payroll"
        hideTitle
        subtitle="Manage salary structures, compute payslips with approved overtime and unpaid leave LOP, then approve and release pay runs."
        actions={
          <>
            <Link to="/hrms">
              <Button>
                <ArrowLeft size={15} className="mr-1.5" />
                HRMS overview
              </Button>
            </Link>
            {canPrepare && (
              <>
                <Button onClick={() => setSalModal(true)}>
                  <Plus size={15} className="mr-1.5" />
                  Set salary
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
          { label: 'Pay runs', value: String(payRuns.length), note: 'Monthly payroll batches' },
          {
            label: 'Salary structures',
            value: String(activeStructures.length),
            note: 'Active pay cards',
          },
          {
            label: 'Awaiting approval',
            value: String(payRuns.filter((r) => r.status === 'draft').length),
            note: 'Draft pay runs',
          },
        ]}
      />

      <Tabs
        items={[
          { id: 'runs', label: 'Pay runs & payslips', count: payRuns.length },
          { id: 'structures', label: 'Salary structures', count: structures.length },
        ]}
        active={tab}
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
            Loading payroll…
          </Text>
        </Card>
      ) : tab === 'runs' ? (
        payRuns.length === 0 ? (
          <EmptyState
            icon={<BadgeIndianRupee size={28} />}
            title="No pay runs computed yet"
            description={
              canPrepare
                ? 'Set at least one employee salary structure, then compute a monthly pay run.'
                : 'Pay runs show here once payroll has computed them.'
            }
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
                    {canApprove && run.status === 'draft' && (
                      <Button size="sm" onClick={() => void setRunStatus(run.id, 'approved')}>
                        Approve
                      </Button>
                    )}
                    {canApprove && run.status === 'approved' && (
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
      ) : structures.length === 0 ? (
        <EmptyState
          icon={<BadgeIndianRupee size={28} />}
          title="No salary structures yet"
          description="Assign monthly basic, allowances, deductions, and overtime rates by employee code."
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
              disabled={busy || !eCode.trim() || !eName.trim()}
              onClick={() => void submitSalary()}
            >
              Save salary
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Employee code" required>
              <Input
                aria-label="Salary employee code"
                placeholder="e.g. EMP-301"
                value={eCode}
                onChange={(e) => setECode(e.target.value)}
              />
            </FormField>
            <FormField label="Employee name" required>
              <Input
                aria-label="Salary employee name"
                placeholder="Full name"
                value={eName}
                onChange={(e) => setEName(e.target.value)}
              />
            </FormField>
          </div>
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
    </div>
  )
}
