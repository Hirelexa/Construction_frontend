import { createStore } from './createStore'
import { createSeed, TODAY, unitNumber } from './seed'
import { addDays } from '../utils/format'
import type {
  Asset,
  Booking,
  Campaign,
  Channel,
  Dataset,
  Expense,
  Investment,
  Milestone,
  OwnerDocument,
  Payment,
  PaymentMode,
  SpendEntry,
  Unit,
} from './types'

const store = createStore<Dataset>(createSeed())

/** Subscribe to the whole project dataset. Components derive what they need with selectors. */
export const useDataset = store.use
export const getDataset = store.get
export const resetDataset = () => store.set(createSeed())

function nextId(prefix: string): { id: string; draft: Dataset } {
  const draft = { ...store.get(), nextId: store.get().nextId + 1 }
  return { id: `${prefix}${draft.nextId}`, draft }
}

// ---------------------------------------------------------------- Inventory

export function setUnitOpenForBooking(unitId: string, open: boolean): void {
  store.update((d) => ({
    ...d,
    units: d.units.map((u) =>
      u.id === unitId && (u.status === 'open' || u.status === 'not_released')
        ? { ...u, status: open ? 'open' : 'not_released' }
        : u,
    ),
  }))
}

export function openUnitsForBooking(unitIds: string[]): number {
  const set = new Set(unitIds)
  let count = 0
  store.update((d) => ({
    ...d,
    units: d.units.map((u) => {
      if (set.has(u.id) && u.status === 'not_released') {
        count += 1
        return { ...u, status: 'open' }
      }
      return u
    }),
  }))
  return count
}

export function holdUnit(unitId: string, heldBy: string, hours = 48): void {
  const until = new Date(`${TODAY}T10:00:00`)
  until.setHours(until.getHours() + hours)
  store.update((d) => ({
    ...d,
    units: d.units.map((u) =>
      u.id === unitId && u.status === 'open'
        ? { ...u, status: 'hold', heldBy, holdUntil: until.toISOString().slice(0, 16) }
        : u,
    ),
  }))
}

export function releaseHold(unitId: string): void {
  store.update((d) => ({
    ...d,
    units: d.units.map((u) =>
      u.id === unitId && u.status === 'hold'
        ? { ...u, status: 'open', heldBy: undefined, holdUntil: undefined }
        : u,
    ),
  }))
}

/** Book an open (or held) unit for a lead: creates the owner, booking and booking invoice. */
export function bookUnit(unitId: string, leadId: string): string | undefined {
  const d0 = store.get()
  const unit = d0.units.find((u) => u.id === unitId)
  const lead = d0.leads.find((l) => l.id === leadId)
  if (!unit || !lead || (unit.status !== 'open' && unit.status !== 'hold')) return undefined
  const { id: bookingId, draft: d1 } = nextId('BK-')
  d1.nextId += 1
  const ownerId = `O-${d1.nextId}`
  const price = unit.saleable * unit.rate + unit.floorRise + unit.viewCharge
  const booking: Booking = {
    id: bookingId,
    unitId,
    ownerId,
    bookedOn: TODAY,
    agreementValue: price,
    status: 'Booked',
    leadId,
    loanStatus: 'Self-funded',
    corpusFund: 100000,
    maintenanceDeposit: 60000,
    kyc: 'PAN pending',
    rm: 'Neha S',
    possession: 'Dec 2028 (est.)',
    source: d0.channels.find((c) => c.id === lead.channelId)?.name ?? 'Walk-in',
  }
  d1.nextId += 1
  const inv = {
    id: `I-${d1.nextId}`,
    number: `INV-CED-${String(d1.nextId).padStart(4, '0')}`,
    bookingId,
    milestoneId: d0.milestones[0].id,
    amount: Math.round((price * d0.milestones[0].share) / 100 / 100) * 100,
    raisedOn: TODAY,
    dueOn: addDays(TODAY, 15),
  }
  store.set({
    ...d1,
    units: d1.units.map((u) =>
      u.id === unitId
        ? { ...u, status: 'booked', heldBy: undefined, holdUntil: undefined, bookingId }
        : u,
    ),
    parking: d1.parking.map((p) => (p.unitId === unitId ? { ...p, status: 'allotted' } : p)),
    leads: d1.leads.map((l) => (l.id === leadId ? { ...l, stage: 'Booked' } : l)),
    owners: [
      ...d1.owners,
      {
        id: ownerId,
        name: lead.name,
        phone: lead.phone,
        email: `${lead.name.toLowerCase().replace(/\s+/g, '.')}@example.com`,
        pan: '',
        nri: false,
        address: '',
        ownerSince: TODAY,
      },
    ],
    bookings: [booking, ...d1.bookings],
    invoices: [inv, ...d1.invoices],
  })
  return bookingId
}

// ---------------------------------------------------------------- Marketing

export function addSpend(entry: Omit<SpendEntry, 'id'>): void {
  const { id, draft } = nextId('S-')
  store.set({ ...draft, spend: [{ ...entry, id }, ...draft.spend] })
}

export function connectChannel(channelId: string): void {
  store.update((d) => ({
    ...d,
    channels: d.channels.map((c) => (c.id === channelId ? { ...c, state: 'Connected' } : c)),
  }))
}

export function addChannel(name: string, kind: Channel['kind']): string {
  const { id, draft } = nextId('ch-')
  store.set({
    ...draft,
    channels: [
      ...draft.channels,
      { id, name, kind, state: kind === 'offline' ? 'Manual' : 'Connected' },
    ],
  })
  return id
}

export function addAsset(asset: Omit<Asset, 'id'>): void {
  const { id, draft } = nextId('A-')
  store.set({ ...draft, assets: [{ ...asset, id }, ...draft.assets] })
}

export function sendCampaign(c: Omit<Campaign, 'id'>): void {
  const { id, draft } = nextId('C-')
  store.set({ ...draft, campaigns: [{ ...c, id }, ...draft.campaigns] })
}

// ---------------------------------------------------------------- Finance

export function recordPayment(p: {
  invoiceId: string
  amount: number
  mode: PaymentMode
  ref: string
  date: string
}): void {
  const { id, draft } = nextId('P-')
  const payment: Payment = { ...p, id, recon: 'Unmatched' }
  store.set({ ...draft, payments: [...draft.payments, payment] })
}

export function raiseInvoice(i: {
  bookingId: string
  milestoneId: string
  amount: number
  dueOn: string
}): string {
  const { id, draft } = nextId('I-')
  const number = `INV-CED-${String(draft.nextId).padStart(4, '0')}`
  store.set({
    ...draft,
    invoices: [{ id, number, raisedOn: TODAY, ...i }, ...draft.invoices],
  })
  return id
}

export function addMilestone(name: string, share: number): void {
  const { id, draft } = nextId('M-')
  const m: Milestone = { id, name, share, complete: false }
  store.set({ ...draft, milestones: [...draft.milestones, m] })
}

/** Completing a milestone raises its invoice for every booking that does not have it yet. */
export function completeMilestone(milestoneId: string): number {
  const d0 = store.get()
  const m = d0.milestones.find((x) => x.id === milestoneId)
  if (!m || m.complete) return 0
  const have = new Set(
    d0.invoices.filter((i) => i.milestoneId === milestoneId).map((i) => i.bookingId),
  )
  let draft = {
    ...d0,
    milestones: d0.milestones.map((x) => (x.id === milestoneId ? { ...x, complete: true } : x)),
  }
  let created = 0
  d0.bookings.forEach((b) => {
    if (have.has(b.id)) return
    draft = { ...draft, nextId: draft.nextId + 1 }
    created += 1
    draft.invoices = [
      ...draft.invoices,
      {
        id: `I-${draft.nextId}`,
        number: `INV-CED-${String(draft.nextId).padStart(4, '0')}`,
        bookingId: b.id,
        milestoneId,
        amount: Math.round((b.agreementValue * m.share) / 100 / 100) * 100,
        raisedOn: TODAY,
        dueOn: addDays(TODAY, 15),
      },
    ]
  })
  store.set(draft)
  return created
}

export function addExpense(e: Omit<Expense, 'id'>): void {
  const { id, draft } = nextId('E-')
  store.set({ ...draft, expenses: [...draft.expenses, { ...e, id }] })
}

export function addInvestment(i: Omit<Investment, 'id'>): void {
  const { id, draft } = nextId('V-')
  store.set({ ...draft, investments: [...draft.investments, { ...i, id }] })
}

export function acceptMatch(lineId: string): void {
  store.update((d) => ({
    ...d,
    recon: {
      ...d.recon,
      lines: d.recon.lines.map((l) =>
        l.id === lineId ? { ...l, state: 'matched', proposed: false } : l,
      ),
    },
  }))
}

/** "Not a match": the bank line becomes bank-only and the book receipt an uncleared deposit. */
export function rejectMatch(lineId: string): void {
  store.update((d) => {
    const line = d.recon.lines.find((l) => l.id === lineId)
    if (!line) return d
    return {
      ...d,
      recon: {
        ...d.recon,
        lines: d.recon.lines.map((l) =>
          l.id === lineId
            ? {
                ...l,
                state: 'review',
                proposed: false,
                suggestion: { label: 'Nothing in books', action: 'Create receipt' },
              }
            : l,
        ),
        bookOnly: [
          ...d.recon.bookOnly,
          {
            id: `K-${lineId}`,
            date: line.date,
            title: line.bookTitle ?? 'Receipt',
            note: line.bookRef ?? '',
            amount: line.amount,
            kind: 'Uncleared deposit',
          },
        ],
      },
    }
  })
}

/** Post a bank-only line to the books (receipt, interest, charges). */
export function resolveLine(lineId: string): void {
  store.update((d) => {
    const line = d.recon.lines.find((l) => l.id === lineId)
    if (!line || line.state !== 'review' || line.proposed) return d
    return {
      ...d,
      recon: {
        ...d.recon,
        booksBase: d.recon.booksBase + line.amount,
        lines: d.recon.lines.map((l) =>
          l.id === lineId
            ? {
                ...l,
                state: 'matched',
                bookTitle: l.suggestion?.action ?? 'Posted',
                bookRef: 'Posted today',
              }
            : l,
        ),
      },
    }
  })
}

export function autoMatch(): number {
  const d = store.get()
  const hits = d.recon.lines.filter(
    (l) => l.state === 'review' && (l.proposed || l.suggestion?.action === 'Apply to invoice'),
  )
  if (hits.length === 0) return 0
  const ids = new Set(hits.map((l) => l.id))
  store.set({
    ...d,
    recon: {
      ...d.recon,
      booksBase:
        d.recon.booksBase + hits.filter((l) => !l.proposed).reduce((s, l) => s + l.amount, 0),
      lines: d.recon.lines.map((l) =>
        ids.has(l.id)
          ? {
              ...l,
              state: 'matched',
              proposed: false,
              bookTitle: l.bookTitle ?? 'Applied to invoice',
              bookRef: l.bookRef ?? 'Auto-matched',
            }
          : l,
      ),
    },
  })
  return hits.length
}

export function uploadStatement(): void {
  store.update((d) => ({ ...d, recon: { ...d.recon, uploadedAt: 'just now', closed: false } }))
}

export function closeMonth(): void {
  store.update((d) => ({ ...d, recon: { ...d.recon, closed: true } }))
}

// ---------------------------------------------------------------- Owners

export function addOwnerDocument(
  doc: Omit<OwnerDocument, 'id' | 'uploadedAt' | 'uploadedBy'>,
): void {
  const { id, draft } = nextId('D-')
  store.set({
    ...draft,
    documents: [{ ...doc, id, uploadedAt: TODAY, uploadedBy: 'You' }, ...draft.documents],
  })
}

export function removeOwnerDocument(id: string): void {
  store.update((d) => ({ ...d, documents: d.documents.filter((x) => x.id !== id) }))
}

export function addBooking(
  b: Pick<Booking, 'unitId'> & { ownerName: string; phone: string },
): string | undefined {
  const lead = getDataset().leads.find((l) => l.name === b.ownerName)
  const leadId = lead?.id ?? getDataset().leads[0]?.id
  return leadId ? bookUnit(b.unitId, leadId) : undefined
}

export { unitNumber }
export type { Unit }
