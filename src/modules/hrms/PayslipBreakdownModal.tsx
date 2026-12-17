import { Download } from 'lucide-react'
import { Badge, Button, Modal, Text } from '@shared/components'
import { fmtDayYear, inr } from '@shared/utils/format'
import {
  capitalizeStatus,
  formatEmploymentType,
  formatPayMonth,
  payslipStatusTone,
  payslipTotalDeductions,
  type Payslip,
} from './hrmsApi'

type Props = {
  slip: Payslip | null
  onClose: () => void
  onDownload?: (slip: Payslip) => void
  downloading?: boolean
  fallbackMonth?: string
}

export default function PayslipBreakdownModal({
  slip,
  onClose,
  onDownload,
  downloading = false,
  fallbackMonth,
}: Props) {
  if (!slip) return null

  const totalDeductions = payslipTotalDeductions(slip)
  const payMonth = slip.pay_month ?? fallbackMonth ?? null
  const maskedAccount = slip.bank_account_last4 ? `••••${slip.bank_account_last4}` : null
  const bankLabel =
    slip.bank_name && maskedAccount
      ? `${slip.bank_name} (${maskedAccount})`
      : (slip.bank_name ?? maskedAccount ?? '—')

  const employeeRows = [
    ['Employee', `${slip.employee_name} (${slip.employee_code})`],
    ['Designation', slip.designation ?? '—'],
    ['Department', slip.department_name ?? '—'],
    ['Employment', formatEmploymentType(slip.employment_type) ?? '—'],
    ['Joined on', slip.joined_on ? fmtDayYear(slip.joined_on) : '—'],
  ]

  const statutoryRows = [
    ['Bank account', bankLabel],
    ['IFSC', slip.bank_ifsc ?? '—'],
    ['PAN', slip.pan_last4 ? `XXXXXX${slip.pan_last4}` : '—'],
    ['UAN', slip.statutory_uan ?? '—'],
    ...(slip.pf_no ? [['PF No', slip.pf_no]] : []),
    ...(slip.esic_no ? [['ESIC No', slip.esic_no]] : []),
  ]

  return (
    <Modal
      open={slip !== null}
      onClose={onClose}
      title={`Payslip · ${formatPayMonth(payMonth)}`}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>Close</Button>
          {onDownload && (
            <Button
              variant="primary"
              disabled={downloading}
              onClick={() => onDownload(slip)}
            >
              <Download size={14} className="mr-1.5" aria-hidden="true" />
              {downloading ? 'Downloading…' : 'Download PDF'}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4 text-body">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-canvas p-3">
          <div>
            <Text variant="cardTitle">{slip.employee_name}</Text>
            <Text variant="caption" tone="muted">
              {slip.employee_code} · {formatPayMonth(payMonth)}
              {slip.paid_at ? ` · Paid on ${fmtDayYear(slip.paid_at)}` : ''}
            </Text>
          </div>
          {slip.pay_run_status && (
            <Badge tone={payslipStatusTone(slip.pay_run_status)}>
              {capitalizeStatus(slip.pay_run_status)}
            </Badge>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-control border border-line p-3">
            <Text variant="cardTitle" className="border-b border-line pb-1.5">
              Employee details
            </Text>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption">
              {employeeRows.map(([label, value]) => (
                <div key={label} className="contents">
                  <span className="text-foreground-muted">{label}</span>
                  <span className="text-right font-medium text-foreground-ink">{value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-2 rounded-control border border-line p-3">
            <Text variant="cardTitle" className="border-b border-line pb-1.5">
              Bank &amp; statutory
            </Text>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption">
              {statutoryRows.map(([label, value]) => (
                <div key={label} className="contents">
                  <span className="text-foreground-muted">{label}</span>
                  <span className="text-right font-medium text-foreground-ink">{value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 rounded-control border border-line p-3">
            <Text variant="cardTitle" className="border-b border-line pb-1.5">
              Earnings
            </Text>
            <div className="grid grid-cols-[1fr_auto] gap-y-1.5 text-caption">
              <span>Basic pay</span>
              <span className="font-medium">{inr(Number(slip.basic_pay))}</span>
              <span>Allowances</span>
              <span className="font-medium">{inr(Number(slip.allowances))}</span>
              <span>Overtime ({slip.overtime_hours} hrs)</span>
              <span className="font-medium">{inr(Number(slip.overtime_pay))}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-body font-semibold">
              <span>Gross pay</span>
              <span>{inr(Number(slip.gross_pay))}</span>
            </div>
          </div>

          <div className="space-y-2 rounded-control border border-line p-3">
            <Text variant="cardTitle" className="border-b border-line pb-1.5">
              Deductions
            </Text>
            <div className="grid grid-cols-[1fr_auto] gap-y-1.5 text-caption">
              <span>EPF contribution</span>
              <span className="font-medium">{inr(Number(slip.epf_contribution ?? 0))}</span>
              <span>Professional tax</span>
              <span className="font-medium">{inr(Number(slip.professional_tax ?? 0))}</span>
              <span>Unpaid leave LOP ({slip.unpaid_leave_days} days)</span>
              <span className="font-medium">{inr(Number(slip.lop_deduction))}</span>
              <span>Fixed / other deductions</span>
              <span className="font-medium">{inr(Number(slip.other_deductions))}</span>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-body font-semibold">
              <span>Total deductions</span>
              <span>{inr(totalDeductions)}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-control border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-body font-semibold text-foreground-ink">
          <span>Net payable</span>
          <span>{inr(Number(slip.net_pay))}</span>
        </div>
      </div>
    </Modal>
  )
}
