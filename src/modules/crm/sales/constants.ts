import type { BadgeTone } from '@shared/components'
import { IMPORT_SOURCE } from './importSource'
import type {
  BookingStatus,
  DocumentType,
  Label,
  LeadStatus,
  OpportunityStage,
  QualificationStatus,
  Rating,
} from './types'

export const TODAY = '2026-11-05T10:00:00'
export const CURRENT_USER_ID = 'u2'

export const LEAD_STATUSES: LeadStatus[] = [
  'Not Contacted',
  'Active',
  'Interested',
  'Requested Callback',
  'Junk/Invalid',
  'Lost',
  'Converted to Opportunity',
]
export const QUALIFICATIONS: QualificationStatus[] = [
  'Qualification Pending',
  'Qualified',
  'Unqualified',
]
export const RATINGS: Rating[] = ['Cold', 'Warm', 'Hot', 'Hold', 'Booked']
/** The ratings a person can give. A booking makes a lead Booked, and only cancelling it ends that. */
export const ratingChoices = (current?: string): Rating[] =>
  current === 'Booked' ? ['Booked'] : RATINGS.filter((r) => r !== 'Booked')
export const LABELS: Label[] = [
  'Booked',
  'Prospect/Qualified',
  'Contacted',
  'Site Visit Scheduled',
  'Opportunity/ SV done',
  'Unqualified',
  'Lost',
  'Cold',
  'Warm',
  'Hot',
]
export const SOURCES = ['Digital', 'Offline Channels', 'Manual', 'Referrals', IMPORT_SOURCE]
export const SUB_SOURCES: Record<string, string[]> = {
  Digital: ['Website', 'Magic Bricks', 'Instagram'],
  'Offline Channels': ['Walk-in', 'Hoarding'],
  Manual: ['External Source', 'Opportunity'],
  Referrals: ['Channel Partner', 'Customer Referral'],
  [IMPORT_SOURCE]: ['CSV Import'],
}
export const STAGES: OpportunityStage[] = [
  'New',
  'Follow Up',
  'Site Visit',
  'Negotiation',
  'Booking',
]
export const OPP_STATUSES = ['Open', 'Booked', 'Lost']
export const CONFIGURATIONS = ['2 BHK', '3 BHK']
export const BUDGETS = ['₹ 40 L', '₹ 45 L', '₹ 60 L']
export const LOST_REASONS = [
  'Channel partner/Agent',
  'General Enquiry / Casual Enquiry',
  'Budget mismatch',
  'Not interested',
]
export const BOOKING_STATUSES: BookingStatus[] = [
  'Approval Pending',
  'Booking Approved',
  'Booking Rejected',
  'Form Pending',
  'Form Completed',
  'Change Requested',
  'Booking Cancelled',
]
export const DOCUMENT_TYPES: DocumentType[] = [
  'Brochures',
  'Cost sheets',
  'Application form',
  'Project plans',
  'Floor plans',
  'Unit plans',
  'Municipal agreements',
  'Construction agreements',
  'RERA documents',
  'Others',
]
export const ACTIVITY_TYPES = [
  'Calls Logged',
  'Whatsapp Activity',
  'Status Changes',
  'Site Visits',
  'Profile Updates',
  'Opportunities Created',
  'Re-engaged',
  'Notes',
  'Tasks Activity',
] as const
export const DRIP_CAMPAIGNS = ['Welcome series', 'Site visit nudge', 'Festive offer']

/** Feature flag: lead insights are not enabled for this account (reference screenshot #42). */
export const INSIGHTS_ENABLED = false

export const statusTone = (s: LeadStatus): BadgeTone =>
  ({
    'Not Contacted': 'warning',
    Active: 'info',
    Interested: 'info',
    'Requested Callback': 'info',
    'Converted to Opportunity': 'success',
    Lost: 'danger',
    'Junk/Invalid': 'danger',
  })[s] as BadgeTone

export const ratingTone = (r: string): BadgeTone =>
  (
    ({
      Cold: 'info',
      Warm: 'warning',
      Hot: 'danger',
      Hold: 'neutral',
      Booked: 'success',
    }) as Record<string, BadgeTone>
  )[r] ?? 'outline'

export const bookingTone = (s: BookingStatus): BadgeTone =>
  s === 'Booking Approved'
    ? 'success'
    : s === 'Booking Cancelled' || s === 'Booking Rejected'
      ? 'danger'
      : 'warning'

export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const MAX_FILES = 7
export const ACCEPTED_EXT = [
  'docx',
  'doc',
  'pdf',
  'jpeg',
  'png',
  'jpg',
  'gif',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
]
