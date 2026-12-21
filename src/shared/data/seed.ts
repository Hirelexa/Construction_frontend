import { addDays, daysBetween } from '../utils/format'
import type {
  Asset,
  Booking,
  BookingStatus,
  Channel,
  Dataset,
  Expense,
  ExpenseHead,
  Facing,
  Invoice,
  KycStatus,
  LeadStage,
  LoanStatus,
  MarketingLead,
  Milestone,
  Owner,
  OwnerDocument,
  ParkingSlot,
  Payment,
  PaymentMode,
  SpendEntry,
  Unit,
  UnitStatus,
} from './types'

export const TODAY = '2026-11-19'

/** Deterministic PRNG so the mock data is identical on every load (and in tests). */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const FIRST = [
  'James',
  'Emily',
  'Michael',
  'Sarah',
  'Robert',
  'Jessica',
  'David',
  'Ashley',
  'William',
  'Amanda',
  'Joseph',
  'Megan',
  'Daniel',
  'Lauren',
  'Matthew',
  'Rachel',
  'Andrew',
  'Nicole',
  'Christopher',
  'Hannah',
  'Ryan',
  'Samantha',
  'Brandon',
  'Olivia',
  'Tyler',
  'Natalie',
  'Kevin',
  'Brittany',
  'Justin',
  'Katherine',
]
const LAST = [
  'Anderson',
  'Thompson',
  'Miller',
  'Walker',
  'Harris',
  'Clark',
  'Lewis',
  'Robinson',
  'Hall',
  'Young',
  'Allen',
  'King',
  'Wright',
  'Scott',
  'Green',
  'Baker',
  'Adams',
  'Nelson',
  'Carter',
  'Mitchell',
]
const BANKS = ['HDFC Bank', 'SBI', 'ICICI Bank', 'Axis Bank', 'Kotak Bank']
const RMS = ['Emily S', 'David R', 'Megan M']
const STREETS = [
  'Palm Grove, Indiranagar',
  'Lake View Road, HSR Layout',
  'Rose Avenue, Koramangala',
  'Green Park, Whitefield',
  'MG Road, Ulsoor',
]

const GRID: Record<'A' | 'B' | 'C', Record<string, string>> = {
  A: {
    '14': 'OONNON',
    '13': 'OHHNOO',
    '12': 'OOHOHO',
    '11': 'BOHOBO',
    '10': 'OOBOOB',
    '9': 'OOBOHB',
    '8': 'BBOBOB',
    '7': 'OBOBBB',
    '6': 'BBBBBB',
    '5': 'BBBBBB',
    '4': 'BBBRBR',
    '3': 'RBBRBB',
    '2': 'RBBBRR',
    '1': 'RRBRRR',
  },
  B: {
    '14': 'ONHNNN',
    '13': 'NNONON',
    '12': 'NOOHON',
    '11': 'OBOHNO',
    '10': 'BBOBBO',
    '9': 'OOOBOB',
    '8': 'BBBOBB',
    '7': 'BOBBBH',
    '6': 'BOBBBB',
    '5': 'BBBBBB',
    '4': 'BBBBBB',
    '3': 'RBRBBB',
    '2': 'RRBRRR',
    '1': 'RRBBRB',
  },
  C: {
    '12': 'ONNNON',
    '11': 'NHOOOO',
    '10': 'OOOONN',
    '9': 'BOOOOO',
    '8': 'OOOOBO',
    '7': 'BBBHBB',
    '6': 'BBBBBO',
    '5': 'BBBBBB',
    '4': 'BBBBBB',
    '3': 'BBBBRB',
    '2': 'BBOBBB',
    '1': 'BBBBRB',
  },
}
const LETTER: Record<string, UnitStatus> = {
  O: 'open',
  N: 'not_released',
  H: 'hold',
  B: 'booked',
  R: 'registered',
}

const indianPhone = (i: number) => {
  const n = String(9000000000 + ((i * 7919 * 131) % 900000000))
  return `+91 ${n.slice(0, 5)} ${n.slice(5)}`
}
const pad = (n: number, w = 2) => String(n).padStart(w, '0')
export const unitNumber = (u: Pick<Unit, 'tower' | 'floor' | 'col'>) =>
  `${u.tower}-${pad(u.floor)}${pad(u.col)}`

export const MILESTONE_DEFS: [string, number][] = [
  ['Booking', 10],
  ['Agreement', 10],
  ['Foundation', 10],
  ['Slab 5 completion', 10],
  ['Slab 10 completion', 10],
  ['Brickwork', 15],
  ['Plastering', 10],
  ['Flooring', 10],
  ['Possession', 15],
]
const MILESTONE_OFFSETS = [0, 18, 60, 105, 150]

function buildUnits(): Unit[] {
  const units: Unit[] = []
  ;(['A', 'B', 'C'] as const).forEach((tower, ti) => {
    const floors = Object.keys(GRID[tower])
      .map(Number)
      .sort((a, b) => a - b)
    floors.forEach((floor) => {
      GRID[tower][String(floor)].split('').forEach((letter, i) => {
        const col = i + 1
        const three = (floor + col + ti) % 3 === 0
        const view = col % 4 === 0 ? 'Garden' : 'Road'
        units.push({
          id: `${tower}-${pad(floor)}${pad(col)}`,
          tower,
          floor,
          col,
          type: three ? '3 BHK' : '2 BHK',
          facing: (['East', 'West', 'North'] as Facing[])[col % 3],
          view,
          carpet: three ? 1420 : 1060,
          saleable: three ? 1890 : 1420,
          rate: 5500 + ti * 100,
          floorRise: (floor - 1) * 30000,
          viewCharge: view === 'Garden' ? 150000 : 0,
          status: LETTER[letter],
        })
      })
    })
  })
  return units
}

export const unitPrice = (u: Unit) => u.saleable * u.rate + u.floorRise + u.viewCharge

function buildParking(units: Unit[]): ParkingSlot[] {
  const slots: ParkingSlot[] = []
  for (let bay = 1; bay <= 80; bay += 1) {
    const basement = bay <= 40 ? 'B1' : 'B2'
    slots.push({ id: `P-${basement}-${pad(bay, 3)}`, basement, bay, status: 'free' })
  }
  let next = 0
  units.forEach((u, i) => {
    if (i % 3 !== 0 || next >= 76) return
    const slot = slots[next]
    next += 1
    slot.unitId = u.id
    u.parkingId = slot.id
    slot.status = u.status === 'booked' || u.status === 'registered' ? 'allotted' : 'free'
  })
  for (let i = 76; i < 80; i += 1) slots[i].status = 'separate'
  return slots
}

const CHANNELS: Channel[] = [
  { id: 'google', name: 'Google Ads', kind: 'digital', state: 'Connected' },
  { id: 'instagram', name: 'Instagram', kind: 'digital', state: 'Connected' },
  { id: 'facebook', name: 'Facebook', kind: 'digital', state: 'Connected' },
  { id: 'ai-calling', name: 'AI calling', kind: 'built-in', state: 'Built in' },
  { id: 'whatsapp', name: 'WhatsApp', kind: 'built-in', state: 'Built in' },
  { id: 'chatbot', name: 'Website chatbot', kind: 'built-in', state: 'Built in' },
  { id: 'walkin', name: 'Walk-in & referral', kind: 'offline', state: 'Manual' },
  { id: 'hoardings', name: 'Hoardings', kind: 'offline', state: 'Manual' },
  { id: 'newspaper', name: 'Newspaper', kind: 'offline', state: 'Manual' },
  { id: 'events', name: 'Events & exhibitions', kind: 'offline', state: 'Manual' },
  { id: 'youtube', name: 'YouTube ads', kind: 'digital', state: 'Not connected' },
  { id: 'linkedin', name: 'LinkedIn', kind: 'digital', state: 'Not connected' },
]

const CAMPAIGNS: Record<string, string[]> = {
  google: ['Search · Cedar 3 BHK', 'Search · Cedar 2 BHK', 'Display · Tower C'],
  instagram: ['Reel boost · Tower C launch', 'Story · site visit offer'],
  facebook: ['Lead form · site visit offer', 'Carousel · amenities'],
  'ai-calling': ['Callback · price enquiry', 'Outbound · old enquiries'],
  whatsapp: ['Broadcast · price list', 'Broadcast · Diwali offer'],
  chatbot: ['Website chat · floor plans'],
  walkin: ['Site walk-in', 'Customer referral'],
  hoardings: ['Outer ring road hoarding'],
  newspaper: ['Sunday property supplement'],
  events: ['Property expo · Nov'],
}
// [channel id, relative weight of leads, conversion bias 0-1]
const WEIGHTS: [string, number, number][] = [
  ['google', 30, 0.5],
  ['instagram', 22, 0.7],
  ['facebook', 17, 0.4],
  ['ai-calling', 12, 0.9],
  ['whatsapp', 9, 0.8],
  ['chatbot', 4, 0.6],
  ['walkin', 4, 1],
  ['hoardings', 4, 0.3],
  ['newspaper', 3, 0.3],
  ['events', 3, 0.6],
]

function buildLeads(rnd: () => number): MarketingLead[] {
  const leads: MarketingLead[] = []
  const pool: string[] = []
  WEIGHTS.forEach(([id, w]) => {
    for (let i = 0; i < w; i += 1) pool.push(id)
  })
  for (let i = 0; i < 300; i += 1) {
    const channelId = pool[Math.floor(rnd() * pool.length)]
    const bias = WEIGHTS.find((w) => w[0] === channelId)?.[2] ?? 0.5
    const age = Math.floor(rnd() * 50)
    const day = addDays(TODAY, -age)
    const hour = 9 + Math.floor(rnd() * 12)
    const minute = Math.floor(rnd() * 60)
    const r = rnd()
    let stage: LeadStage
    if (age < 2) stage = r < 0.6 ? 'New' : 'Contacted'
    else if (r < 0.1 * bias) stage = 'Booked'
    else if (r < 0.28 * bias + 0.06) stage = 'Visited'
    else if (r < 0.4) stage = 'Visit booked'
    else if (r < 0.65) stage = 'Contacted'
    else if (r < 0.8) stage = 'Lost'
    else stage = 'New'
    const camps = CAMPAIGNS[channelId]
    const first = FIRST[Math.floor(rnd() * FIRST.length)]
    const last = LAST[Math.floor(rnd() * LAST.length)]
    leads.push({
      id: `L-${pad(i + 1, 4)}`,
      name: `${first} ${last}`,
      phone: `+91 9${Math.floor(100000000 + rnd() * 899999999)}`,
      channelId,
      campaign: camps[Math.floor(rnd() * camps.length)],
      arrivedAt: `${day}T${pad(hour)}:${pad(minute)}:00`,
      stage,
    })
  }
  // a few duplicates: same person arrived from a second channel (merged, not stored twice)
  ;[40, 77, 120].forEach((idx, n) => {
    const base = leads[idx]
    leads.push({
      ...base,
      id: `L-D${n + 1}`,
      channelId: base.channelId === 'google' ? 'instagram' : 'google',
      arrivedAt: `${addDays(base.arrivedAt.slice(0, 10), 1)}T11:20:00`,
      duplicateOf: base.id,
    })
  })
  return leads.sort((a, b) => b.arrivedAt.localeCompare(a.arrivedAt))
}

const SPEND_BASE: Record<string, [number, string][]> = {
  google: [
    [42000, 'Search · Cedar 3 BHK'],
    [36000, 'Search · Cedar 2 BHK'],
    [21000, 'Display · Tower C'],
  ],
  instagram: [
    [18500, 'Reel boost · Tower C launch'],
    [14000, 'Story · site visit offer'],
  ],
  facebook: [
    [24000, 'Lead form · site visit offer'],
    [16000, 'Carousel · amenities'],
  ],
  'ai-calling': [[46800, 'November plan · 1,800 minutes']],
  whatsapp: [
    [11400, 'Broadcast · price list'],
    [8200, 'Broadcast · Diwali offer'],
  ],
  chatbot: [[9600, 'Chatbot plan · November']],
  hoardings: [[65000, 'Outer ring road hoarding']],
  newspaper: [[38000, 'Sunday property supplement']],
  events: [[54000, 'Property expo · Nov']],
}

function buildSpend(): SpendEntry[] {
  const out: SpendEntry[] = []
  let n = 0
  Object.entries(SPEND_BASE).forEach(([channelId, items]) => {
    const source = ['google', 'instagram', 'facebook'].includes(channelId)
      ? 'Synced'
      : ['ai-calling', 'whatsapp', 'chatbot'].includes(channelId)
        ? 'Invoice'
        : 'Manual'
    items.forEach(([amount, campaign], i) => {
      n += 1
      out.push({
        id: `S-${n}`,
        channelId,
        date: addDays(TODAY, -(3 + i * 4 + (n % 3))),
        campaign,
        amount,
        source,
      })
      n += 1
      // an earlier-month entry so "Quarter" differs from "This month"
      out.push({
        id: `S-${n}`,
        channelId,
        date: addDays(TODAY, -(30 + i * 5 + (n % 4))),
        campaign,
        amount: Math.round(amount * 0.85),
        source,
      })
    })
  })
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

const ASSETS: Asset[] = [
  {
    id: 'A-1',
    name: 'Cedar brochure.pdf',
    type: 'Brochure',
    size: '4.2 MB',
    addedAt: '2026-10-02',
  },
  {
    id: 'A-2',
    name: 'Tower A floor plans.pdf',
    type: 'Floor plan',
    size: '2.8 MB',
    addedAt: '2026-10-02',
  },
  {
    id: 'A-3',
    name: 'Price list Nov 2026.pdf',
    type: 'Price list',
    size: '0.4 MB',
    addedAt: '2026-11-04',
  },
  { id: 'A-4', name: 'Diwali offer.jpg', type: 'Image', size: '0.9 MB', addedAt: '2026-11-06' },
]

function buildOwnersAndBookings(units: Unit[], rnd: () => number) {
  const sold = units.filter((u) => u.status === 'booked' || u.status === 'registered')
  const owners: Owner[] = []
  const bookings: Booking[] = []
  const documents: OwnerDocument[] = []
  const start = '2026-06-02'
  sold.forEach((u, i) => {
    const sameOwner = i % 9 === 8 && owners.length > 0
    let owner = owners[owners.length - 1]
    if (!sameOwner) {
      const first = FIRST[(i * 7) % FIRST.length]
      const last = LAST[(i * 3 + 1) % LAST.length]
      const nri = i % 17 === 5
      owner = {
        id: `O-${pad(owners.length + 1, 3)}`,
        name: `${first} ${last}`,
        phone: nri ? `+1 408 555 ${pad(100 + (i % 900), 4)}` : indianPhone(i),
        email: `${first}.${last}@example.com`.toLowerCase(),
        pan: `ABCP${String.fromCharCode(65 + (i % 26))}${pad(1000 + i, 4)}K`,
        nri,
        address: `${10 + (i % 40)}, ${STREETS[i % STREETS.length]}, Bengaluru 5600${pad(10 + (i % 60))}`,
        ownerSince: '',
        coOwner: i % 4 === 0 ? `${FIRST[(i + 5) % FIRST.length]} ${last}` : undefined,
      }
      owners.push(owner)
    }
    const offset = Math.floor((i / sold.length) * 160) + Math.floor(rnd() * 4)
    const bookedOn = addDays(start, offset)
    if (!owner.ownerSince) owner.ownerSince = bookedOn
    const status: BookingStatus =
      u.status === 'registered' ? 'Registered' : offset < 120 ? 'Agreement signed' : 'Booked'
    const hasLoan = i % 3 !== 2
    const kyc: KycStatus =
      owner.nri && i % 2 === 0 ? 'NRI documents due' : i % 11 === 4 ? 'PAN pending' : 'KYC complete'
    const value = unitPrice(u)
    const id = `BK-${pad(200 + i, 4)}`
    const agreementDate = status === 'Booked' ? undefined : addDays(bookedOn, 16)
    bookings.push({
      id,
      unitId: u.id,
      ownerId: owner.id,
      bookedOn,
      agreementValue: value,
      status,
      agreementNo: agreementDate ? `AGR/CED/${pad(200 + i, 4)}` : undefined,
      agreementDate,
      registrationNo: status === 'Registered' ? `REG/2026/${40000 + i * 13}` : undefined,
      registrationDate: status === 'Registered' ? addDays(bookedOn, 40) : undefined,
      stampDuty: agreementDate ? Math.round(value * 0.06) : undefined,
      coOwner: owner.coOwner,
      loanBank: hasLoan ? BANKS[i % BANKS.length] : undefined,
      loanAmount: hasLoan ? Math.round((value * 0.7) / 100000) * 100000 : undefined,
      loanStatus: hasLoan
        ? (['Sanctioned', 'Disbursing', 'Applied'] as LoanStatus[])[i % 3]
        : 'Self-funded',
      corpusFund: 100000,
      maintenanceDeposit: 60000,
      kyc,
      rm: RMS[i % RMS.length],
      possession: 'Dec 2028 (est.)',
      source: CHANNELS[(i * 5) % 10].name,
    })
    u.bookingId = id
    if (kyc === 'KYC complete') {
      documents.push({
        id: `D-${bookings.length}a`,
        ownerId: owner.id,
        bookingId: id,
        name: 'KYC pack.pdf',
        type: 'KYC',
        uploadedAt: addDays(bookedOn, 2),
        uploadedBy: 'Emily S',
        size: '1.2 MB',
      })
    }
    if (agreementDate) {
      documents.push({
        id: `D-${bookings.length}b`,
        ownerId: owner.id,
        bookingId: id,
        name: `${id} agreement (signed).pdf`,
        type: 'Agreement (signed)',
        uploadedAt: addDays(agreementDate, 3),
        uploadedBy: 'David R',
        size: '3.6 MB',
      })
    }
  })
  return { owners, bookings, documents }
}

function buildInvoices(bookings: Booking[], rnd: () => number) {
  const milestones: Milestone[] = MILESTONE_DEFS.map(([name, share], i) => ({
    id: `M-${i + 1}`,
    name,
    share,
    complete: i < 5,
  }))
  const invoices: Invoice[] = []
  const payments: Payment[] = []
  const modes: PaymentMode[] = ['NEFT', 'UPI', 'Cheque', 'RTGS']
  let invNo = 400
  let payNo = 0
  bookings.forEach((b) => {
    MILESTONE_OFFSETS.forEach((off, k) => {
      const raisedOn = addDays(b.bookedOn, off)
      if (raisedOn > TODAY) return
      invNo += 1
      const m = milestones[k]
      const inv: Invoice = {
        id: `I-${invNo}`,
        number: `INV-CED-${pad(invNo, 4)}`,
        bookingId: b.id,
        milestoneId: m.id,
        amount: Math.round((b.agreementValue * m.share) / 100 / 100) * 100,
        raisedOn,
        dueOn: addDays(raisedOn, 15),
      }
      invoices.push(inv)
      const r = rnd()
      const pay = (amount: number, dayOffset: number) => {
        payNo += 1
        const maxDay = daysBetween(inv.raisedOn, TODAY)
        payments.push({
          id: `P-${payNo}`,
          invoiceId: inv.id,
          date: addDays(inv.raisedOn, Math.max(0, Math.min(dayOffset, maxDay))),
          amount,
          mode: modes[Math.floor(rnd() * modes.length)],
          ref: `N${Math.floor(100 + rnd() * 899)}-${Math.floor(10000 + rnd() * 89999)}`,
          recon: rnd() < 0.9 ? 'Reconciled' : 'Match suggested',
        })
      }
      if (inv.dueOn < TODAY) {
        if (r < 0.82) pay(inv.amount, 5 + Math.floor(rnd() * 10))
        else if (r < 0.92) pay(Math.round(inv.amount * 0.5), 12)
        // otherwise unpaid and overdue
      } else if (r < 0.35) pay(inv.amount, 4)
      else if (r < 0.5) pay(Math.round(inv.amount * 0.4), 6)
    })
  })
  return { milestones, invoices, payments }
}

function buildExpenses(rnd: () => number): Expense[] {
  const out: Expense[] = []
  const months = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
  const plan: [ExpenseHead, number, string][] = [
    ['Construction', 32000000, 'Contractor running bill'],
    ['Land & approvals', 5000000, 'Approvals and fees'],
    ['Taxes paid', 3200000, 'Statutory taxes'],
    ['Finance cost', 2400000, 'Loan interest'],
    ['Brokerage', 1700000, 'Channel partner brokerage'],
    ['Admin', 1800000, 'Site and office admin'],
  ]
  let n = 0
  months.forEach((month, mi) => {
    plan.forEach(([head, base, note]) => {
      const scale = 0.7 + rnd() * 0.6
      const portion = head === 'Land & approvals' && mi > 1 ? 0.3 : 1
      n += 1
      out.push({
        id: `E-${n}`,
        date: `${month}-${pad(8 + Math.floor(rnd() * 11))}`,
        head,
        amount: Math.round((base * scale * portion) / 1000) * 1000,
        note,
      })
    })
  })
  return out.filter((e) => e.date <= TODAY)
}

function buildRecon(): Dataset['recon'] {
  return {
    account: 'HDFC Bank · RERA escrow ••4471',
    statementTo: '2026-11-16',
    uploadedAt: 'today 6:10 PM',
    statementBalance: 34218560,
    booksBase: 33893560,
    closed: false,
    lines: [
      {
        id: 'B1',
        date: '2026-11-14',
        description: 'UPI/431999200/ROHAN MEHTA',
        amount: 100000,
        state: 'review',
        proposed: true,
        bookTitle: 'Receipt RCPT-1187 · Ryan Miller',
        bookRef: '14 Nov · INV-CED-0482',
      },
      {
        id: 'B2',
        date: '2026-11-14',
        description: 'UPI/431877120/ARJUN PATEL',
        amount: 100000,
        state: 'review',
        suggestion: { label: 'Nothing in books', action: 'Create receipt' },
      },
      {
        id: 'B3',
        date: '2026-11-15',
        description: 'NEFT/HDFCN5531/FARAH KHAN',
        amount: 250000,
        state: 'review',
        suggestion: { label: 'Looks like INV-CED-0490', action: 'Apply to invoice' },
      },
      {
        id: 'B4',
        date: '2026-11-16',
        description: 'INT.CREDIT ESCROW NOV',
        amount: 2180,
        state: 'review',
        suggestion: { label: 'Nothing in books', action: 'Record interest' },
      },
      {
        id: 'B5',
        date: '2026-11-16',
        description: 'CHGS IMPS/SMS NOV',
        amount: -1180,
        state: 'review',
        suggestion: { label: 'Nothing in books', action: 'Record charges' },
      },
    ],
    bookOnly: [
      {
        id: 'K1',
        date: '2026-11-15',
        title: 'Cheque 004512 · Karan Malhotra',
        note: '15 Nov · deposited',
        amount: 126000,
        kind: 'Uncleared deposit',
      },
      {
        id: 'K2',
        date: '2026-11-12',
        title: 'Refund cheque 000219 · Daniel Jones',
        note: '12 Nov · cancelled B-0303',
        amount: -100000,
        kind: 'Unpresented cheque',
      },
    ],
  }
}

export function createSeed(): Dataset {
  const rnd = mulberry32(20261119)
  const units = buildUnits()
  const parking = buildParking(units)
  const leads = buildLeads(rnd)
  const { owners, bookings, documents } = buildOwnersAndBookings(units, rnd)
  const { milestones, invoices, payments } = buildInvoices(bookings, rnd)
  return {
    today: TODAY,
    units,
    parking,
    channels: CHANNELS.map((c) => ({ ...c })),
    leads,
    spend: buildSpend(),
    assets: ASSETS.map((a) => ({ ...a })),
    campaigns: [
      {
        id: 'C-1',
        name: 'Diwali 5% offer',
        audience: 'All leads',
        assetId: 'A-4',
        sentAt: '2026-11-06',
        recipients: 214,
      },
    ],
    owners,
    bookings,
    documents,
    milestones,
    invoices,
    payments,
    expenses: buildExpenses(rnd),
    investments: [
      { id: 'V-1', date: '2026-04-10', kind: 'Equity', amount: 300000000, note: 'Promoter equity' },
      {
        id: 'V-2',
        date: '2026-07-15',
        kind: 'Loan',
        amount: 50000000,
        note: 'Construction loan tranche 1',
      },
      {
        id: 'V-3',
        date: '2026-09-20',
        kind: 'Loan',
        amount: 70000000,
        note: 'Construction loan tranche 2',
      },
    ],
    recon: buildRecon(),
    nextId: 1000,
  }
}
