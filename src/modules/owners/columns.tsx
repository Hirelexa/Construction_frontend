import type { ReactNode } from 'react'
import { Badge, type BadgeTone } from '@shared/components'
import type { BookingView } from '@shared/data/selectors'
import type { BookingStatus } from '@shared/data/types'
import { fmtDayYear, inr } from '@shared/utils/format'

export type BookingColumn = {
  id: string
  label: string
  group: 'base' | 'extended'
  align?: 'right'
  render: (b: BookingView) => ReactNode
  /** Plain value for CSV export. */
  csv: (b: BookingView) => string | number
}

export const STATUS_TONE: Record<BookingStatus, BadgeTone> = {
  Booked: 'success',
  'Agreement signed': 'success',
  Registered: 'neutral',
}

const dash = (v?: string | number) => (v === undefined || v === '' ? '—' : String(v))
const date = (v?: string) => (v ? fmtDayYear(v) : '—')

/** Base columns (every role) followed by the permission-controlled extended fields. */
export const BOOKING_COLUMNS: readonly BookingColumn[] = [
  {
    id: 'booking',
    label: 'Booking',
    group: 'base',
    render: (b) => <strong>{b.id}</strong>,
    csv: (b) => b.id,
  },
  {
    id: 'owner',
    label: 'Owner · Unit',
    group: 'base',
    render: (b) => (
      <span>
        <span className="block text-subheading">{b.owner?.name}</span>
        <span className="block text-caption text-foreground-muted">
          {b.unitId} · {b.unit?.type}
        </span>
      </span>
    ),
    csv: (b) => `${b.owner?.name ?? ''} · ${b.unitId}`,
  },
  {
    id: 'bookedOn',
    label: 'Booked on',
    group: 'base',
    render: (b) => date(b.bookedOn),
    csv: (b) => b.bookedOn,
  },
  {
    id: 'value',
    label: 'Agreement value',
    group: 'base',
    align: 'right',
    render: (b) => inr(b.agreementValue),
    csv: (b) => b.agreementValue,
  },
  {
    id: 'received',
    label: 'Received',
    group: 'base',
    align: 'right',
    render: (b) => inr(b.received),
    csv: (b) => b.received,
  },
  {
    id: 'balance',
    label: 'Balance',
    group: 'base',
    align: 'right',
    render: (b) => inr(b.balance),
    csv: (b) => b.balance,
  },
  {
    id: 'status',
    label: 'Status',
    group: 'base',
    render: (b) => <Badge tone={STATUS_TONE[b.status]}>{b.status}</Badge>,
    csv: (b) => b.status,
  },
  {
    id: 'agreementNo',
    label: 'Agreement no.',
    group: 'extended',
    render: (b) => dash(b.agreementNo ?? 'Pending'),
    csv: (b) => b.agreementNo ?? '',
  },
  {
    id: 'agreementDate',
    label: 'Agreement date',
    group: 'extended',
    render: (b) => date(b.agreementDate),
    csv: (b) => b.agreementDate ?? '',
  },
  {
    id: 'registrationNo',
    label: 'Registration no.',
    group: 'extended',
    render: (b) => dash(b.registrationNo),
    csv: (b) => b.registrationNo ?? '',
  },
  {
    id: 'stampDuty',
    label: 'Stamp duty',
    group: 'extended',
    align: 'right',
    render: (b) => (b.stampDuty ? inr(b.stampDuty) : '—'),
    csv: (b) => b.stampDuty ?? '',
  },
  {
    id: 'registrationDate',
    label: 'Registration date',
    group: 'extended',
    render: (b) => date(b.registrationDate),
    csv: (b) => b.registrationDate ?? '',
  },
  {
    id: 'coOwner',
    label: 'Co-owner',
    group: 'extended',
    render: (b) => dash(b.coOwner),
    csv: (b) => b.coOwner ?? '',
  },
  {
    id: 'loanBank',
    label: 'Home loan bank',
    group: 'extended',
    render: (b) => dash(b.loanBank),
    csv: (b) => b.loanBank ?? '',
  },
  {
    id: 'loanAmount',
    label: 'Loan sanctioned',
    group: 'extended',
    align: 'right',
    render: (b) => (b.loanAmount ? inr(b.loanAmount) : '—'),
    csv: (b) => b.loanAmount ?? '',
  },
  {
    id: 'loanStatus',
    label: 'Loan status',
    group: 'extended',
    render: (b) => b.loanStatus,
    csv: (b) => b.loanStatus,
  },
  {
    id: 'corpus',
    label: 'Corpus fund',
    group: 'extended',
    align: 'right',
    render: (b) => inr(b.corpusFund),
    csv: (b) => b.corpusFund,
  },
  {
    id: 'maintenance',
    label: 'Maintenance deposit',
    group: 'extended',
    align: 'right',
    render: (b) => inr(b.maintenanceDeposit),
    csv: (b) => b.maintenanceDeposit,
  },
  {
    id: 'kyc',
    label: 'KYC status',
    group: 'extended',
    render: (b) => <Badge tone={b.kyc === 'KYC complete' ? 'success' : 'warning'}>{b.kyc}</Badge>,
    csv: (b) => b.kyc,
  },
  {
    id: 'parking',
    label: 'Parking slot',
    group: 'extended',
    render: (b) => dash(b.parking),
    csv: (b) => b.parking ?? '',
  },
  {
    id: 'rm',
    label: 'Relationship manager',
    group: 'extended',
    render: (b) => b.rm,
    csv: (b) => b.rm,
  },
  {
    id: 'possession',
    label: 'Possession',
    group: 'extended',
    render: (b) => b.possession,
    csv: (b) => b.possession,
  },
  {
    id: 'source',
    label: 'Lead source',
    group: 'extended',
    render: (b) => b.source,
    csv: (b) => b.source,
  },
]
