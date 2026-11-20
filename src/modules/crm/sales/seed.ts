import { CURRENT_USER_ID, LOST_REASONS, SOURCES, SUB_SOURCES, BUDGETS } from './constants'
import { initialsOf } from './format'
import type {
  Activity,
  Booking,
  CallLog,
  Lead,
  LeadStatus,
  Note,
  Opportunity,
  OpportunityStatus,
  ProjectDocument,
  Rating,
  User,
} from './types'
import type { CostSheet, Email, LeadDocument, SiteVisit, Task } from './types'

export type Db = {
  users: User[]
  leads: Lead[]
  opportunities: Opportunity[]
  activities: Activity[]
  calls: CallLog[]
  tasks: Task[]
  notes: Note[]
  siteVisits: SiteVisit[]
  emails: Email[]
  costSheets: CostSheet[]
  leadDocuments: LeadDocument[]
  bookings: Booking[]
  documents: ProjectDocument[]
  nextId: number
}

export const LEAD_COUNT = 3328
const QUOTAS: Record<LeadStatus, number> = {
  'Not Contacted': 3,
  Active: 7,
  Interested: 0,
  'Requested Callback': 0,
  'Junk/Invalid': 134,
  Lost: 2874,
  'Converted to Opportunity': 310,
}

const users: User[] = [
  ['u1', 'Nithish Reddy', 'Sales'],
  ['u2', 'Praveena Kodali', 'Project Admin'],
  ['u3', 'Raghuram Karnati', 'Executive'],
  ['u4', 'Kavitha M', 'Executive'],
  ['u5', 'Akhila B', 'Executive'],
].map(([id, name, role]) => ({ id, name, initials: initialsOf(name), role }))

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Named = {
  name: string
  status: LeadStatus
  source?: string
  sub?: string
  owner?: string
  email?: string
  mobile?: string
  created?: string
  rating?: Rating
  dup?: number
  lostReason?: string
  by?: string
}

const NAMED: Named[] = [
  {
    name: 'Kushal',
    status: 'Not Contacted',
    source: 'Digital',
    sub: 'Website',
    email: 'kushalkumar1995@gmail.com',
    mobile: '8978403332',
    created: '2026-10-31T01:07:00',
  },
  {
    name: 'Vijaykumar',
    status: 'Active',
    source: 'Digital',
    sub: 'Website',
    owner: 'u4',
    mobile: '8008022703',
    created: '2026-09-09T11:20:00',
    rating: 'Warm',
  },
  { name: 'Sridhar B', status: 'Active', owner: 'u4' },
  { name: 'Vr Raghuram', status: 'Active', owner: 'u3' },
  {
    name: 'Sandip Mondal',
    status: 'Lost',
    source: 'Digital',
    sub: 'Magic Bricks',
    owner: 'u2',
    by: 'u1',
    created: '2024-01-09T10:00:00',
    dup: 2,
    lostReason: 'General Enquiry / Casual Enquiry',
  },
  { name: 'Sundeep Dowlagar', status: 'Converted to Opportunity', owner: 'u4' },
  { name: 'Sandeep M', status: 'Active', owner: 'u4' },
  { name: 'Allenki Srinivasulu', status: 'Lost', lostReason: 'Channel partner/Agent' },
  { name: 'Pradeep Kumar', status: 'Junk/Invalid' },
  { name: 'Hannah Melotto', status: 'Lost', dup: 1 },
  { name: 'Santhosg', status: 'Not Contacted' },
  { name: 'Umar Shareef', status: 'Active' },
  { name: 'Nss Varaprasad', status: 'Active' },
  { name: 'Swamy Yadav C', status: 'Active', dup: 3 },
  { name: 'Ravi K', status: 'Lost' },
  { name: 'Sahith', status: 'Lost' },
  { name: 'Vishwanth', status: 'Lost', rating: 'Warm' },
  { name: 'Praveen', status: 'Lost' },
  { name: 'Mansi Dwivedi', status: 'Lost' },
]

const FIRST = [
  'Arjun',
  'Priya',
  'Rahul',
  'Sneha',
  'Vikram',
  'Anita',
  'Suresh',
  'Divya',
  'Karthik',
  'Meena',
  'Ajay',
  'Lakshmi',
  'Naveen',
  'Pooja',
  'Ramesh',
]
const LAST = ['Reddy', 'Sharma', 'Rao', 'Naidu', 'Gupta', 'Kumar', 'Singh', 'Patel', 'Iyer', 'Das']
const CALL_NOTES = [
  'Disconnected.',
  'Call not connected.',
  'Out of network.',
  'Visited',
  'Not answering.',
]

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19)

export function createSeed(): Db {
  const rand = rng(42)
  const pick = <T>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
  const base = new Date('2026-10-31T01:07:00').getTime()

  // remaining status quotas after named leads
  const left = { ...QUOTAS }
  NAMED.forEach((n) => (left[n.status] -= 1))
  const pool: LeadStatus[] = []
  ;(Object.keys(left) as LeadStatus[]).forEach((s) => {
    for (let i = 0; i < left[s]; i++) pool.push(s)
  })
  // deterministic shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }

  const leads: Lead[] = []
  for (let i = 0; i < LEAD_COUNT; i++) {
    const named = NAMED[i]
    const status = named ? named.status : pool[i - NAMED.length]
    const full = named ? named.name : `${pick(FIRST)} ${pick(LAST)}`
    const [firstName, ...rest] = full.split(' ')
    const source = named?.source ?? pick(SOURCES)
    const sub = named?.sub ?? pick(SUB_SOURCES[source])
    const created = named?.created ?? iso(base - (i + 1) * 3600_000 * 6)
    const converted = status === 'Converted to Opportunity'
    const owner =
      named?.owner ??
      (status === 'Not Contacted' ? undefined : users[Math.floor(rand() * users.length)].id)
    leads.push({
      id: `l${i + 1}`,
      leadId: named && i === 0 ? 'P01L3465' : `P01L${String(3465 - i).padStart(4, '0')}`,
      firstName,
      lastName: rest.join(' '),
      email: named?.email ?? `${firstName.toLowerCase()}${i}@example.com`,
      countryCode: '+91',
      mobile: named?.mobile ?? String(9000000000 + Math.floor(rand() * 999999999)),
      secondaryNumbers: [],
      source,
      subSource: sub,
      campaign: 'Cedar',
      sourceUpdatedAt: created,
      leadOwnerId: owner,
      status,
      lostReason: status === 'Lost' ? (named?.lostReason ?? pick(LOST_REASONS)) : undefined,
      qualificationStatus: converted ? 'Qualified' : 'Qualification Pending',
      labels: named?.rating === 'Warm' ? ['Warm'] : [],
      rating: named?.rating,
      isFavourite: false,
      createdById: named?.by ?? (source === 'Manual' ? pick(users).id : undefined),
      createdAt: created,
      assignedAt: owner ? created : undefined,
      description: '',
      ad:
        source === 'Digital'
          ? {
              adId: `AD${1000 + (i % 40)}`,
              adName: 'Cedar launch',
              adMedium: 'cpc',
              adDevice: 'Mobile',
            }
          : {},
      activityAt: created,
      nextFollowUpAt: status === 'Active' ? iso(base + (i % 5) * 86400000) : undefined,
      siteVisitCompletedCount: converted ? 1 : 0,
      profile: {},
      reEngagedCount: (i * 7919) % LEAD_COUNT < 285 ? 1 : 0,
      ivrMissed: false,
      emailReplied: false,
      duplicateCount: named?.dup ?? 0,
    })
  }
  leads[0].description = 'Lead from website contact form'
  const sandip = leads[4]
  sandip.leadId = 'P01L0285'

  // opportunities: 310 converted leads + 11 second opportunities = 321
  const converted = leads.filter((l) => l.status === 'Converted to Opportunity')
  const statusPool: OpportunityStatus[] = [
    ...Array<OpportunityStatus>(30).fill('Open'),
    ...Array<OpportunityStatus>(13).fill('Won'),
    ...Array<OpportunityStatus>(278).fill('Lost'),
  ]
  const OPP_COUNT = 321
  const opportunities: Opportunity[] = []
  for (let i = 0; i < OPP_COUNT; i++) {
    const lead = converted[i < converted.length ? i : i - converted.length]
    // newest first: the first opportunity is P01O0321 (Sundeep Dowlagar)
    const status = i === 0 ? 'Open' : statusPool[1 + (((i - 1) * 53) % (OPP_COUNT - 1))]
    const created = iso(base - i * 3600_000 * 20)
    opportunities.push({
      id: `o${i + 1}`,
      opportunityId: `P01O${String(OPP_COUNT - i).padStart(4, '0')}`,
      leadId: lead.id,
      ownerId: i === 0 ? 'u5' : users[i % users.length].id,
      stage: 'Follow Up',
      status,
      lostReason: status === 'Lost' ? 'General Enquiry / Casual Enquiry' : undefined,
      preferredBudget: BUDGETS[i % 2],
      configuration: i % 9 === 0 ? '3 BHK' : '2 BHK',
      remarks: '',
      createdById: 'u4',
      createdAt: created,
      assignedAt: created,
      isFavourite: (i * 37) % OPP_COUNT < 7,
      reEngaged: (i * 37 + 5) % OPP_COUNT < 19,
      labels: [],
      rating: 'Warm',
      referralName: i % 8 === 0 ? 'Ravindra Kumar (CP)' : undefined,
      activityAt: created,
      nextFollowUpAt: status === 'Open' ? iso(base + 86400000 * ((i % 6) + 1)) : undefined,
    })
  }

  // system "lead created" activities
  let n = 1
  const activities: Activity[] = leads.map((l) => ({
    id: `a${n++}`,
    entityId: l.id,
    type: 'Profile Updates',
    actor: 'System',
    createdAt: l.createdAt,
    title: `System added the lead ${l.firstName}`,
    body: l.description ? `Description: ${l.description}` : undefined,
  }))

  // call logs & notes for a few leads
  const calls: CallLog[] = []
  const notes: Note[] = []
  leads.forEach((l, i) => {
    if (l.status === 'Active' || i % 40 === 0) {
      const when = iso(base - i * 3600_000)
      calls.push({
        id: `c${calls.length + 1}`,
        entityId: l.id,
        summary: CALL_NOTES[i % CALL_NOTES.length],
        date: when.slice(0, 10),
        startTime: when.slice(11, 16),
        durationSec: 0,
        loggedById: 'u4',
        loggedAt: when,
        channel: 'Logs',
      })
      activities.push({
        id: `a${n++}`,
        entityId: l.id,
        type: 'Calls Logged',
        actor: 'u4',
        createdAt: when,
        title: 'Conversation logged by Kavitha M',
        body: CALL_NOTES[i % CALL_NOTES.length],
      })
      l.activityAt = when
    }
  })
  notes.push({
    id: 'n1',
    entityId: sandip.id,
    text: 'Not Responding',
    createdById: 'u2',
    createdAt: '2025-04-17T12:00:00',
  })
  activities.push({
    id: `a${n++}`,
    entityId: sandip.id,
    type: 'Notes',
    actor: 'u2',
    createdAt: '2025-04-17T12:00:00',
    title: 'Note added by Praveena Kodali',
    body: 'Not Responding',
  })

  const sundeep = leads[5]
  calls.push({
    id: `c${calls.length + 1}`,
    entityId: sundeep.id,
    summary: 'Visited',
    date: '2026-10-30',
    startTime: '14:17',
    durationSec: 0,
    loggedById: 'u4',
    loggedAt: '2026-10-30T14:17:00',
    channel: 'Logs',
  })

  const bookings: Booking[] = [
    {
      id: 'b1',
      unitNumber: '101',
      tower: 'Cedar',
      floorNo: '1',
      ownerName: 'PropFlo Test',
      tsc: 4640000,
      amountPaid: 200000,
      salesUserId: 'u1',
      bookingId: 'CE001',
      bookingDate: '2024-12-30',
      status: 'Booking Approved',
      initiatedById: 'u1',
      configuration: '2 BHK',
      areaSqft: 1020,
      form: {
        type: 'Individual',
        fullName: 'PropFLo Test',
        dob: '1900-01-01',
        email: 'support@propflo.ai',
        mobile: '9154367759',
        facing: 'West',
        corpusFund: 50000,
        maintenanceDeposit: 25000,
        declarationDate: '2024-12-30',
        place: 'Hyderabad',
        jointPurchasers: [
          {
            fullName: 'Test Co-Applicant',
            relation: 'Spouse',
            email: 'co@propflo.ai',
            mobile: '9000000001',
          },
        ],
        bank: {
          bankName: 'HDFC Bank',
          loanAmount: 3000000,
          accountNo: 'XXXXXX4521',
          ifsc: 'HDFC0000123',
          sanctionLetter: 'sanction-letter.pdf',
        },
        costItems: [
          ['Base price', 3600000],
          ['PLC', 100000],
          ['Car parking', 200000],
          ['Amenities', 150000],
          ['GST', 515000],
          ['Corpus', 50000],
          ['Maintenance', 25000],
        ],
        payments: [
          {
            date: '2024-12-30',
            mode: 'Cheque',
            reference: 'CHQ-000231',
            amount: 200000,
            attachment: 'receipt-231.pdf',
          },
        ],
      },
    },
    {
      id: 'b2',
      unitNumber: '204',
      tower: 'Cedar',
      floorNo: '2',
      ownerName: 'PropFlo Test',
      tsc: 4640000,
      amountPaid: 0,
      salesPersonId: 'u1',
      bookingId: 'CE001',
      bookingDate: '2024-10-29',
      status: 'Booking Cancelled',
      initiatedById: 'u1',
      configuration: '2 BHK',
      areaSqft: 1020,
      form: {
        type: 'Individual',
        fullName: 'PropFLo Test',
        dob: '1900-01-01',
        email: 'support@propflo.ai',
        mobile: '9154367759',
        facing: 'East',
        corpusFund: 50000,
        maintenanceDeposit: 25000,
        declarationDate: '2024-10-29',
        place: 'Hyderabad',
        jointPurchasers: [],
        bank: { bankName: '', loanAmount: 0, accountNo: '', ifsc: '', sanctionLetter: '' },
        costItems: [
          ['Base price', 3600000],
          ['PLC', 100000],
          ['Car parking', 200000],
          ['Amenities', 150000],
          ['GST', 515000],
          ['Corpus', 50000],
          ['Maintenance', 25000],
        ],
        payments: [],
      },
    },
  ]

  void CURRENT_USER_ID
  return {
    users,
    leads,
    opportunities,
    activities,
    calls,
    tasks: [],
    notes,
    siteVisits: [],
    emails: [],
    costSheets: [],
    leadDocuments: [],
    bookings,
    documents: [],
    nextId: 100000,
  }
}
