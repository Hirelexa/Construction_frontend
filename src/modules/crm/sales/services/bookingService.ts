import { nowIso } from '../format'
import type { Db } from '../db'
import { mutate, uid } from '../store'
import type { Booking } from '../types'
import { pushBooking } from '../liveLeads'
import { logActivity, userName } from './activityService'
import { leadFullName } from './leadService'

export const getBooking = (db: Db, id: string): Booking | undefined =>
  db.bookings.find((b) => b.id === id)

/** Opportunity -> Booking (form pending). */
export function initiateBooking(actor: string, opportunityId: string, unitNumber: string): Booking {
  return mutate((db) => {
    const opp = db.opportunities.find((o) => o.id === opportunityId)!
    const lead = db.leads.find((l) => l.id === opp.leadId)!
    void pushBooking(lead.id, unitNumber)
    const booking: Booking = {
      id: uid(db, 'b'),
      unitNumber,
      tower: '', // the server's booking, which replaces this one, names the tower
      floorNo: unitNumber.slice(0, 1),
      ownerName: leadFullName(lead),
      tsc: 0,
      amountPaid: 0,
      salesUserId: actor,
      bookingId: `CE${String(db.bookings.length + 1).padStart(3, '0')}`,
      bookingDate: nowIso().slice(0, 10),
      status: 'Form Pending',
      initiatedById: actor,
      configuration: opp.configuration,
      areaSqft: 0,
      leadId: lead.id,
      form: {
        type: 'Individual',
        fullName: leadFullName(lead),
        dob: '',
        email: lead.email,
        mobile: lead.mobile,
        facing: '',
        corpusFund: 0,
        maintenanceDeposit: 0,
        declarationDate: '',
        place: '',
        jointPurchasers: [],
        bank: { bankName: '', loanAmount: 0, accountNo: '', ifsc: '', sanctionLetter: '' },
        costItems: [],
        payments: [],
      },
    }
    db.bookings.unshift(booking)
    opp.stage = 'Booking'
    logActivity(db, {
      entityId: lead.id,
      type: 'Opportunities Created',
      actor,
      title: `Booking initiated for unit ${unitNumber} by ${userName(db, actor)}`,
    })
    return booking
  })
}
