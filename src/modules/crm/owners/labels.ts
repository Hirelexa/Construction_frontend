import type { BadgeTone } from '@shared/components'
import type {
  BookingStatus,
  DocType,
  KycStatus,
  LoanStatus,
  PartyRole,
  RelationType,
  ScanStatus,
} from './api'

export const KYC_LABEL: Record<KycStatus, string> = {
  pending: 'KYC pending',
  submitted: 'KYC submitted',
  verified: 'KYC verified',
  rejected: 'KYC rejected',
}

export const KYC_TONE: Record<KycStatus, BadgeTone> = {
  pending: 'warning',
  submitted: 'info',
  verified: 'success',
  rejected: 'danger',
}

export const RELATION_LABEL: Record<RelationType, string> = {
  son_of: 'Son of',
  daughter_of: 'Daughter of',
  wife_of: 'Wife of',
  husband_of: 'Husband of',
}

export const KYC_STATUSES: readonly KycStatus[] = ['pending', 'submitted', 'verified', 'rejected']

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  booked: 'Booked',
  registered: 'Registered',
  cancelled: 'Cancelled',
}

export const BOOKING_STATUS_TONE: Record<BookingStatus, BadgeTone> = {
  booked: 'success',
  registered: 'neutral',
  cancelled: 'danger',
}

export const LOAN_LABEL: Record<LoanStatus, string> = {
  not_applied: 'No loan',
  applied: 'Applied',
  sanctioned: 'Sanctioned',
  disbursed: 'Disbursed',
}

export const LOAN_STATUSES: readonly LoanStatus[] = [
  'not_applied',
  'applied',
  'sanctioned',
  'disbursed',
]

export const ROLE_LABEL: Record<PartyRole, string> = {
  primary: 'Primary buyer',
  co_owner: 'Co-owner',
}

export const DOC_LABEL: Record<DocType, string> = {
  kyc_pan: 'PAN card',
  kyc_aadhaar_masked: 'Aadhaar (masked)',
  kyc_address_proof: 'Address proof',
  kyc_photo: 'Photo',
  kyc_passport: 'Passport',
  kyc_other: 'Other KYC',
  agreement_signed: 'Agreement (signed)',
  sale_deed: 'Sale deed',
  payment_proof: 'Payment proof',
  other: 'Other',
}

/** KYC papers belong to the customer; the signed agreement and sale deed to the booking. */
export const CUSTOMER_DOC_TYPES: readonly DocType[] = [
  'kyc_pan',
  'kyc_aadhaar_masked',
  'kyc_address_proof',
  'kyc_photo',
  'kyc_passport',
  'kyc_other',
  'payment_proof',
  'other',
]

export const BOOKING_DOC_TYPES: readonly DocType[] = [
  'agreement_signed',
  'sale_deed',
  'payment_proof',
  'other',
]

export const SCAN_LABEL: Record<ScanStatus, string> = {
  pending: 'Scanning',
  clean: 'Ready',
  infected: 'Quarantined',
}

export const bookingRef = (n: number): string => `#${n}`
