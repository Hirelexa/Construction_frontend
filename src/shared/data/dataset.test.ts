import { beforeEach, describe, expect, it } from 'vitest'
import {
  bookingViews,
  cashSummary,
  channelStats,
  financeTotals,
  funnel,
  invoiceViews,
  profitAndLoss,
  reconSummary,
  unitCounts,
} from './selectors'
import {
  acceptMatch,
  autoMatch,
  bookUnit,
  completeMilestone,
  getDataset,
  recordPayment,
  rejectMatch,
  resetDataset,
  resolveLine,
  setUnitOpenForBooking,
} from './store'

beforeEach(() => resetDataset())

describe('Cedar mock dataset', () => {
  it('has every unit in exactly one status and a booking for each sold unit', () => {
    const d = getDataset()
    const c = unitCounts(d.units)
    expect(Object.values(c).reduce((a, b) => a + b, 0)).toBe(d.units.length)
    expect(d.bookings.length).toBe(c.booked + c.registered)
  })

  it('derives finance totals that add up', () => {
    const t = financeTotals(invoiceViews(getDataset()))
    expect(t.invoiced).toBe(t.received + t.pending)
    expect(t.overdue).toBeLessThanOrEqual(t.pending)
  })

  it('derives booking received amounts from payments', () => {
    const d = getDataset()
    const total = bookingViews(d).reduce((s, b) => s + b.received, 0)
    expect(total).toBe(d.payments.reduce((s, p) => s + p.amount, 0))
  })

  it('computes cash in hand as invested + inflow - outflow and a P&L from the same data', () => {
    const d = getDataset()
    const c = cashSummary(d)
    expect(c.cashInHand).toBe(c.invested + c.inflow - c.outflow)
    const p = profitAndLoss(d)
    expect(p.netProfit).toBe(
      p.revenue - p.construction - p.marketing - p.brokerage - p.admin - p.financeCost,
    )
  })

  it('computes cost per lead from leads and spend per channel', () => {
    const stats = channelStats(getDataset(), 'quarter')
    const withSpend = stats.filter((s) => s.spend > 0 && s.leads > 0)
    expect(withSpend.length).toBeGreaterThan(3)
    withSpend.forEach((s) => expect(s.perLead).toBe(Math.round(s.spend / s.leads)))
    expect(funnel(stats).leads).toBe(stats.reduce((a, s) => a + s.leads, 0))
  })
})

describe('mock actions', () => {
  it('toggles open for booking only for unsold flats', () => {
    const open = getDataset().units.find((u) => u.status === 'open')!
    setUnitOpenForBooking(open.id, false)
    expect(getDataset().units.find((u) => u.id === open.id)!.status).toBe('not_released')
    const sold = getDataset().units.find((u) => u.status === 'booked')!
    setUnitOpenForBooking(sold.id, false)
    expect(getDataset().units.find((u) => u.id === sold.id)!.status).toBe('booked')
  })

  it('books an open flat for a lead: new booking, owner, invoice and lead stage', () => {
    const d0 = getDataset()
    const unit = d0.units.find((u) => u.status === 'open')!
    const lead = d0.leads.find((l) => !l.duplicateOf && l.stage === 'Contacted')!
    const id = bookUnit(unit.id, lead.id)!
    const d1 = getDataset()
    expect(d1.units.find((u) => u.id === unit.id)!.status).toBe('booked')
    expect(d1.bookings.find((b) => b.id === id)?.unitId).toBe(unit.id)
    expect(d1.invoices.some((i) => i.bookingId === id)).toBe(true)
    expect(d1.leads.find((l) => l.id === lead.id)!.stage).toBe('Booked')
    expect(bookUnit(unit.id, lead.id)).toBeUndefined()
  })

  it('records a payment against an invoice and reduces the balance', () => {
    const before = invoiceViews(getDataset()).find((v) => v.balance > 0)!
    recordPayment({
      invoiceId: before.id,
      amount: 1000,
      mode: 'UPI',
      ref: 'T1',
      date: '2026-11-19',
    })
    const after = invoiceViews(getDataset()).find((v) => v.id === before.id)!
    expect(after.balance).toBe(before.balance - 1000)
  })

  it('completing a milestone raises its invoice once per booking', () => {
    const m = getDataset().milestones.find((x) => !x.complete)!
    const created = completeMilestone(m.id)
    expect(created).toBe(getDataset().bookings.length)
    expect(completeMilestone(m.id)).toBe(0)
  })

  it('keeps reconciliation balanced as lines are resolved, then allows closing', () => {
    expect(reconSummary(getDataset()).unexplained).toBe(0)
    const d = getDataset()
    d.recon.lines.filter((l) => l.proposed).forEach((l) => rejectMatch(l.id))
    expect(reconSummary(getDataset()).unexplained).toBe(0)
    autoMatch()
    getDataset()
      .recon.lines.filter((l) => l.state === 'review')
      .forEach((l) => resolveLine(l.id))
    const s = reconSummary(getDataset())
    expect(s.unexplained).toBe(0)
    expect(getDataset().recon.lines.every((l) => l.state === 'matched')).toBe(true)
    acceptMatch('B1')
  })
})
