import { useEffect, useState } from 'react'
import { ArrowLeft, Download, RefreshCw, Search } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { useCan } from '@shared/auth/useCan'
import SignatureToggle from '@shared/branding/SignatureToggle'
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  Input,
  MenuItem,
  PageHeader,
  Text,
  useToast,
  type Column,
} from '@shared/components'
import { inr } from '@shared/utils/format'
import PayslipBreakdownModal from './PayslipBreakdownModal'
import RowActionMenu from './RowActionMenu'
import { TableShimmer, type ShimmerColumn } from './TableShimmer'
import {
  downloadPayRunPayslipsZip,
  downloadPayrollPayslipPdf,
  formatPayMonth,
  listPayRuns,
  listPayslips,
  loadPayslipSignatory,
  payslipTotalDeductions,
  recalculatePayRun,
  type PayRun,
  type Payslip,
} from './hrmsApi'

const PAYSLIP_SHIMMER_COLUMNS: readonly ShimmerColumn[] = [
  { id: 'employee', header: 'Employee', width: 170, variant: 'double' },
  { id: 'earnings', header: 'Basic & Allowances', width: 120, variant: 'double' },
  { id: 'overtime', header: 'Overtime', width: 90, variant: 'double' },
  { id: 'gross', header: 'Gross pay', width: 90, variant: 'bar' },
  { id: 'deductions', header: 'Deductions', width: 140, variant: 'double' },
  { id: 'net', header: 'Net pay', width: 95, variant: 'bar' },
  { id: 'bank', header: 'Bank', width: 110, variant: 'bar' },
  { id: 'actions', header: 'Actions', width: 56, variant: 'icon' },
]

export default function PayRunPayslipsPage() {
  const { payRunId = '' } = useParams<{ payRunId: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const canManagePayroll = useCan('hrms:payroll')

  const [runs, setRuns] = useState<PayRun[]>([])
  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [rev, setRev] = useState(0)
  const loadKey = `${payRunId}:${rev}`
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [detailSlip, setDetailSlip] = useState<Payslip | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadingZip, setDownloadingZip] = useState(false)
  const [recalculating, setRecalculating] = useState(false)
  const [signed, setSigned] = useState(true)
  const signatory = useAsync('payslip-signatory', loadPayslipSignatory, {
    enabled: canManagePayroll,
  }).data

  const loading = Boolean(canManagePayroll && payRunId) && settledKey !== loadKey

  useEffect(() => {
    if (!canManagePayroll || !payRunId) return
    let cancelled = false
    Promise.all([listPayRuns(), listPayslips(payRunId)])
      .then(([runRes, slipRes]) => {
        if (cancelled) return
        setRuns(runRes.items)
        setPayslips(slipRes.items)
        setError(null)
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err))
      })
      .finally(() => {
        if (!cancelled) setSettledKey(loadKey)
      })
    return () => {
      cancelled = true
    }
  }, [canManagePayroll, payRunId, loadKey])

  const selectedRun = runs.find((r) => r.id === payRunId) ?? null
  const activeMonthIso = selectedRun?.pay_month ?? payslips[0]?.pay_month ?? ''
  const activeMonthLabel = activeMonthIso ? formatPayMonth(activeMonthIso) : 'Monthly payslips'

  const filteredPayslips = payslips.filter((slip) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const hay =
      `${slip.employee_name} ${slip.employee_code} ${slip.designation ?? ''} ${slip.department_name ?? ''}`.toLowerCase()
    return hay.includes(q)
  })

  const totalGross = selectedRun
    ? Number(selectedRun.total_gross)
    : payslips.reduce((sum, s) => sum + Number(s.gross_pay), 0)
  const totalDeductions = selectedRun
    ? Number(selectedRun.total_deductions)
    : payslips.reduce((sum, s) => sum + payslipTotalDeductions(s), 0)
  const totalNet = selectedRun
    ? Number(selectedRun.total_net)
    : payslips.reduce((sum, s) => sum + Number(s.net_pay), 0)

  const downloadSlipPdf = async (slip: Payslip) => {
    setDownloadingId(slip.id)
    try {
      await downloadPayrollPayslipPdf(slip.pay_run_id, slip, activeMonthIso || undefined, signed)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setDownloadingId(null)
    }
  }

  const downloadRunZip = async () => {
    if (!payRunId || !activeMonthIso) return
    setDownloadingZip(true)
    try {
      await downloadPayRunPayslipsZip(payRunId, activeMonthIso, signed)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setDownloadingZip(false)
    }
  }

  const recalculateRun = async () => {
    if (!payRunId) return
    setRecalculating(true)
    try {
      await recalculatePayRun(payRunId)
      toast('Payroll recalculated cleanly')
      setRev((n) => n + 1)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setRecalculating(false)
    }
  }

  const columns: Column<Payslip>[] = [
    {
      id: 'employee',
      header: 'Employee',
      width: 170,
      render: (slip) => {
        const meta = [slip.designation, slip.department_name].filter(Boolean).join(' · ')
        return (
          <div className="space-y-0.5">
            <div className="font-medium text-foreground-ink">
              {slip.employee_name} ({slip.employee_code})
            </div>
            {meta && (
              <Text variant="caption" tone="muted">
                {meta}
              </Text>
            )}
          </div>
        )
      },
    },
    {
      id: 'earnings',
      header: 'Basic & Allowances',
      width: 120,
      render: (slip) => (
        <div className="space-y-0.5 text-caption">
          <div className="font-medium text-foreground-ink">
            Basic {inr(Number(slip.basic_pay))}
          </div>
          <div className="text-foreground-muted">
            Allowances {inr(Number(slip.allowances))}
          </div>
        </div>
      ),
    },
    {
      id: 'overtime',
      header: 'Overtime',
      width: 90,
      render: (slip) => (
        <div className="space-y-0.5 text-caption">
          <div className="font-medium text-foreground-ink">{inr(Number(slip.overtime_pay))}</div>
          <div className="text-foreground-muted">{slip.overtime_hours} hrs</div>
        </div>
      ),
    },
    {
      id: 'gross',
      header: 'Gross pay',
      width: 90,
      render: (slip) => (
        <span className="font-medium text-foreground-ink">{inr(Number(slip.gross_pay))}</span>
      ),
    },
    {
      id: 'deductions',
      header: 'Deductions',
      width: 170,
      render: (slip) => {
        const epf = Number(slip.epf_contribution ?? 0)
        const pt = Number(slip.professional_tax ?? 0)
        const lop = Number(slip.lop_deduction)
        const fixed = Number(slip.other_deductions)
        const breakdown = [
          ...(epf > 0 ? [`EPF ${inr(epf)}`] : []),
          ...(pt > 0 ? [`PT ${inr(pt)}`] : []),
          ...(lop > 0 ? [`LOP ${slip.unpaid_leave_days}d (${inr(lop)})`] : []),
          ...(fixed > 0 || (epf === 0 && pt === 0 && lop === 0) ? [`Fixed ${inr(fixed)}`] : []),
        ].join(' · ')
        return (
          <div className="space-y-0.5 text-caption">
            <div className="font-medium text-foreground-ink">
              {inr(payslipTotalDeductions(slip))}
            </div>
            <div className="text-foreground-muted">{breakdown}</div>
          </div>
        )
      },
    },
    {
      id: 'net',
      header: 'Net pay',
      width: 95,
      render: (slip) => (
        <span className="font-semibold text-foreground-ink">{inr(Number(slip.net_pay))}</span>
      ),
    },
    {
      id: 'bank',
      header: 'Bank',
      width: 110,
      render: (slip) => {
        const masked = slip.bank_account_last4 ? `••••${slip.bank_account_last4}` : null
        const label =
          slip.bank_name && masked
            ? `${slip.bank_name} (${masked})`
            : (slip.bank_name ?? masked ?? '—')
        return <span className="text-caption text-foreground-muted">{label}</span>
      },
    },
    {
      id: 'actions',
      header: 'Actions',
      width: 56,
      render: (slip) => (
        <RowActionMenu ariaLabel={`Actions for ${slip.employee_name}`}>
          {(close) => (
            <>
              <MenuItem
                onClick={() => {
                  close()
                  setDetailSlip(slip)
                }}
              >
                View breakdown
              </MenuItem>
              <MenuItem
                onClick={() => {
                  close()
                  if (downloadingId !== slip.id) void downloadSlipPdf(slip)
                }}
              >
                {downloadingId === slip.id ? 'Downloading…' : 'Download PDF'}
              </MenuItem>
            </>
          )}
        </RowActionMenu>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/hrms/payroll"
          className="inline-flex w-fit items-center gap-1.5 text-caption font-medium text-foreground-body transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Payroll / view</span>
        </Link>
      </div>

      {!canManagePayroll ? (
        <Card>
          <Text variant="body" tone="muted">
            You do not have permission to view organization payroll payslips.
          </Text>
        </Card>
      ) : (
        <>
          <PageHeader
            title={`Payslips · ${activeMonthLabel}`}
            kpis={[
              { label: 'Employees', value: String(payslips.length), info: 'Generated payslips' },
              {
                label: 'Gross pay',
                value: inr(totalGross),
                info: 'Basic, allowances, and approved overtime',
              },
              {
                label: 'Deductions',
                value: inr(totalDeductions),
                info: 'EPF, PT, LOP, and fixed deductions',
              },
              {
                label: 'Net payable',
                value: inr(totalNet),
                info: 'Total payout for this run',
              },
            ]}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {runs.length > 0 && (
                <label className="flex items-center gap-2 text-caption font-medium text-foreground-body">
                  <span>Month</span>
                  <select
                    aria-label="Pay month"
                    value={payRunId}
                    onChange={(e) => navigate(`/hrms/payroll/runs/${e.target.value}`)}
                    className="h-[36px] rounded-control border border-line-input bg-surface px-3 text-caption text-foreground-ink shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-light focus:border-brand focus:ring-3 focus:ring-brand/15"
                  >
                    {runs.map((run) => (
                      <option key={run.id} value={run.id}>
                        {formatPayMonth(run.pay_month)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selectedRun?.status === 'draft' ? (
                <Text variant="caption" tone="muted">
                  Payslips are signed once this pay run is approved.
                </Text>
              ) : (
                selectedRun &&
                signatory !== undefined && (
                  <SignatureToggle
                    label="Add signature to payslips"
                    signature={signatory}
                    checked={signed}
                    onChange={setSigned}
                  />
                )
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <div className="relative w-full sm:w-72">
                <Search
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-foreground-muted"
                />
                <Input
                  aria-label="Search employee payslips"
                  placeholder="Search employee, code, dept…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              {selectedRun?.status === 'draft' && (
                <Button disabled={recalculating} onClick={() => void recalculateRun()}>
                  <RefreshCw
                    size={15}
                    className={`mr-1.5 ${recalculating ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {recalculating ? 'Recalculating…' : 'Recalculate'}
                </Button>
              )}
              {payslips.length > 0 && activeMonthIso && (
                <Button
                  variant="primary"
                  disabled={downloadingZip}
                  onClick={() => void downloadRunZip()}
                >
                  <Download size={15} className="mr-1.5" aria-hidden="true" />
                  {downloadingZip ? 'Preparing ZIP…' : 'Download all (ZIP)'}
                </Button>
              )}
            </div>
          </div>

          {error && (
            <Card role="alert" className="border-danger/40 bg-danger-soft/40">
              <Text variant="body" tone="danger">
                {error}
              </Text>
            </Card>
          )}

          {loading ? (
            <TableShimmer columns={PAYSLIP_SHIMMER_COLUMNS} label="Loading monthly payslips" />
          ) : filteredPayslips.length === 0 ? (
            <EmptyState
              title={
                payslips.length === 0
                  ? 'No payslips generated for this pay run'
                  : 'No payslips match your search'
              }
              description={
                payslips.length === 0
                  ? 'Compute a pay run with active salary structures to generate monthly payslips.'
                  : 'Clear the employee search filter to view all payslips in this month.'
              }
            />
          ) : (
            <DataTable
              columns={columns}
              rows={filteredPayslips}
              rowKey={(slip) => slip.id}
            />
          )}

          <PayslipBreakdownModal
            slip={detailSlip}
            fallbackMonth={activeMonthIso}
            onClose={() => setDetailSlip(null)}
            onDownload={(s) => void downloadSlipPdf(s)}
            downloading={detailSlip !== null && downloadingId === detailSlip.id}
          />
        </>
      )}
    </div>
  )
}
