import { useEffect, useState } from 'react'
import { ArrowLeft, Download, Search } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errorMessage } from '@shared/api/client'
import { useCan } from '@shared/auth/useCan'
import {
  Button,
  Card,
  DataTable,
  EmptyState,
  FilePreviewDialog,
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
  fetchPayrollPayslipPdf,
  formatPayMonth,
  listPayRuns,
  listPayslips,
  payslipPdfFilename,
  payslipTotalDeductions,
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
  const [settledId, setSettledId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [detailSlip, setDetailSlip] = useState<Payslip | null>(null)
  const [previewSlip, setPreviewSlip] = useState<Payslip | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadingZip, setDownloadingZip] = useState(false)

  const loading = Boolean(canManagePayroll && payRunId) && settledId !== payRunId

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
        if (!cancelled) setSettledId(payRunId)
      })
    return () => {
      cancelled = true
    }
  }, [canManagePayroll, payRunId])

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
      await downloadPayrollPayslipPdf(slip.pay_run_id, slip, activeMonthIso || undefined)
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
      await downloadPayRunPayslipsZip(payRunId, activeMonthIso)
    } catch (err) {
      toast(errorMessage(err))
    } finally {
      setDownloadingZip(false)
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
          <div className="font-medium text-foreground-ink">Basic {inr(Number(slip.basic_pay))}</div>
          <div className="text-foreground-muted">Allowances {inr(Number(slip.allowances))}</div>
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
      width: 140,
      render: (slip) => (
        <div className="space-y-0.5 text-caption">
          <div className="font-medium text-foreground-ink">{inr(payslipTotalDeductions(slip))}</div>
          <div className="text-foreground-muted">
            LOP {slip.unpaid_leave_days}d ({inr(Number(slip.lop_deduction))}) + Fixed{' '}
            {inr(Number(slip.other_deductions))}
          </div>
        </div>
      ),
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
                  setPreviewSlip(slip)
                }}
              >
                Preview PDF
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
              { label: 'Employees', value: String(payslips.length) },
              { label: 'Gross pay', value: inr(totalGross) },
              { label: 'Deductions', value: inr(totalDeductions) },
              { label: 'Net payable', value: inr(totalNet) },
            ]}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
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
            <DataTable columns={columns} rows={filteredPayslips} rowKey={(slip) => slip.id} />
          )}

          <PayslipBreakdownModal
            slip={detailSlip}
            fallbackMonth={activeMonthIso}
            onClose={() => setDetailSlip(null)}
            onDownload={(s) => void downloadSlipPdf(s)}
            onPreview={setPreviewSlip}
            downloading={detailSlip !== null && downloadingId === detailSlip.id}
          />
          {previewSlip && (
            <FilePreviewDialog
              wide
              title={payslipPdfFilename(previewSlip, activeMonthIso || undefined)}
              subtitle={`${previewSlip.employee_name} (${previewSlip.employee_code}) · ${formatPayMonth(previewSlip.pay_month ?? activeMonthIso)}`}
              cacheKey={`payslip:${previewSlip.pay_run_id}:${previewSlip.id}`}
              load={() => fetchPayrollPayslipPdf(previewSlip.pay_run_id, previewSlip.id)}
              onClose={() => setPreviewSlip(null)}
            />
          )}
        </>
      )}
    </div>
  )
}
