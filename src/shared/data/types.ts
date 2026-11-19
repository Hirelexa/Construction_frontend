export type UnitStatus = 'open' | 'not_released' | 'hold' | 'booked' | 'registered'
export type UnitType = '2 BHK' | '3 BHK'
export type Facing = 'East' | 'West' | 'North'

export type Unit = {
  id: string
  tower: 'A' | 'B' | 'C'
  floor: number
  col: number
  type: UnitType
  facing: Facing
  view: 'Garden' | 'Road'
  carpet: number
  saleable: number
  rate: number
  floorRise: number
  viewCharge: number
  status: UnitStatus
  parkingId?: string
  heldBy?: string
  holdUntil?: string
  bookingId?: string
}

export type ParkingStatus = 'allotted' | 'separate' | 'free'
export type ParkingSlot = {
  id: string
  basement: string
  bay: number
  status: ParkingStatus
  unitId?: string
}

export type ChannelKind = 'digital' | 'built-in' | 'offline'
export type ChannelState = 'Connected' | 'Built in' | 'Manual' | 'Not connected'
export type Channel = {
  id: string
  name: string
  kind: ChannelKind
  state: ChannelState
}

export type LeadStage = 'New' | 'Contacted' | 'Visit booked' | 'Visited' | 'Booked' | 'Lost'
export type MarketingLead = {
  id: string
  name: string
  phone: string
  channelId: string
  campaign: string
  arrivedAt: string
  stage: LeadStage
  duplicateOf?: string
}

export type SpendSource = 'Synced' | 'Invoice' | 'Manual'
export type SpendEntry = {
  id: string
  channelId: string
  date: string
  campaign: string
  amount: number
  source: SpendSource
  note?: string
}

export type Asset = {
  id: string
  name: string
  type: 'Brochure' | 'Floor plan' | 'Image' | 'Price list' | 'Other'
  size: string
  addedAt: string
}
export type Campaign = {
  id: string
  name: string
  audience: string
  assetId?: string
  sentAt: string
  recipients: number
}

export type BookingStatus = 'Booked' | 'Agreement signed' | 'Registered'
export type LoanStatus = 'Self-funded' | 'Applied' | 'Sanctioned' | 'Disbursing'
export type KycStatus = 'KYC complete' | 'PAN pending' | 'NRI documents due'

export type Booking = {
  id: string
  unitId: string
  ownerId: string
  bookedOn: string
  agreementValue: number
  status: BookingStatus
  leadId?: string
  agreementNo?: string
  agreementDate?: string
  registrationNo?: string
  registrationDate?: string
  stampDuty?: number
  coOwner?: string
  loanBank?: string
  loanAmount?: number
  loanStatus: LoanStatus
  corpusFund: number
  maintenanceDeposit: number
  kyc: KycStatus
  rm: string
  possession: string
  source: string
}

export type OwnerDocument = {
  id: string
  ownerId: string
  bookingId?: string
  name: string
  type: 'Agreement (signed)' | 'KYC' | 'Sanction letter' | 'Receipt' | 'Other'
  uploadedAt: string
  uploadedBy: string
  size: string
}

export type Owner = {
  id: string
  name: string
  phone: string
  email: string
  pan: string
  nri: boolean
  address: string
  ownerSince: string
  coOwner?: string
}

export type Milestone = {
  id: string
  name: string
  share: number
  complete: boolean
}

export type Invoice = {
  id: string
  number: string
  bookingId: string
  milestoneId: string
  amount: number
  raisedOn: string
  dueOn: string
}

export type PaymentMode = 'NEFT' | 'UPI' | 'Cheque' | 'RTGS' | 'Cash' | 'Card'
export type ReconState = 'Reconciled' | 'Match suggested' | 'Unmatched'
export type Payment = {
  id: string
  invoiceId: string
  date: string
  amount: number
  mode: PaymentMode
  ref: string
  recon: ReconState
}

export type ExpenseHead =
  'Construction' | 'Land & approvals' | 'Taxes paid' | 'Finance cost' | 'Brokerage' | 'Admin'
export type Expense = {
  id: string
  date: string
  head: ExpenseHead
  amount: number
  note: string
}
export type InvestmentKind = 'Equity' | 'Loan'
export type Investment = {
  id: string
  date: string
  kind: InvestmentKind
  amount: number
  note: string
}

export type BankLine = {
  id: string
  date: string
  description: string
  amount: number
  /** `matched` lines have a book entry; `review` lines are bank-only. */
  state: 'matched' | 'review'
  /** A suggested book entry awaiting confirmation (Match / Not a match). */
  proposed?: boolean
  bookTitle?: string
  bookRef?: string
  suggestion?: {
    label: string
    action: 'Create receipt' | 'Apply to invoice' | 'Record interest' | 'Record charges'
  }
}
export type BookOnlyItem = {
  id: string
  date: string
  title: string
  note: string
  amount: number
  kind: 'Uncleared deposit' | 'Unpresented cheque'
}
export type Reconciliation = {
  account: string
  statementTo: string
  uploadedAt: string
  statementBalance: number
  booksBase: number
  lines: BankLine[]
  bookOnly: BookOnlyItem[]
  closed: boolean
}

export type Dataset = {
  today: string
  units: Unit[]
  parking: ParkingSlot[]
  channels: Channel[]
  leads: MarketingLead[]
  spend: SpendEntry[]
  assets: Asset[]
  campaigns: Campaign[]
  owners: Owner[]
  bookings: Booking[]
  documents: OwnerDocument[]
  milestones: Milestone[]
  invoices: Invoice[]
  payments: Payment[]
  expenses: Expense[]
  investments: Investment[]
  recon: Reconciliation
  nextId: number
}
