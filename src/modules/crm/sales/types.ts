import type { ScoreBand } from '@shared/api/scoring'
import type { PropertyType, PurchaseTimeline } from '@shared/utils/leadPreferences'

export type LeadStatus =
  | 'Not Contacted'
  | 'Active'
  | 'Interested'
  | 'Requested Callback'
  | 'Junk/Invalid'
  | 'Lost'
  | 'Converted to Opportunity'
export type QualificationStatus = 'Qualification Pending' | 'Qualified' | 'Unqualified'
export type Rating = 'Cold' | 'Warm' | 'Hot' | 'Hold' | 'Booked'
export type Label =
  | 'Booked'
  | 'Prospect/Qualified'
  | 'Contacted'
  | 'Site Visit Scheduled'
  | 'Opportunity/ SV done'
  | 'Unqualified'
  | 'Lost'
  | 'Cold'
  | 'Warm'
  | 'Hot'

export type User = { id: string; name: string; initials: string; role: string }

export type AdInfo = {
  adId: string
  adName: string
  adSetId: string
  adSetName: string
  adCampaignId: string
  adCampaignName: string
  adFormId: string
  adFormName: string
  adClickId: string
  adDevice: string
  adMedium: string
  adKeyword: string
  adPlacement: string
}

export type Profile = {
  dob?: string
  relation?: string
  gender?: 'Male' | 'Female'
  address?: string
  socialMedia?: string
  professional?: string
  educational?: string
}

export type Lead = {
  id: string
  leadId: string
  firstName: string
  lastName: string
  email: string
  countryCode: string
  mobile: string
  secondaryNumbers: string[]
  source: string
  subSource: string
  sourceKind?: 'digital' | 'offline' | 'built_in'
  /** The channel partner who brought the lead, if one did (by the partner's id and name). */
  partnerId?: string
  partnerName?: string
  campaign: string
  sourceUpdatedAt: string
  leadOwnerId?: string
  status: LeadStatus
  lostReason?: string
  qualificationStatus: QualificationStatus
  labels: Label[]
  rating?: Rating
  isFavourite: boolean
  createdById?: string
  createdAt: string
  assignedAt?: string
  description: string
  referralName?: string
  cpAccompaniedCustomer?: string
  ad: Partial<AdInfo>
  activityAt: string
  nextFollowUpAt?: string
  siteVisitCompletedCount: number
  age?: number
  annualIncome?: string
  /** What the buyer can spend on a home, in rupees. */
  budget?: number
  /** What they are looking for (1 BHK … Commercial), each once, in the usual order. */
  propertyTypes?: PropertyType[]
  /** When they mean to buy. */
  purchaseTimeline?: PurchaseTimeline
  /** The city they live in. */
  city?: string
  /** A non-resident Indian. */
  nri?: boolean
  company?: string
  designation?: string
  profile: Profile
  reEngagedCount: number
  ivrMissed: boolean
  emailReplied: boolean
  latestNote?: string
  latestNoteAt?: string
  latestWhatsappStatus?: string
  latestEmailStatus?: string
  latestCallOutcome?: string
  latestCallDisposition?: string
  duplicateCount: number
  /** How many notes the server holds for the lead; the notes themselves load when it is opened. */
  notesTotal?: number
  /** 0–100, worked out by the server from the project's scoring; the demo data has none. */
  score?: number
  scoreBand?: ScoreBand
}

export type OpportunityStage = 'New' | 'Follow Up' | 'Site Visit' | 'Negotiation' | 'Booking'
export type OpportunityStatus = 'Open' | 'Booked' | 'Lost'

export type Opportunity = {
  id: string
  opportunityId: string
  leadId: string
  ownerId: string
  stage: OpportunityStage
  status: OpportunityStatus
  lostReason?: string
  preferredBudget: string
  configuration: string
  preferredLocation?: string
  remarks: string
  createdById: string
  createdAt: string
  assignedAt: string
  isFavourite: boolean
  reEngaged: boolean
  labels: Label[]
  rating?: Rating
  referralName?: string
  activityAt: string
  nextFollowUpAt?: string
}

export type ActivityType =
  | 'Calls Logged'
  | 'Whatsapp Activity'
  | 'Status Changes'
  | 'Site Visits'
  | 'Profile Updates'
  | 'Opportunities Created'
  | 'Re-engaged'
  | 'Notes'
  | 'Tasks Activity'

export type Activity = {
  id: string
  entityId: string
  type: ActivityType
  actor: string // user id or 'System'
  createdAt: string
  title: string
  body?: string
  chips?: string[]
}

export type CallChannel = 'Logs' | 'IVR Recording' | 'Auris Dialer Calls' | 'Auris Connect'
export type CallLog = {
  id: string
  entityId: string
  summary: string
  changeStatusTo?: LeadStatus
  rating?: Rating
  date: string
  startTime: string
  endTime?: string
  durationSec: number
  loggedById: string
  /** Who logged it, by name, when the server (not a local user id) told us. */
  loggedBy?: string
  loggedAt: string
  channel: CallChannel
}
export type Task = {
  id: string
  entityId: string
  title: string
  dueAt: string
  completedAt?: string
  remarks?: string
  createdById: string
  createdBy?: string
}
export type Note = {
  id: string
  entityId: string
  text: string
  createdById: string
  /** The author's name, when the server told us (not a local user id). */
  createdBy?: string
  createdAt: string
}
export type SiteVisitStatus = 'Completed' | 'Scheduled' | 'Overdue' | 'No show' | 'Cancelled'
export type SiteVisit = {
  id: string
  entityId: string
  scheduledAt: string
  status: SiteVisitStatus
  assignedToId: string
  notes?: string
  /** The server's version of the visit; needed to change it. */
  version?: number
}
export type Email = { id: string; entityId: string; subject: string; body: string; sentAt: string }
export type CostSheet = {
  id: string
  entityId: string
  unit: string
  baseRate: number
  area: number
  charges: number
  discount: number
  createdAt: string
  sheetNumber?: string
  total?: number
}
export type LeadDocument = {
  id: string
  entityId: string
  fileName: string
  uploadedById: string
  uploadedAt: string
  uploadedBy?: string
  sizeBytes?: number
}

export type BookingStatus =
  | 'Approval Pending'
  | 'Booking Approved'
  | 'Booking Rejected'
  | 'Booking Cancelled'
  | 'Form Pending'
  | 'Form Completed'
  | 'Change Requested'
export type Booking = {
  id: string
  unitNumber: string
  tower: string
  floorNo: string
  ownerName: string
  tsc: number
  amountPaid: number
  salesPersonId?: string
  salesUserId?: string
  bookingId: string
  bookingDate: string
  status: BookingStatus
  initiatedById: string
  configuration: string
  areaSqft: number
  leadId?: string
  form: {
    type: string
    fullName: string
    dob: string
    email: string
    mobile: string
    facing: string
    corpusFund: number
    maintenanceDeposit: number
    declarationDate: string
    place: string
    jointPurchasers: { fullName: string; relation: string; email: string; mobile: string }[]
    bank: {
      bankName: string
      loanAmount: number
      accountNo: string
      ifsc: string
      sanctionLetter: string
    }
    costItems: [string, number][]
    payments: {
      date: string
      mode: string
      reference: string
      amount: number
      attachment: string
    }[]
  }
}

export type DocumentType =
  | 'Brochures'
  | 'Cost sheets'
  | 'Application form'
  | 'Project plans'
  | 'Floor plans'
  | 'Unit plans'
  | 'Municipal agreements'
  | 'Construction agreements'
  | 'RERA documents'
  | 'Others'
export type ProjectDocument = {
  id: string
  type: DocumentType
  fileName: string
  sizeBytes: number
  visibility: string[]
  uploadedById: string
  uploadedAt: string
}

export type FilterValue = { condition: 'Is' | 'Is not'; values: string[] }
export type FilterState = Record<string, FilterValue>
export type CustomTab = {
  id: string
  entity: 'lead' | 'opportunity'
  label: string
  filters: FilterState
}
