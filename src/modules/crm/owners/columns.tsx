import type { ReactNode } from 'react'
import { Badge } from '@shared/components'
import { fmtDayYear, inr, towerLabel } from '@shared/utils/format'
import { money, type BookingRow } from './api'
import ParkingCell from './ParkingCell'
import {
  BOOKING_STATUS_LABEL,
  BOOKING_STATUS_TONE,
  bookingRef,
  KYC_LABEL,
  KYC_TONE,
  LOAN_LABEL,
} from './labels'

export type BookingColumn = {
  id: string
  label: string
  /** `extended` columns exist only for people with `owners:view_extended`. */
  group: 'base' | 'extended'
  align?: 'right'
  render: (b: BookingRow) => ReactNode
}

const dash = (v: string | null | undefined) => (v ? v : '—')
const date = (v: string | null | undefined) => (v ? fmtDayYear(v) : '—')
const rupees = (v: string | null | undefined) => {
  const n = money(v)
  return n === null ? '—' : inr(n)
}

/** Base columns (every role) followed by the permission-controlled extended fields. */
export const BOOKING_COLUMNS: readonly BookingColumn[] = [
  {
    id: 'booking',
    label: 'Booking',
    group: 'base',
    render: (b) => <strong>{bookingRef(b.booking_number)}</strong>,
  },
  {
    id: 'buyer',
    label: 'Buyer · Unit',
    group: 'base',
    render: (b) => (
      <span>
        <span className="block text-subheading">{b.buyer_name}</span>
        <span className="block text-caption text-foreground-muted">
          {b.unit.number} · {b.unit.unit_type} · {towerLabel(b.unit.tower)}
        </span>
      </span>
    ),
  },
  {
    id: 'coOwners',
    label: 'Co-owners',
    group: 'base',
    render: (b) => (b.co_owners.length ? b.co_owners.join(', ') : '—'),
  },
  { id: 'bookedOn', label: 'Booked on', group: 'base', render: (b) => date(b.booked_on) },
  {
    id: 'value',
    label: 'Agreement value',
    group: 'base',
    align: 'right',
    render: (b) => rupees(b.agreement_value),
  },
  {
    id: 'amountPaid',
    label: 'Amount paid',
    group: 'base',
    align: 'right',
    render: (b) => rupees(b.amount_paid),
  },
  {
    id: 'salesPerson',
    label: 'Sales person',
    group: 'base',
    render: (b) => dash(b.sales_person),
  },
  {
    id: 'kyc',
    label: 'KYC',
    group: 'base',
    render: (b) => <Badge tone={KYC_TONE[b.kyc_status]}>{KYC_LABEL[b.kyc_status]}</Badge>,
  },
  {
    id: 'status',
    label: 'Status',
    group: 'base',
    render: (b) => (
      <span className="flex flex-wrap gap-1">
        <Badge tone={BOOKING_STATUS_TONE[b.status]}>{BOOKING_STATUS_LABEL[b.status]}</Badge>
        {b.aos_overdue && <Badge tone="danger">AOS overdue</Badge>}
      </span>
    ),
  },
  {
    id: 'registeredOn',
    label: 'Registered on',
    group: 'base',
    render: (b) => date(b.registered_on),
  },
  {
    id: 'agreementNo',
    label: 'Agreement no.',
    group: 'extended',
    render: (b) => dash(b.agreement_no),
  },
  {
    id: 'agreementDate',
    label: 'Agreement date',
    group: 'extended',
    render: (b) => date(b.agreement_date),
  },
  {
    id: 'registrationNo',
    label: 'Registration no.',
    group: 'extended',
    render: (b) => dash(b.registration_no),
  },
  {
    id: 'stampDuty',
    label: 'Stamp duty',
    group: 'extended',
    align: 'right',
    render: (b) => rupees(b.stamp_duty),
  },
  {
    id: 'loanStatus',
    label: 'Loan status',
    group: 'extended',
    render: (b) => (b.loan_status ? LOAN_LABEL[b.loan_status] : '—'),
  },
  { id: 'loanBank', label: 'Home loan bank', group: 'extended', render: (b) => dash(b.loan_bank) },
  {
    id: 'loanAmount',
    label: 'Loan sanctioned',
    group: 'extended',
    align: 'right',
    render: (b) => rupees(b.loan_sanctioned_amount),
  },
  {
    id: 'corpus',
    label: 'Corpus fund',
    group: 'extended',
    align: 'right',
    render: (b) => rupees(b.corpus_fund),
  },
  {
    id: 'maintenance',
    label: 'Maintenance deposit',
    group: 'extended',
    align: 'right',
    render: (b) => rupees(b.maintenance_deposit),
  },
  {
    id: 'caution',
    label: 'Caution deposit',
    group: 'extended',
    align: 'right',
    render: (b) => rupees(b.caution_deposit),
  },
  {
    id: 'parking',
    label: 'Parking',
    group: 'extended',
    render: (b) => <ParkingCell b={b} />,
  },
  {
    id: 'rm',
    label: 'Relationship manager',
    group: 'extended',
    render: (b) => dash(b.relationship_manager),
  },
  {
    id: 'possession',
    label: 'Possession (est.)',
    group: 'extended',
    render: (b) => date(b.possession_date),
  },
  { id: 'leadSource', label: 'Lead source', group: 'extended', render: (b) => dash(b.lead_source) },
]
